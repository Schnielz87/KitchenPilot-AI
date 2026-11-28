/** Demoprojekt – ausdrücklich als DEMO gekennzeichnet (Projekt und alle Produkte). Keine echten Händlerpreise. */
import { createProject, manualMeasure, planStandardVariants, rectangularRoom, type Product, type Project } from '@kitchenpilot/core';

export function createDemoProject(): Project {
  const M = (v: number) => manualMeasure(v, { source: 'DEMO' });
  const room = rectangularRoom(M(3600), M(3000), M(2500));
  room.name = 'Demo-Küche';
  room.openings.push(
    { id: 'win1', kind: 'window', wallId: 'w3', offsetMm: M(1200), widthMm: M(1200), heightMm: M(1300), sillMm: M(1000) },
    { id: 'door1', kind: 'door', wallId: 'w4', offsetMm: M(1800), widthMm: M(900), heightMm: M(2000), sillMm: M(0), swingInward: true },
  );
  room.connections.push(
    { id: 'c1', kind: 'water', wallId: 'w1', offsetMm: M(1500), heightMm: M(500), visibility: 'user' },
    { id: 'c2', kind: 'drain', wallId: 'w1', offsetMm: M(1600), heightMm: M(450), visibility: 'user' },
    { id: 'c3', kind: 'stove', wallId: 'w1', offsetMm: M(2800), heightMm: M(600), visibility: 'user' },
  );
  const p = createProject('Demoprojekt (DEMODATEN)', room);
  p.demo = true;
  p.wishes = { ...p.wishes, appliances: ['sink', 'dishwasher', 'cooktop', 'oven', 'fridge', 'hood'], styles: ['modern'], colors: ['Anthrazit matt'], materials: ['Lack'], householdSize: 3, bodyHeightCm: 178, brandWishes: [{ category: 'oven', brand: 'DemoMarke A', strength: 'must' }] };
  p.budget = { maxTotalCents: 1_000_000, includesServices: true, reservePercent: 10 };
  const at = new Date().toISOString();
  const demo = (id: string, category: Product['category'], manufacturer: string, name: string, eur: number, tier: 1 | 2 | 3, extra: Partial<Product> = {}): Product => ({
    id, providerId: 'demo', category, manufacturer, name, qualityTier: tier, isDemo: true, dataSource: 'DEMODATEN – keine echte Händlerquelle',
    price: { grossCents: eur * 100, currency: 'EUR', source: 'DEMODATEN', fetchedAt: at, status: 'estimated' }, priceHistory: [{ at, grossCents: eur * 100 }], ...extra,
  });
  p.products = [
    demo('demo-oven-a', 'oven', 'DemoMarke A', 'Einbaubackofen (Demo)', 1290, 3, { annualKwh: 90, energyClass: 'A+', installation: { nicheWidthMm: [560, 568], builtIn: true } }),
    demo('demo-oven-b', 'oven', 'DemoMarke B', 'Einbaubackofen (Demo)', 449, 1, { annualKwh: 110, energyClass: 'A', installation: { nicheWidthMm: [560, 568], builtIn: true } }),
    demo('demo-dw-a', 'dishwasher', 'DemoMarke B', 'Geschirrspüler 60 cm (Demo)', 529, 2, { annualKwh: 230, annualWaterL: 2660, energyClass: 'C' }),
    demo('demo-fridge-a', 'fridge', 'DemoMarke C', 'Einbaukühlschrank 178 cm (Demo)', 899, 2, { annualKwh: 120, installation: { ventilationRequired: true } }),
  ];
  const v = planStandardVariants(p);
  p.variants = v.variants.map((x) => ({ ...x, applianceProducts: { oven: 'demo-oven-a', dishwasher: 'demo-dw-a', fridge: 'demo-fridge-a' } }));
  p.activeVariantId = p.variants[0]?.id;
  p.steps = { current: 'variants', visited: ['room', 'measures', 'wishes', 'variants'] };
  return p;
}
