import { describe, expect, it } from 'vitest';
import { answer, canPlan, checkVariant, createProject, nextQuestion, planPreview, previousQuestion, progress, type Answer } from '../src';

const ANSWERS: Record<string, Answer> = {
  'room.shape': 'rect', 'room.method': 'manual', 'room.walls': { w1: 360, w2: 300 }, 'room.height': 250,
  'room.door': { wall: 'w4', offset: 180, width: 90, inward: true },
  'room.window': { wall: 'w3', offset: 120, width: 120, sill: 100 }, 'room.window2': null,
  'room.water': { wall: 'w1', offset: 150 }, 'room.stove': { wall: 'w1', offset: 280 }, 'room.radiator': null, 'room.reuse': [],
  'needs.household': '3', 'needs.bodyHeight': 178, 'needs.cooking': 'high', 'needs.appliances': ['sink', 'dishwasher', 'cooktop', 'oven', 'fridge', 'hood'],
  'needs.highOven': 'yes', 'needs.cooktop': 'induction', 'needs.hood': 'downdraft', 'needs.brandMode': 'each', 'needs.brandEach': { oven: 'Miele' }, 'needs.brandStrength': 'must', 'needs.layout': '', 'needs.budget': 12000,
  'design.style': 'modern', 'design.color': 'Anthrazit', 'design.finish': 'matt', 'design.handles': 'handleless', 'design.opening': 'push',
  'design.drawers': 'many', 'design.wall': 'shelves', 'design.worktop': 'Holz Eiche',
};

describe('Planungsassistent', () => {
  it('fragt der Reihe nach: Raum → Bedarf → Gestaltung, dann Vorschau ohne kritische Fehler', () => {
    let p = createProject('Test');
    const order: string[] = [];
    expect(canPlan(p).ok).toBe(false);
    for (let q = nextQuestion(p); q; q = nextQuestion(p)) {
      order.push(q.id);
      expect(q.id in ANSWERS, q.id).toBe(true);
      p = answer(p, q.id, ANSWERS[q.id]);
      if (order.length > 60) throw new Error('Endlosschleife');
    }
    expect(order[0]).toBe('room.shape');
    expect(order.indexOf('room.walls')).toBeLessThan(order.indexOf('needs.household'));
    expect(order.indexOf('needs.budget')).toBeLessThan(order.indexOf('design.style'));
    expect(progress(p)).toMatchObject({ percent: 100, phase: 'fertig' });
    expect(canPlan(p).ok).toBe(true);
    expect(p.room.walls.map((w) => w.lengthMm.valueMm)).toEqual([3600, 3000, 3600, 3000]);
    expect(p.room.walls.every((w) => w.lengthMm.confirmed)).toBe(true);
    expect(p.budget.maxTotalCents).toBe(1_200_000);

    const { project } = planPreview(p, 'x');
    expect(project.variants.length).toBe(3);
    for (const v of project.variants) {
      const crit = checkVariant(project, v).findings.filter((f) => f.severity === 'critical');
      expect(crit, `${v.name}: ${crit.map((c) => c.message).join(' | ')}`).toEqual([]);
      expect(v.modules.some((m) => m.type === 'base')).toBe(false);       // möglichst viele Schubladen
      expect(v.modules.some((m) => m.type === 'wall')).toBe(false);       // offene Regale statt Hängeschränke
      expect(v.modules.some((m) => m.type === 'hood')).toBe(false);       // Kochfeldabzug
      expect(v.modules.some((m) => (m.appliances ?? []).includes('hood'))).toBe(true);
      expect(v.style.handle).toBe('handleless');
      expect(v.style.frontColor).toContain('Anthrazit');
      expect(v.worktop.material).toBe('Holz Eiche');
    }
    expect(project.variants.some((v) => v.modules.some((m) => m.type === 'tall-oven'))).toBe(true);
  });

  it('„Zurück“ öffnet die vorige Frage, Antworten werden ersetzt statt angehäuft', () => {
    let p = createProject('Test');
    for (const id of ['room.shape', 'room.method', 'room.walls', 'room.height', 'room.door']) p = answer(p, id, ANSWERS[id]);
    expect(previousQuestion(p, nextQuestion(p)!.id)!.id).toBe('room.door');
    p = answer(p, 'room.door', { wall: 'w2', offset: 50, width: 80, inward: false });
    expect(p.room.openings.filter((o) => o.kind === 'door')).toHaveLength(1);
    expect(p.room.openings[0]).toMatchObject({ wallId: 'w2', swingInward: false });
    p = answer(p, 'room.door', null);
    expect(p.room.openings.filter((o) => o.kind === 'door')).toHaveLength(0);
  });

  it('Backofen-Frage entfällt ohne Backofen', () => {
    let p = createProject('Test');
    p = answer(p, 'needs.appliances', ['sink', 'cooktop', 'fridge']);
    expect(p.interview!.done).toContain('needs.appliances');
    const ids: string[] = [];
    for (let q = nextQuestion(p); q; q = nextQuestion(p)) { ids.push(q.id); p = answer(p, q.id, ANSWERS[q.id] ?? null); }
    expect(ids).not.toContain('needs.highOven');
  });
});

describe('Markenwünsche im Assistenten', () => {
  it('egal → keine Markenwünsche; einzelne Geräte → nur gewählte; Wichtigkeit gilt für alle', () => {
    let p = createProject('Test');
    p = answer(p, 'needs.appliances', ['sink', 'oven', 'fridge', 'dishwasher', 'cooktop']);
    p = answer(p, 'needs.brandMode', 'any');
    expect(p.wishes.brandWishes).toEqual([]);
    expect(nextQuestion(p)?.id).not.toBe('needs.brandAll');
    p = answer(p, 'needs.brandMode', 'each');
    p = answer(p, 'needs.brandEach', { oven: 'Miele', fridge: 'Liebherr', dishwasher: '', sink: '' });
    expect(p.wishes.brandWishes.map((b) => `${b.category}:${b.brand}`)).toEqual(['oven:Miele', 'fridge:Liebherr']);
    p = answer(p, 'needs.brandStrength', 'must');
    expect(p.wishes.brandWishes.every((b) => b.strength === 'must')).toBe(true);
    p = answer(p, 'needs.brandMode', 'all');
    p = answer(p, 'needs.brandAll', 'Bosch');
    expect(p.wishes.brandWishes.map((b) => b.category).sort()).toEqual(['cooktop', 'dishwasher', 'fridge', 'oven']);
    expect(p.wishes.brandWishes.every((b) => b.brand === 'Bosch' && b.strength === 'must')).toBe(true);
  });
});

describe('Wände und mehrere Fenster', () => {
  it('Gegenüberliegende Wände werden übernommen, abweichende Längen bleiben erhalten; zweites Fenster', () => {
    let p = createProject('T');
    p = answer(p, 'room.walls', { w1: 400, w2: 280 });
    expect(p.room.walls.map((w) => w.lengthMm.valueMm)).toEqual([4000, 2800, 4000, 2800]);
    p = answer(p, 'room.walls', { w1: 400, w2: 280, w3: 395 });
    expect(p.room.walls[2].lengthMm.valueMm).toBe(3950);
    p = answer(p, 'room.window', { wall: 'w3', offset: 50, width: 100, sill: 95 });
    p = answer(p, 'room.window2', { wall: 'w2', offset: 80, width: 80, sill: 95 });
    expect(p.room.openings.filter((o) => o.kind === 'window')).toHaveLength(2);
    p = answer(p, 'room.window', null);
    expect(p.room.openings.filter((o) => o.kind === 'window')).toHaveLength(0);
  });
});
