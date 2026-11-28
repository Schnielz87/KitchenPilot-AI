/** Dashboard-Kennzahlen und intelligenter Projektberater (§23.12, §33) – alles aus echten Projektdaten berechnet. */
import { checkBudget, costLinesForVariant, summarize } from './costs';
import { checkVariant, orderRelevantMeasures } from './fitcheck';
import { buildRoomGeometry } from './geometry';
import { isKnown, isOrderReady } from './measure';
import type { Project } from './model';
import { classifyOffer } from './offers';
import { activeVariant } from './project';
import { KNOWN_PROVIDERS, selectProviders } from './providers';

export interface DashboardStats {
  measurePercent: number;
  measuresMissing: number;
  measuresUnconfirmed: number;
  variants: number;
  providersEvaluated: number;
  providersSelected: number;
  budgetCents: number | null;
  bestCompleteOfferCents: number | null;
  openChecks: number | null;
  orderReady: boolean;
  nextSteps: string[];
}

export function dashboard(p: Project): DashboardStats {
  const all = orderRelevantMeasures(p.room);
  const known = all.filter((x) => isKnown(x.m)).length;
  const confirmed = all.filter((x) => isOrderReady(x.m)).length;
  const geo = buildRoomGeometry(p.room);
  const v = activeVariant(p);
  const rep = v ? checkVariant(p, v) : null;
  const selected = selectProviders(KNOWN_PROVIDERS, { excluded: p.settings.excludedProviders, preferred: p.settings.preferredProviders, postalCode: p.wishes.postalCode });
  const evaluated = new Set(p.offers.filter((o) => classifyOffer(o) !== 'request-required').map((o) => o.providerId));
  const complete = p.offers.map((o) => summarize(o.lines)).filter((s) => s.complete && s.knownCents > 0).map((s) => s.knownCents);
  const steps: string[] = [];
  if (!p.room.walls.length) steps.push('Raum anlegen: Wände erfassen (Foto, Grundriss oder Maße).');
  if (geo.unknownWalls.length) steps.push(`${geo.unknownWalls.length} Wandlänge(n) messen.`);
  if (!isKnown(p.room.heightMm)) steps.push('Raumhöhe messen.');
  if (!p.room.connections.some((c) => c.kind === 'water')) steps.push('Wasseranschluss erfassen (Foto oder Position eintragen).');
  if (!p.room.connections.some((c) => c.kind === 'stove')) steps.push('Herdanschluss (Starkstromdose) erfassen.');
  if (all.length && confirmed < all.length) steps.push(`${all.length - confirmed} bestellrelevante(s) Maß(e) bestätigen.`);
  if (p.budget.maxTotalCents === null) steps.push('Budget festlegen.');
  if (!p.wishes.styles.length && !p.wishes.appliances.length) steps.push('Wünsche angeben (Stil, Geräte, Marken).');
  if (!p.variants.length && p.room.walls.length) steps.push('Küchenvarianten erzeugen lassen.');
  if (rep && rep.counts.critical) steps.push(`${rep.counts.critical} kritische(n) Prüfbefund(e) beheben.`);
  if (v && !p.offers.length) steps.push('Angebote einholen: Anbieter auswählen und Angebotsanfrage vorbereiten.');
  if (v) {
    const b = checkBudget(p.budget, costLinesForVariant(p, v, { estimateServices: p.settings.estimateServices }));
    if (b.state === 'over') steps.push('Budget überschritten – Budget-Optimierer nutzen.');
  }
  return {
    measurePercent: all.length ? Math.round((known / all.length) * 100) : 0,
    measuresMissing: all.length - known,
    measuresUnconfirmed: all.length - confirmed,
    variants: p.variants.length,
    providersEvaluated: evaluated.size,
    providersSelected: selected.length,
    budgetCents: p.budget.maxTotalCents,
    bestCompleteOfferCents: complete.length ? Math.min(...complete) : null,
    openChecks: rep ? rep.counts.critical + rep.counts.warning + rep.counts.missing : null,
    orderReady: !!rep?.orderReady,
    nextSteps: steps.slice(0, 6),
  };
}
