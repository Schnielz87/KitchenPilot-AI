/**
 * Modulare KI-Schnittstelle (§5). Ein neutrales Nachrichtenformat, Adapter je Anbieter über die
 * offiziellen SDKs (OpenAI, Anthropic). "openai-compatible" deckt lokale Modelle (z. B. Ollama,
 * LM Studio) und andere Anbieter mit OpenAI-kompatibler Schnittstelle ab (z. B. Google Gemini).
 *
 * Die Schleife ist bewusst manuell: Ändernde Werkzeuge werden nicht automatisch ausgeführt, sondern
 * dem Nutzer als Vorschlag gezeigt (siehe tools.ts). Lesende Werkzeuge führt `runAdvisorTurn` aus.
 */
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';

export type ProviderId = 'openai' | 'anthropic' | 'openai-compatible';
export type TaskKind = 'simple' | 'complex' | 'vision';

export interface ModelPrice { inputPerMTok: number; outputPerMTok: number }

export interface AiConfig {
  provider: ProviderId;
  apiKey?: string;
  baseUrl?: string;
  models: { simple: string; complex: string; vision: string };
  /** Monatliches Ausgabenlimit in USD (0 = kein Limit). */
  monthlyLimitUsd: number;
  /** Läuft im Browser/WebView (nur mit eigenem Schlüssel des Nutzers). */
  browser?: boolean;
  /** Server-seitige Ausweichmodelle bei Ablehnung (Anthropic). */
  anthropicFallbacks?: boolean;
  prices?: Record<string, ModelPrice>;
}

/** Preise in USD je 1 Mio. Tokens. Anthropic laut Preisliste (Stand 2026-11); OpenAI-Werte bitte in den Einstellungen prüfen. */
export const DEFAULT_PRICES: Record<string, ModelPrice> = {
  'claude-opus-5-5': { inputPerMTok: 4, outputPerMTok: 20 },
  'claude-sonnet-5-5': { inputPerMTok: 2, outputPerMTok: 10 },
  'claude-haiku-5-5': { inputPerMTok: 0.1, outputPerMTok: 0.5 },
  'gpt-5': { inputPerMTok: 1.25, outputPerMTok: 10 },
  'gpt-5-mini': { inputPerMTok: 0.25, outputPerMTok: 2 },
};

export const DEFAULT_MODELS: Record<ProviderId, AiConfig['models']> = {
  anthropic: { simple: 'claude-haiku-5-5', complex: 'claude-opus-5-5', vision: 'claude-opus-5-5' },
  openai: { simple: 'gpt-5-mini', complex: 'gpt-5', vision: 'gpt-5' },
  'openai-compatible': { simple: 'llama3.1', complex: 'llama3.1', vision: 'llava' },
};

export interface ToolCall { id: string; name: string; args: unknown }

export type NeutralMessage =
  | { role: 'user'; content: string; images?: { mime: string; base64: string }[] }
  | { role: 'assistant'; content: string; toolCalls?: ToolCall[]; raw?: { provider: ProviderId; content: unknown } }
  | { role: 'tool'; toolCallId: string; name: string; content: string; isError?: boolean };

export interface ToolSpec { name: string; description: string; parameters: Record<string, unknown> }

export interface TurnRequest {
  system: string;
  messages: NeutralMessage[];
  tools?: ToolSpec[];
  task: TaskKind;
  maxTokens?: number;
}

export interface TurnResult {
  text: string;
  toolCalls: ToolCall[];
  usage: { inputTokens: number; outputTokens: number };
  costUsd: number | null;
  model: string;
  stop: 'end' | 'tool' | 'length' | 'refusal' | 'other';
  raw?: { provider: ProviderId; content: unknown };
}

export class AiError extends Error {
  constructor(message: string, public kind: 'config' | 'limit' | 'auth' | 'rate' | 'network' | 'provider' | 'refusal') { super(message); }
}

export function costOf(model: string, usage: TurnResult['usage'], prices = DEFAULT_PRICES): number | null {
  const p = prices[model];
  if (!p) return null;
  return (usage.inputTokens * p.inputPerMTok + usage.outputTokens * p.outputPerMTok) / 1e6;
}

/** Ein einzelner Modellaufruf. */
export async function runTurn(cfg: AiConfig, req: TurnRequest): Promise<TurnResult> {
  const model = cfg.models[req.task];
  if (!model) throw new AiError('Kein Modell konfiguriert.', 'config');
  try {
    if (cfg.provider === 'anthropic') return await anthropicTurn(cfg, model, req);
    return await openaiTurn(cfg, model, req);
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw mapError(e);
  }
}

function mapError(e: unknown): AiError {
  const status = (e as { status?: number }).status;
  const msg = (e as Error).message ?? String(e);
  if (status === 401 || status === 403) return new AiError('Der KI-Anbieter hat den Schlüssel abgelehnt. Bitte API-Schlüssel prüfen.', 'auth');
  if (status === 429) return new AiError('Anfragelimit des KI-Anbieters erreicht. Bitte später erneut versuchen.', 'rate');
  if (status && status >= 500) return new AiError('Der KI-Anbieter ist vorübergehend nicht erreichbar.', 'provider');
  if (!status) return new AiError(`Keine Verbindung zum KI-Anbieter (${msg}).`, 'network');
  return new AiError(`KI-Fehler (${status}): ${msg}`, 'provider');
}

// ------------------------------------------------------------------ Anthropic

async function anthropicTurn(cfg: AiConfig, model: string, req: TurnRequest): Promise<TurnResult> {
  if (!cfg.apiKey && cfg.browser) throw new AiError('Kein API-Schlüssel hinterlegt.', 'config');
  const client = new Anthropic({ apiKey: cfg.apiKey, baseURL: cfg.baseUrl || undefined, dangerouslyAllowBrowser: !!cfg.browser });
  const messages: Anthropic.MessageParam[] = [];
  for (const m of req.messages) {
    if (m.role === 'user') {
      const content: Anthropic.ContentBlockParam[] = [];
      for (const img of m.images ?? []) content.push({ type: 'image', source: { type: 'base64', media_type: img.mime as 'image/jpeg', data: img.base64 } });
      content.push({ type: 'text', text: m.content || '(leer)' });
      messages.push({ role: 'user', content });
    } else if (m.role === 'assistant') {
      if (m.raw?.provider === 'anthropic') messages.push({ role: 'assistant', content: m.raw.content as Anthropic.ContentBlockParam[] });
      else {
        const content: Anthropic.ContentBlockParam[] = [];
        if (m.content) content.push({ type: 'text', text: m.content });
        for (const t of m.toolCalls ?? []) content.push({ type: 'tool_use', id: t.id, name: t.name, input: t.args as Record<string, unknown> });
        messages.push({ role: 'assistant', content });
      }
    } else {
      // Alle Werkzeugergebnisse eines Schritts in EINE Nutzernachricht
      const block: Anthropic.ToolResultBlockParam = { type: 'tool_result', tool_use_id: m.toolCallId, content: m.content, is_error: m.isError };
      const last = messages[messages.length - 1];
      if (last && last.role === 'user' && Array.isArray(last.content) && last.content.every((b) => (b as { type: string }).type === 'tool_result')) (last.content as Anthropic.ContentBlockParam[]).push(block);
      else messages.push({ role: 'user', content: [block] });
    }
  }
  const tools: Anthropic.Tool[] | undefined = req.tools?.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters as Anthropic.Tool.InputSchema }));
  const useFallbacks = cfg.anthropicFallbacks !== false && /^claude-(opus|sonnet|fable)/.test(model);
  const params: Record<string, unknown> = {
    model, max_tokens: req.maxTokens ?? 16000, system: req.system, messages, ...(tools?.length ? { tools } : {}),
    output_config: { effort: req.task === 'simple' ? 'low' : 'medium' },
  };
  const res = useFallbacks
    ? await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } as never) as unknown as Anthropic.Message
    : await client.messages.create(params as never) as unknown as Anthropic.Message;
  if (res.stop_reason === 'refusal') throw new AiError('Die Anfrage wurde vom KI-Modell abgelehnt.', 'refusal');
  const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map((b) => b.text).join('\n');
  const toolCalls = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, args: b.input }));
  const usage = { inputTokens: res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0), outputTokens: res.usage.output_tokens };
  const servedModel = res.model ?? model;
  return {
    text, toolCalls, usage, model: servedModel, costUsd: costOf(servedModel, usage, cfg.prices ?? DEFAULT_PRICES) ?? costOf(model, usage, cfg.prices ?? DEFAULT_PRICES),
    stop: res.stop_reason === 'tool_use' ? 'tool' : res.stop_reason === 'max_tokens' ? 'length' : res.stop_reason === 'end_turn' ? 'end' : 'other',
    raw: { provider: 'anthropic', content: res.content },
  };
}

// ------------------------------------------------------------------ OpenAI & kompatible

async function openaiTurn(cfg: AiConfig, model: string, req: TurnRequest): Promise<TurnResult> {
  if (!cfg.apiKey && cfg.provider === 'openai' && cfg.browser) throw new AiError('Kein API-Schlüssel hinterlegt.', 'config');
  const client = new OpenAI({ apiKey: cfg.apiKey || 'not-needed', baseURL: cfg.baseUrl || undefined, dangerouslyAllowBrowser: !!cfg.browser });
  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [{ role: 'system', content: req.system }];
  for (const m of req.messages) {
    if (m.role === 'user') {
      if (m.images?.length) {
        messages.push({ role: 'user', content: [
          ...m.images.map((i) => ({ type: 'image_url' as const, image_url: { url: `data:${i.mime};base64,${i.base64}` } })),
          { type: 'text' as const, text: m.content },
        ] });
      } else messages.push({ role: 'user', content: m.content });
    } else if (m.role === 'assistant') {
      messages.push({
        role: 'assistant', content: m.content || null,
        ...(m.toolCalls?.length ? { tool_calls: m.toolCalls.map((t) => ({ id: t.id, type: 'function' as const, function: { name: t.name, arguments: JSON.stringify(t.args ?? {}) } })) } : {}),
      });
    } else messages.push({ role: 'tool', tool_call_id: m.toolCallId, content: m.content });
  }
  const res = await client.chat.completions.create({
    model, messages,
    ...(req.tools?.length ? { tools: req.tools.map((t) => ({ type: 'function' as const, function: { name: t.name, description: t.description, parameters: t.parameters } })) } : {}),
  });
  const choice = res.choices[0];
  const toolCalls: ToolCall[] = (choice?.message.tool_calls ?? []).flatMap((t) => {
    if (t.type !== 'function') return [];
    let args: unknown = {};
    try { args = JSON.parse(t.function.arguments || '{}'); } catch { args = { __invalid: t.function.arguments }; }
    return [{ id: t.id, name: t.function.name, args }];
  });
  const usage = { inputTokens: res.usage?.prompt_tokens ?? 0, outputTokens: res.usage?.completion_tokens ?? 0 };
  if ((choice?.message as { refusal?: string | null })?.refusal) throw new AiError('Die Anfrage wurde vom KI-Modell abgelehnt.', 'refusal');
  return {
    text: choice?.message.content ?? '', toolCalls, usage, model, costUsd: costOf(model, usage, cfg.prices ?? DEFAULT_PRICES),
    stop: choice?.finish_reason === 'tool_calls' ? 'tool' : choice?.finish_reason === 'length' ? 'length' : choice?.finish_reason === 'stop' ? 'end' : 'other',
  };
}

// ------------------------------------------------------------------ Verbrauch & Cache

export interface UsageEntry { at: string; model: string; inputTokens: number; outputTokens: number; costUsd: number | null; purpose: string }

export function monthlySpend(entries: UsageEntry[], now = new Date()): number {
  const ym = now.toISOString().slice(0, 7);
  return entries.filter((e) => e.at.startsWith(ym)).reduce((s, e) => s + (e.costUsd ?? 0), 0);
}

export function assertWithinLimit(cfg: AiConfig, entries: UsageEntry[]): void {
  if (cfg.monthlyLimitUsd > 0 && monthlySpend(entries) >= cfg.monthlyLimitUsd) {
    throw new AiError(`Monatliches KI-Ausgabenlimit (${cfg.monthlyLimitUsd.toFixed(2)} USD) erreicht. Limit in den Einstellungen anpassen.`, 'limit');
  }
}

/** Schlüssel für die Zwischenspeicherung von Analyseergebnissen (identische Eingaben → kein zweiter Aufruf). */
export function cacheKey(cfg: AiConfig, req: TurnRequest): string {
  return bytesToHex(sha256(utf8ToBytes(JSON.stringify({ p: cfg.provider, m: cfg.models[req.task], s: req.system, msg: req.messages, t: req.tools?.map((t) => t.name) }))));
}

/** Verbindungsprüfung mit minimalem Aufruf. */
export async function testConnection(cfg: AiConfig): Promise<{ ok: boolean; message: string; model?: string }> {
  try {
    const r = await runTurn(cfg, { system: 'Antworte nur mit OK.', messages: [{ role: 'user', content: 'Test' }], task: 'simple', maxTokens: 256 });
    return { ok: true, message: `Verbindung erfolgreich (${r.model}).`, model: r.model };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}
