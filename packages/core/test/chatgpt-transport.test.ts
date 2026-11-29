import { describe, expect, it } from 'vitest';
import { listChatGptModels, runTurn, type AiConfig } from '../src';

/** Simuliert die native HTTP-Schicht: komplette SSE-Antwort als Text (kein Streaming). */
function sse(events: unknown[]): string {
  return events.map((e) => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

function cfg(fetchImpl: typeof fetch): AiConfig {
  return { provider: 'chatgpt', models: { simple: 'gpt-x', complex: 'gpt-x', vision: 'gpt-x' }, monthlyLimitUsd: 0, browser: true, getAccessToken: async () => 'tok', fetch: fetchImpl };
}

describe('ChatGPT-Abo über native fetch', () => {
  it('lädt die Modellliste (nur visibility=list)', async () => {
    const f = (async (url: string, init: RequestInit) => {
      expect(String(url)).toBe('https://api.openai.com/v1/models');
      expect(new Headers(init.headers).get('authorization')).toBe('Bearer tok');
      return new Response(JSON.stringify({ models: [{ slug: 'gpt-a', display_name: 'GPT A', visibility: 'list' }, { slug: 'hidden', visibility: 'hide' }] }));
    }) as unknown as typeof fetch;
    expect(await listChatGptModels('tok', f)).toEqual([{ id: 'gpt-a', name: 'GPT A' }]);
  });

  it('Antwort, Werkzeugaufruf und Quellen; store=false, stream=true', async () => {
    let body: Record<string, unknown> = {};
    const f = (async (_url: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return new Response(sse([
        { type: 'response.created', response: { id: 'r1' } },
        { type: 'response.completed', response: { id: 'r1', model: 'gpt-x', status: 'completed', usage: { input_tokens: 10, output_tokens: 5 }, output: [
          { type: 'web_search_call', action: { sources: [{ url: 'https://www.ikea.com/de/de/p/a/' }] } },
          { type: 'message', content: [{ type: 'output_text', text: 'Hallo', annotations: [{ type: 'url_citation', url: 'https://www.ikea.com/de/de/p/b/' }] }] },
          { type: 'function_call', call_id: 'c1', name: 'check_fit', arguments: '{"variantId":"v"}' },
        ] } },
      ]), { headers: { 'content-type': 'text/event-stream' } });
    }) as unknown as typeof fetch;
    const r = await runTurn(cfg(f), { system: 's', messages: [{ role: 'user', content: 'Hi' }], task: 'complex', tools: [{ name: 'check_fit', description: 'd', parameters: { type: 'object', properties: {} } }], webSearch: { allowedDomains: ['ikea.com'] } });
    expect(body.store).toBe(false);
    expect(body.stream).toBe(true);
    expect(body.max_output_tokens).toBeUndefined();
    expect(r.text).toBe('Hallo');
    expect(r.toolCalls).toEqual([{ id: 'c1', name: 'check_fit', args: { variantId: 'v' } }]);
    expect(r.sources?.map((x) => x.url)).toEqual(['https://www.ikea.com/de/de/p/a/', 'https://www.ikea.com/de/de/p/b/']);
    expect(r.costUsd).toBe(0);
  });

  it('Abo-Limit wird verständlich gemeldet', async () => {
    const f = (async () => new Response(sse([{ type: 'response.failed', response: { error: { code: 'subscription_sharing_usage_limit_exceeded', message: 'limit' } } }]), { headers: { 'content-type': 'text/event-stream' } })) as unknown as typeof fetch;
    await expect(runTurn(cfg(f), { system: 's', messages: [{ role: 'user', content: 'Hi' }], task: 'simple' })).rejects.toThrow(/Nutzungslimit/);
  });

  it('Netzwerkfehler → verständliche Meldung statt "Failed to fetch"', async () => {
    const f = (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch;
    await expect(listChatGptModels('tok', f)).rejects.toThrow(/Keine Verbindung zu OpenAI/);
  });
});
