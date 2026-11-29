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

/**
 * chatgpt = „Mit ChatGPT anmelden“ (OpenAI „Sign in with ChatGPT“ für Open-Source-/lokale Apps):
 * nutzt das ChatGPT-Abo des Nutzers über die Responses-API (store=false, stream=true), kein API-Schlüssel.
 */
export type ProviderId = 'openai' | 'anthropic' | 'openai-compatible' | 'chatgpt';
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
  /** Für chatgpt: liefert ein gültiges (ggf. erneuertes) Access-Token aus der Geräte-Anmeldung. */
  getAccessToken?: () => Promise<string>;
  /** Eigene fetch-Implementierung (Android/Windows: nativ, ohne Browser-CORS-Sperren). */
  fetch?: typeof fetch;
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
  // Modelle des ChatGPT-Abos werden nach der Anmeldung über /v1/models geladen und vom Nutzer gewählt.
  chatgpt: { simple: '', complex: '', vision: '' },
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
  /** Websuche des Anbieters erlauben (Produkt-/Preisrecherche), optional auf Domains beschränkt. */
  webSearch?: { allowedDomains?: string[]; maxUses?: number };
}

export interface WebSource { url: string; title?: string }

export interface TurnResult {
  text: string;
  toolCalls: ToolCall[];
  usage: { inputTokens: number; outputTokens: number };
  costUsd: number | null;
  model: string;
  stop: 'end' | 'tool' | 'length' | 'refusal' | 'other';
  raw?: { provider: ProviderId; content: unknown };
  /** Von der Websuche tatsächlich abgerufene/zitierte Quellen. */
  sources?: WebSource[];
  /** Läuft über das ChatGPT-Abo (keine API-Kosten). */
  viaSubscription?: boolean;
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
    if (cfg.provider === 'chatgpt') {
      if (!cfg.getAccessToken) throw new AiError('Bitte zuerst mit ChatGPT anmelden.', 'config');
      return await responsesTurn(cfg, model, req, await cfg.getAccessToken(), true);
    }
    if (cfg.provider === 'openai' && !cfg.baseUrl) return await responsesTurn(cfg, model, req, cfg.apiKey ?? '', false);
    return await openaiTurn(cfg, model, req);
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw mapError(e);
  }
}

/** Fehlercodes der ChatGPT-Abo-Nutzung (developers.openai.com/siwc, Errors and recovery). */
export const CHATGPT_USAGE_URL = 'https://chatgpt.com/settings/usage';
function subscriptionError(code: string | undefined): AiError | null {
  switch (code) {
    case 'subscription_sharing_usage_limit_exceeded': return new AiError(`Ihr ChatGPT-Nutzungslimit ist erreicht. Nutzung verwalten: ${CHATGPT_USAGE_URL}`, 'limit');
    case 'subscription_sharing_usage_unavailable': case 'subscription_sharing_user_unavailable': return new AiError('ChatGPT ist vorübergehend nicht verfügbar. Bitte gleich erneut versuchen.', 'provider');
    case 'subscription_sharing_user_not_eligible': return new AiError('Ihr ChatGPT-Konto/Abo erlaubt die Nutzung in Apps nicht.', 'auth');
    case 'subscription_sharing_invalid_user': case 'chatpass_v2_scope_not_authorized': case 'chatpass_v2_invalid_authorization_context': return new AiError('ChatGPT-Anmeldung ungültig – bitte erneut mit ChatGPT anmelden.', 'auth');
    case 'subscription_sharing_unsupported_capability': return new AiError('Diese Funktion wird mit dem ChatGPT-Abo nicht unterstützt (z. B. Websuche für dieses Konto).', 'provider');
    case 'subscription_sharing_route_not_supported': return new AiError('Diese Anfrage ist mit dem ChatGPT-Abo nicht erlaubt.', 'provider');
  }
  return null;
}

function mapError(e: unknown): AiError {
  const status = (e as { status?: number }).status;
  const msg = (e as Error).message ?? String(e);
  const code = (e as { code?: string; error?: { code?: string } }).code ?? (e as { error?: { code?: string } }).error?.code;
  const sub = subscriptionError(code ?? (/(subscription_sharing_\w+|chatpass_v2_\w+)/.exec(msg)?.[1]));
  if (sub) return sub;
  if (status === 401 || status === 403) return new AiError('Der KI-Anbieter hat den Schlüssel abgelehnt. Bitte API-Schlüssel prüfen.', 'auth');
  if (status === 429) return new AiError('Anfragelimit des KI-Anbieters erreicht. Bitte später erneut versuchen.', 'rate');
  if (status && status >= 500) return new AiError('Der KI-Anbieter ist vorübergehend nicht erreichbar.', 'provider');
  if (!status) return new AiError('Keine Verbindung zum KI-Anbieter. Bitte Internetverbindung prüfen und erneut versuchen.', 'network');
  return new AiError(`KI-Fehler (${status}): ${msg}`, 'provider');
}

// ------------------------------------------------------------------ Anthropic

async function anthropicTurn(cfg: AiConfig, model: string, req: TurnRequest): Promise<TurnResult> {
  if (!cfg.apiKey && cfg.browser) throw new AiError('Kein API-Schlüssel hinterlegt.', 'config');
  const client = new Anthropic({ apiKey: cfg.apiKey, baseURL: cfg.baseUrl || undefined, dangerouslyAllowBrowser: !!cfg.browser, ...(cfg.fetch ? { fetch: cfg.fetch } : {}) });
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
  const tools: unknown[] | undefined = req.tools?.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters as Anthropic.Tool.InputSchema }));
  const allTools: unknown[] = [...(tools ?? [])];
  if (req.webSearch) allTools.push({ type: 'web_search_20260209', name: 'web_search', max_uses: req.webSearch.maxUses ?? 8, ...(req.webSearch.allowedDomains?.length ? { allowed_domains: req.webSearch.allowedDomains } : {}) });
  const useFallbacks = cfg.anthropicFallbacks !== false && /^claude-(opus|sonnet|fable)/.test(model);
  const params: Record<string, unknown> = {
    model, max_tokens: req.maxTokens ?? 16000, system: req.system, messages, ...(allTools.length ? { tools: allTools } : {}),
    output_config: { effort: req.task === 'simple' ? 'low' : 'medium' },
  };
  const call = (p: Record<string, unknown>) => (useFallbacks
    ? client.beta.messages.create({ ...p, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } as never)
    : client.messages.create(p as never)) as unknown as Promise<Anthropic.Message>;
  let res = await call(params);
  // Lange Websuchen können pausieren (pause_turn) → Antwort zurückgeben, Server setzt fort
  const content: Anthropic.ContentBlock[] = [...res.content];
  for (let i = 0; i < 4 && res.stop_reason === ('pause_turn' as never); i++) {
    res = await call({ ...params, messages: [...messages, { role: 'assistant', content: res.content }] });
    content.push(...res.content);
  }
  res = { ...res, content };
  if (res.stop_reason === 'refusal') throw new AiError('Die Anfrage wurde vom KI-Modell abgelehnt.', 'refusal');
  const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map((b) => b.text).join('\n');
  const toolCalls = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, args: b.input }));
  const usage = { inputTokens: res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0), outputTokens: res.usage.output_tokens };
  const servedModel = res.model ?? model;
  const sources: WebSource[] = [];
  for (const b of res.content as unknown as { type: string; content?: unknown; citations?: { url?: string; title?: string }[] }[]) {
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content as { url?: string; title?: string }[]) if (r.url) sources.push({ url: r.url, title: r.title });
    for (const c of b.citations ?? []) if (c.url) sources.push({ url: c.url, title: c.title });
  }
  return {
    sources,
    text, toolCalls, usage, model: servedModel, costUsd: costOf(servedModel, usage, cfg.prices ?? DEFAULT_PRICES) ?? costOf(model, usage, cfg.prices ?? DEFAULT_PRICES),
    stop: res.stop_reason === 'tool_use' ? 'tool' : res.stop_reason === 'max_tokens' ? 'length' : res.stop_reason === 'end_turn' ? 'end' : 'other',
    raw: { provider: 'anthropic', content: res.content },
  };
}

// ------------------------------------------------------------------ OpenAI & kompatible

async function openaiTurn(cfg: AiConfig, model: string, req: TurnRequest): Promise<TurnResult> {
  if (!cfg.apiKey && cfg.provider === 'openai' && cfg.browser) throw new AiError('Kein API-Schlüssel hinterlegt.', 'config');
  const client = new OpenAI({ apiKey: cfg.apiKey || 'not-needed', baseURL: cfg.baseUrl || undefined, dangerouslyAllowBrowser: !!cfg.browser, ...(cfg.fetch ? { fetch: cfg.fetch } : {}) });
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

// ------------------------------------------------------------------ OpenAI Responses-API (API-Schlüssel oder ChatGPT-Abo)

async function responsesTurn(cfg: AiConfig, model: string, req: TurnRequest, token: string, subscription: boolean): Promise<TurnResult> {
  if (!model) throw new AiError(subscription ? 'Bitte in den Einstellungen ein ChatGPT-Modell auswählen.' : 'Kein Modell konfiguriert.', 'config');
  if (!token) throw new AiError(subscription ? 'Bitte zuerst mit ChatGPT anmelden.' : 'Kein API-Schlüssel hinterlegt.', 'config');
  const client = new OpenAI({ apiKey: token, baseURL: 'https://api.openai.com/v1', dangerouslyAllowBrowser: !!cfg.browser, maxRetries: subscription ? 0 : 2, ...(cfg.fetch ? { fetch: cfg.fetch } : {}) });
  const input: unknown[] = [];
  for (const m of req.messages) {
    if (m.role === 'user') {
      input.push({ role: 'user', content: [
        ...(m.images ?? []).map((i) => ({ type: 'input_image', image_url: `data:${i.mime};base64,${i.base64}`, detail: 'auto' })),
        { type: 'input_text', text: m.content || '(leer)' },
      ] });
    } else if (m.role === 'assistant') {
      if (m.content) input.push({ role: 'assistant', content: m.content });
      for (const t of m.toolCalls ?? []) input.push({ type: 'function_call', call_id: t.id, name: t.name, arguments: JSON.stringify(t.args ?? {}) });
    } else input.push({ type: 'function_call_output', call_id: m.toolCallId, output: m.content });
  }
  const tools: unknown[] = (req.tools ?? []).map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.parameters, strict: false }));
  if (req.webSearch) tools.push({ type: 'web_search', ...(req.webSearch.allowedDomains?.length ? { filters: { allowed_domains: req.webSearch.allowedDomains } } : {}) });
  const body: Record<string, unknown> = {
    model, instructions: req.system, input, store: false, stream: true,
    ...(tools.length ? { tools } : {}),
    ...(req.webSearch ? { include: ['web_search_call.action.sources'] } : {}),
    // max_output_tokens ist bei der Abo-Nutzung nicht erlaubt
    ...(!subscription && req.maxTokens ? { max_output_tokens: req.maxTokens } : {}),
  };
  const stream = await client.responses.create(body as never) as unknown as AsyncIterable<{ type: string; response?: Record<string, unknown> }>;
  let final: Record<string, unknown> | null = null;
  for await (const ev of stream) {
    if (ev.type === 'response.completed') final = ev.response ?? null;
    else if (ev.type === 'response.failed' || ev.type === 'error') {
      const err = (ev.response?.error ?? ev) as { code?: string; message?: string };
      throw subscriptionError(err.code) ?? new AiError(`KI-Fehler: ${err.message ?? err.code ?? 'unbekannt'}`, 'provider');
    } else if (ev.type === 'response.incomplete') final = ev.response ?? null;
  }
  if (!final) throw new AiError('Die Antwort wurde unterbrochen. Bitte erneut versuchen.', 'network');
  const output = (final.output ?? []) as { type: string; content?: { type: string; text?: string; annotations?: { type: string; url?: string; title?: string }[] }[]; call_id?: string; name?: string; arguments?: string; action?: { sources?: { url?: string; title?: string }[] } }[];
  let text = '';
  const toolCalls: ToolCall[] = [];
  const sources: WebSource[] = [];
  for (const o of output) {
    if (o.type === 'message') for (const c of o.content ?? []) {
      if (c.type === 'output_text' && c.text) text += (text ? '\n' : '') + c.text;
      if (c.type === 'refusal') throw new AiError('Die Anfrage wurde vom KI-Modell abgelehnt.', 'refusal');
      for (const a of c.annotations ?? []) if (a.type === 'url_citation' && a.url) sources.push({ url: a.url, title: a.title });
    }
    if (o.type === 'function_call' && o.name) {
      let args: unknown = {};
      try { args = JSON.parse(o.arguments || '{}'); } catch { args = { __invalid: o.arguments }; }
      toolCalls.push({ id: o.call_id ?? o.name, name: o.name, args });
    }
    if (o.type === 'web_search_call') for (const src of o.action?.sources ?? []) if (src.url) sources.push({ url: src.url, title: src.title });
  }
  const u = (final.usage ?? {}) as { input_tokens?: number; output_tokens?: number };
  const usage = { inputTokens: u.input_tokens ?? 0, outputTokens: u.output_tokens ?? 0 };
  return {
    text, toolCalls, usage, model: String(final.model ?? model), sources, viaSubscription: subscription,
    costUsd: subscription ? 0 : costOf(model, usage, cfg.prices ?? DEFAULT_PRICES),
    stop: toolCalls.length ? 'tool' : final.status === 'incomplete' ? 'length' : 'end',
  };
}

/** Modelle, die das angemeldete ChatGPT-Konto nutzen darf (visibility == "list", slug = Modell-ID). */
export async function listChatGptModels(accessToken: string, fetchFn: typeof fetch = fetch): Promise<{ id: string; name: string }[]> {
  const r = await fetchFn('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${accessToken}` } }).catch(() => { throw new AiError('Keine Verbindung zu OpenAI. Bitte Internet prüfen und „Modelle neu laden“ tippen.', 'network'); });
  if (!r.ok) throw new AiError(`Modellliste konnte nicht geladen werden (${r.status}).`, r.status === 401 ? 'auth' : 'provider');
  const j = (await r.json()) as { models?: Record<string, unknown>[]; data?: Record<string, unknown>[] };
  return (j.models ?? j.data ?? [])
    .filter((m) => m.visibility === undefined || m.visibility === 'list')
    .map((m) => ({ id: String(m.slug ?? m.id ?? ''), name: String(m.display_name ?? m.slug ?? m.id ?? '') }))
    .filter((m) => m.id);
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

/** Modellliste für API-Schlüssel-Anbieter (für die einfache Modellauswahl in der Einrichtung). */
export async function listModels(provider: ProviderId, apiKey: string, fetchFn: typeof fetch = fetch): Promise<{ id: string; name: string }[]> {
  if (provider === 'anthropic') {
    const r = await fetchFn('https://api.anthropic.com/v1/models?limit=50', { headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } });
    if (!r.ok) throw new AiError(r.status === 401 ? 'Schlüssel ungültig.' : `Modellliste nicht verfügbar (${r.status}).`, r.status === 401 ? 'auth' : 'provider');
    const j = (await r.json()) as { data?: { id: string; display_name?: string }[] };
    return (j.data ?? []).map((m) => ({ id: m.id, name: m.display_name ?? m.id }));
  }
  if (provider === 'openai') {
    const r = await fetchFn('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${apiKey}` } });
    if (!r.ok) throw new AiError(r.status === 401 ? 'Schlüssel ungültig.' : `Modellliste nicht verfügbar (${r.status}).`, r.status === 401 ? 'auth' : 'provider');
    const j = (await r.json()) as { data?: { id: string }[] };
    return (j.data ?? []).map((m) => m.id).filter((id) => /^(gpt|o\d)/.test(id) && !/audio|realtime|tts|transcribe|image|search|embedding/.test(id)).sort().reverse().map((id) => ({ id, name: id }));
  }
  return [];
}
