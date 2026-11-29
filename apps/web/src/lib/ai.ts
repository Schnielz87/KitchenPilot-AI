/** KI-Transport: über den eigenen Server (empfohlen) oder direkt mit eigenem Schlüssel auf dem Gerät. */
import { AiError, assertWithinLimit, cacheKey, runTurn, type AiConfig, type TurnRequest, type TurnResult, type UsageEntry } from '@kitchenpilot/core';
import { get, set } from 'idb-keyval';
import { serverAiTurn } from './api';
import { chatgptBridge, nativeFetch, platform, secretStore } from './platform';
import { getState } from './store';

export const keyName = (provider: string) => `ai-key-${provider}`;

export async function deviceConfig(): Promise<AiConfig> {
  const s = getState().settings;
  if (s.aiProvider === 'chatgpt') {
    const b = chatgptBridge();
    if (!b) throw new AiError('„Mit ChatGPT anmelden“ gibt es in der Android- und Windows-App.', 'config');
    return { provider: 'chatgpt', models: s.aiModels, monthlyLimitUsd: 0, browser: true, getAccessToken: () => b.accessToken(), fetch: nativeFetch() };
  }
  const apiKey = (await secretStore().get(keyName(s.aiProvider))) ?? undefined;
  return { provider: s.aiProvider, apiKey, baseUrl: s.aiBaseUrl || undefined, models: s.aiModels, monthlyLimitUsd: s.aiMonthlyLimitUsd, browser: true, ...(s.aiProvider === 'openai-compatible' ? {} : { fetch: nativeFetch() }) };
}

export async function usageLog(): Promise<UsageEntry[]> { return ((await get('ai-usage')) as UsageEntry[] | undefined) ?? []; }

export async function aiTurn(req: TurnRequest, purpose = 'chat', cache = false): Promise<TurnResult> {
  const s = getState().settings;
  if (s.aiMode === 'off') throw new AiError('KI ist ausgeschaltet. Bitte unter Einstellungen → KI-Verbindung einrichten. Alle anderen Funktionen bleiben nutzbar.', 'config');
  // ChatGPT-Abo läuft immer direkt vom Gerät (Token gehört dem Nutzer, nie über den Server)
  if (s.aiMode === 'server' && s.aiProvider !== 'chatgpt') {
    if (!getState().auth.token) throw new AiError('Für die KI über den Server bitte zuerst anmelden.', 'config');
    try { return await serverAiTurn(req, { purpose, cache }); } catch (e) { throw new AiError((e as Error).message, 'provider'); }
  }
  const cfg = await deviceConfig();
  if (!cfg.apiKey && cfg.provider !== 'openai-compatible' && cfg.provider !== 'chatgpt') throw new AiError('Kein API-Schlüssel auf diesem Gerät hinterlegt.', 'config');
  const log = await usageLog();
  assertWithinLimit(cfg, log);
  const ck = cache && !req.tools?.length ? cacheKey(cfg, req) : null;
  if (ck) { const hit = (await get(`ai-cache:${ck}`)) as TurnResult | undefined; if (hit) return hit; }
  const r = await runTurn(cfg, req);
  log.push({ at: new Date().toISOString(), model: r.model, inputTokens: r.usage.inputTokens, outputTokens: r.usage.outputTokens, costUsd: r.costUsd, purpose });
  await set('ai-usage', log.slice(-2000));
  if (ck) await set(`ai-cache:${ck}`, r);
  return r;
}

export function aiAvailableHint(): string {
  const s = getState().settings;
  if (s.aiMode === 'off') return 'KI aus';
  if (!s.aiModels.complex) return 'KI nicht verbunden';
  if (s.aiProvider === 'chatgpt') return 'Mit ChatGPT verbunden';
  if (s.aiMode === 'server') return getState().auth.token ? 'KI über Server' : 'KI über Server (nicht angemeldet)';
  return `KI direkt (${s.aiProvider}, ${secretStore().secure ? 'Schlüssel geschützt' : 'Schlüssel nur für diese Sitzung'})`;
}

export const aiReady = (s = getState().settings) => s.aiMode !== 'off' && !!s.aiModels.complex;

export const isBrowserOnly = () => platform() === 'web';
