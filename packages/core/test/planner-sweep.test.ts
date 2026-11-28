import { describe, expect, it } from 'vitest';
import { checkVariant, planStandardVariants, rectangularRoom } from '../src';
import { M, project } from './fixtures';

describe('Planer über viele Raumgrößen', () => {
  it('liefert nie Varianten mit kritischen Befunden', () => {
    const problems: string[] = [];
    let planned = 0;
    for (let w = 2000; w <= 5600; w += 400) {
      for (let d = 1800; d <= 5000; d += 400) {
        for (const withDoor of [false, true]) {
          const room = rectangularRoom(M(w), M(d), M(2450));
          room.connections.push({ id: 'wa', kind: 'water', wallId: 'w1', offsetMm: M(Math.round(w / 2)), heightMm: M(500), visibility: 'visible' });
          room.openings.push({ id: 'win', kind: 'window', wallId: 'w3', offsetMm: M(Math.round(w / 2) - 500), widthMm: M(1000), heightMm: M(1200), sillMm: M(950) });
          if (withDoor) room.openings.push({ id: 'door', kind: 'door', wallId: 'w4', offsetMm: M(200), widthMm: M(860), heightMm: M(2000), sillMm: M(0), swingInward: true });
          const p = project(room);
          for (const v of planStandardVariants(p).variants) {
            planned++;
            const crit = checkVariant(p, v).findings.filter((f) => f.severity === 'critical');
            if (crit.length) problems.push(`${w}x${d}${withDoor ? '+Tür' : ''} ${v.name}: ${crit.map((c) => c.message).join(' | ')}`);
          }
        }
      }
    }
    expect(planned).toBeGreaterThan(100);
    expect(problems.slice(0, 15)).toEqual([]);
  });
});
