/** Langfristige Betriebskosten (§23.9): nur aus vorhandenen Verbrauchsdaten, Annahmen offen ausgewiesen. */
import type { Project, Variant } from './model';

export interface OperatingCost {
  label: string;
  annualKwh: number | null;
  annualWaterL: number | null;
  annualCents: number | null;
  years: Record<5 | 10 | 15, number | null>;
  basis: string;
}

export function operatingCosts(p: Project, v: Variant): OperatingCost[] {
  const out: OperatingCost[] = [];
  const products = new Map(p.products.map((x) => [x.id, x]));
  for (const [cat, id] of Object.entries(v.applianceProducts ?? {})) {
    const pr = id ? products.get(id) : undefined;
    if (!pr) continue;
    const kwh = pr.annualKwh ?? null;
    const water = pr.annualWaterL ?? null;
    const annual = kwh === null && water === null ? null
      : Math.round((kwh ?? 0) * p.settings.electricityCentPerKwh + ((water ?? 0) / 1000) * p.settings.waterCentPerM3);
    out.push({
      label: `${cat}: ${[pr.manufacturer, pr.name].filter(Boolean).join(' ')}`, annualKwh: kwh, annualWaterL: water, annualCents: annual,
      years: { 5: annual === null ? null : annual * 5, 10: annual === null ? null : annual * 10, 15: annual === null ? null : annual * 15 },
      basis: annual === null ? 'Keine Verbrauchsangaben in den Produktdaten.' : `Herstellerangabe Jahresverbrauch; ${p.settings.electricityCentPerKwh} ct/kWh, ${(p.settings.waterCentPerM3 / 100).toFixed(2)} €/m³; ohne Preissteigerung.`,
    });
  }
  return out;
}
