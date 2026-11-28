import { describe, expect, it } from 'vitest';
import { checkVariant, improvements, planVariant, simulate, storageAnalysis } from '../src';
import { project } from './fixtures';

describe('Verbesserungen, Stauraum, Simulation', () => {
  it('Vorschläge verschlechtern die Prüfung nie und haben Preisauswirkung', () => {
    const p = project();
    const v = planVariant(p, { strategy: 'value' }).variant!;
    const list = improvements(p, v, { estimateServices: true });
    expect(list.length).toBeGreaterThan(0);
    for (const i of list) {
      expect(checkVariant(p, i.variant).counts.critical).toBe(0);
      expect(typeof i.priceDeltaCents).toBe('number');
    }
  });
  it('Stauraum und Arbeitswege werden berechnet', () => {
    const p = project();
    p.wishes.householdSize = 4;
    const v = planVariant(p, { strategy: 'storage' }).variant!;
    const s = storageAnalysis(p, v);
    expect(s.availableLitres).toBeGreaterThan(100);
    expect(s.needLitres).toBeGreaterThan(0);
    const sim = simulate(p, v, 2);
    expect(sim.steps.length).toBeGreaterThan(3);
    expect(sim.totalMm).toBeGreaterThan(0);
  });
});
