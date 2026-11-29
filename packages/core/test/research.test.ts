import { describe, expect, it } from 'vitest';
import { classifyOffer, confirmOfferPrices, evaluateResearch, KNOWN_PROVIDERS, planVariant, researchNeeds, researchProvider, summarize } from '../src';
import { project } from './fixtures';

const ikea = KNOWN_PROVIDERS.find((p) => p.id === 'ikea')!;

describe('Automatische Händler-Recherche', () => {
  const p = project();
  const v = planVariant(p, { strategy: 'value' }).variant!;
  const mod = v.modules.find((m) => m.type === 'base-drawer')!;
  const okUrl = 'https://www.ikea.com/de/de/p/metod-unterschrank-12345/';

  it('übernimmt nur belegte Händlerlinks, Rest bleibt offen', () => {
    const text = JSON.stringify({ system: 'METOD', items: [
      { ref: `module:${mod.id}`, name: 'METOD Unterschrank', priceEur: '189,00', url: okUrl },
      { ref: 'appliance:oven', name: 'Backofen X', manufacturer: 'Bosch', priceEur: 499, url: 'https://www.ikea.com/de/de/p/erfunden-999/' },
      { ref: 'appliance:fridge', name: 'Kühlschrank Y', priceEur: 699, url: 'https://www.anderer-shop.de/kuehlschrank' },
      { ref: 'service:assembly', name: 'Küchenmontage', priceEur: null, url: 'https://www.ikea.com/de/de/customer-service/services/montage/' },
    ], notFound: [] });
    const r = evaluateResearch(p, v, ikea, { text, sources: [{ url: okUrl }, { url: 'https://www.ikea.com/de/de/customer-service/services/montage' }] }, '2026-11-29T10:00:00Z');
    expect(r.accepted).toBe(2);
    expect(r.rejected.map((x) => x.reason)).toEqual(expect.arrayContaining([expect.stringContaining('erfunden'), expect.stringContaining('ikea.com')]));
    const line = r.offer.lines.find((l) => l.moduleId === mod.id && l.unitCents !== null)!;
    expect(line.unitCents).toBe(18900);
    expect(line.status).toBe('estimated');
    expect(line.source).toContain(okUrl);
    const assembly = r.offer.lines.find((l) => l.category === 'assembly')!;
    expect(assembly.unitCents).toBeNull();
    expect(assembly.status).toBe('open');
    expect(r.offer.lines.filter((l) => l.status === 'open').length).toBeGreaterThanOrEqual(researchNeeds(p, v).refs.length - 1 - 1);
    expect(summarize(r.offer.lines).complete).toBe(false);
    expect(classifyOffer(r.offer)).toBe('incomplete');
  });

  it('Prüfung durch den Nutzer bestätigt nur Positionen mit Link und Preis', () => {
    const text = JSON.stringify({ items: [{ ref: `module:${mod.id}`, name: 'METOD', priceEur: 189, url: okUrl }] });
    const r = evaluateResearch(p, v, ikea, { text, sources: [{ url: okUrl }] });
    const c = confirmOfferPrices(r.offer);
    expect(c.lines.find((l) => l.url === okUrl)!.status).toBe('confirmed');
    expect(c.lines.filter((l) => l.unitCents === null).every((l) => l.status === 'open')).toBe(true);
  });

  it('Anfrage ist auf die Händler-Domain beschränkt; KI-Fehler liefert keine Daten', async () => {
    let seen: unknown;
    await expect(researchProvider(p, v, ikea, async (req) => { seen = req.webSearch; throw new Error('offline'); })).rejects.toThrow();
    expect(seen).toMatchObject({ allowedDomains: ['ikea.com'] });
    await expect(researchProvider(p, v, ikea, async () => ({ text: 'Ich habe nichts gefunden.', toolCalls: [], usage: { inputTokens: 1, outputTokens: 1 }, costUsd: 0, model: 'x', stop: 'end' }))).rejects.toThrow();
  });
});
