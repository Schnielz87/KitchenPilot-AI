/**
 * Generische Möbel- und Gerätenormen (keine Produktangaben!).
 * Typische Rastermaße deutscher/europäischer Küchensysteme. Konkrete Produkte – mit Quelle und Preis –
 * kommen ausschließlich aus Händlerdaten, Importen oder Nutzereingaben (siehe providers.ts).
 */
import type { ApplianceCategory, Front, Module, ModuleType } from './model';

export const STANDARD_BASE_WIDTHS = [150, 200, 300, 400, 450, 500, 600, 800, 900, 1000, 1200];
export const STANDARD_WALL_WIDTHS = [300, 400, 450, 500, 600, 800, 900, 1000];

export const NORM = {
  baseDepth: 560,        // Korpustiefe Unterschrank
  baseFrontDepth: 600,   // inkl. Front ≈ Arbeitsplattentiefe ohne Überstand
  worktopDepth: 600,
  worktopThickness: 38,
  plinthHeight: 100,
  wallDepth: 350,
  wallHeight: 720,
  tallHeight: 2150,
  tallDepth: 600,
  worktopToWallGap: 550, // Abstand Arbeitsplatte – Hängeschrank
  cornerBaseWidth: 1100, // Eckunterschrank (Blindecke)
  cornerFiller: 50,
  minWorkAisle: 1200,    // empfohlene Bewegungsfläche vor Küchenzeilen
  criticalAisle: 900,    // darunter ist sicheres Arbeiten nicht möglich
  islandAisle: 1000,
  dishwasherDoorReach: 600,
  ovenDoorReach: 550,
  drawerReach: 520,
  minFillerForHandles: 30,
  sinkMaxDistanceToWaterMm: 1200,
  cooktopMaxDistanceToStoveMm: 1500,
  minWorkspaceSinkCooktop: 600,
  minSideCooktopToTall: 300,
  hoodMinHeightAboveCooktop: 650,
} as const;

/** Empfohlene Arbeitshöhe (Oberkante Arbeitsplatte) nach Körpergröße – Faustregel, kein Normwert. */
export function recommendedWorktopHeight(bodyHeightCm?: number): number {
  if (!bodyHeightCm || bodyHeightCm < 120 || bodyHeightCm > 220) return 910;
  const h = bodyHeightCm * 10 * 0.5 + 50;
  return Math.round(Math.min(1000, Math.max(850, h)) / 10) * 10;
}

export interface ModuleDefaults {
  depthMm: number;
  heightMm: number;
  elevation: 'floor' | 'plinth' | 'wall';
  front: Front;
  appliance?: ApplianceCategory;
  layer: 'base' | 'wall' | 'tall' | 'free';
}

export const MODULE_DEFAULTS: Record<ModuleType, ModuleDefaults> = {
  base: { depthMm: 600, heightMm: 0, elevation: 'floor', front: { kind: 'door', hinge: 'left', count: 1 }, layer: 'base' },
  'base-drawer': { depthMm: 600, heightMm: 0, elevation: 'floor', front: { kind: 'drawer', count: 3 }, layer: 'base' },
  'base-corner': { depthMm: 600, heightMm: 0, elevation: 'floor', front: { kind: 'door', hinge: 'right', count: 1 }, layer: 'base' },
  'base-sink': { depthMm: 600, heightMm: 0, elevation: 'floor', front: { kind: 'door', hinge: 'left', count: 2 }, appliance: 'sink', layer: 'base' },
  'base-cooktop': { depthMm: 600, heightMm: 0, elevation: 'floor', front: { kind: 'drawer', count: 2 }, appliance: 'cooktop', layer: 'base' },
  'base-oven': { depthMm: 600, heightMm: 0, elevation: 'floor', front: { kind: 'appliance' }, appliance: 'oven', layer: 'base' },
  dishwasher: { depthMm: 600, heightMm: 0, elevation: 'floor', front: { kind: 'flap' }, appliance: 'dishwasher', layer: 'base' },
  wall: { depthMm: 350, heightMm: 720, elevation: 'wall', front: { kind: 'door', hinge: 'left', count: 1 }, layer: 'wall' },
  'wall-corner': { depthMm: 350, heightMm: 720, elevation: 'wall', front: { kind: 'door', hinge: 'right', count: 1 }, layer: 'wall' },
  hood: { depthMm: 350, heightMm: 400, elevation: 'wall', front: { kind: 'none' }, appliance: 'hood', layer: 'wall' },
  tall: { depthMm: 600, heightMm: 2150, elevation: 'floor', front: { kind: 'door', hinge: 'left', count: 2 }, layer: 'tall' },
  'tall-fridge': { depthMm: 600, heightMm: 2150, elevation: 'floor', front: { kind: 'door', hinge: 'right', count: 2 }, appliance: 'fridge', layer: 'tall' },
  'tall-oven': { depthMm: 600, heightMm: 2150, elevation: 'floor', front: { kind: 'appliance' }, appliance: 'oven', layer: 'tall' },
  'tall-pantry': { depthMm: 600, heightMm: 2150, elevation: 'floor', front: { kind: 'drawer', count: 5 }, layer: 'tall' },
  filler: { depthMm: 600, heightMm: 0, elevation: 'floor', front: { kind: 'none' }, layer: 'base' },
  island: { depthMm: 900, heightMm: 0, elevation: 'floor', front: { kind: 'drawer', count: 3 }, layer: 'free' },
  shelf: { depthMm: 250, heightMm: 30, elevation: 'wall', front: { kind: 'none' }, layer: 'wall' },
};

export const MODULE_LABELS: Record<ModuleType, string> = {
  base: 'Unterschrank',
  'base-drawer': 'Auszugsunterschrank',
  'base-corner': 'Eckunterschrank',
  'base-sink': 'Spülenunterschrank',
  'base-cooktop': 'Kochfeld-Unterschrank',
  'base-oven': 'Backofen-Unterschrank',
  dishwasher: 'Geschirrspüler (vollintegriert)',
  wall: 'Hängeschrank',
  'wall-corner': 'Eck-Hängeschrank',
  hood: 'Dunstabzugshaube',
  tall: 'Hochschrank',
  'tall-fridge': 'Hochschrank Kühlschrank',
  'tall-oven': 'Hochschrank Backofen',
  'tall-pantry': 'Vorratshochschrank',
  filler: 'Passleiste',
  island: 'Kochinsel-Element',
  shelf: 'Wandregal',
};

export function layerOf(m: Pick<Module, 'type'>): ModuleDefaults['layer'] {
  return MODULE_DEFAULTS[m.type].layer;
}

/** Innenvolumen (Liter) aus Korpusmaßen – grobe Näherung (Wandstärke 19 mm, Sockel). */
export function storageLitres(m: Module): number {
  if (['dishwasher', 'base-oven', 'tall-fridge', 'tall-oven', 'hood', 'filler', 'shelf'].includes(m.type)) {
    if (m.type === 'tall-oven') return ((m.widthMm - 38) * (m.depthMm - 60) * Math.max(0, m.heightMm - 1200)) / 1e6;
    if (m.type === 'tall-fridge') return ((m.widthMm - 38) * (m.depthMm - 60) * Math.max(0, m.heightMm - 1780)) / 1e6;
    return 0;
  }
  const w = Math.max(0, m.widthMm - 38);
  const d = Math.max(0, m.depthMm - 60);
  const h = Math.max(0, m.heightMm - (m.elevationMm < 50 ? 100 + 38 : 38));
  const usable = m.type === 'base-corner' ? 0.6 : m.type === 'base-sink' ? 0.45 : m.type === 'base-cooktop' ? 0.75 : 1;
  return (w * d * h * usable) / 1e6;
}
