/**
 * Zentrales Datenmodell. Alle Längen in Millimetern, alle Beträge in Euro-Cent (brutto, inkl. MwSt.).
 * Dieselbe Struktur speist 2D-Grundriss, 3D-Ansicht, Prüfmaschine, Kosten und Exporte.
 */
import type { Measurement } from './measure';

export const SCHEMA_VERSION = 1;

export type Id = string;

// ---------------------------------------------------------------- Raum

export interface Wall {
  id: Id;
  name: string;
  lengthMm: Measurement;
  /** Drehung (Grad, gegen den Uhrzeigersinn) am Ende dieser Wand zur nächsten. Rechteckiger Raum: 90. */
  turnDeg: number;
}

export type OpeningKind = 'window' | 'door' | 'passage';

export interface Opening {
  id: Id;
  kind: OpeningKind;
  wallId: Id;
  /** Abstand vom Wandanfang bis zur Öffnungskante. */
  offsetMm: Measurement;
  widthMm: Measurement;
  heightMm: Measurement;
  /** Brüstungshöhe (Fenster) bzw. 0 bei Türen. */
  sillMm: Measurement;
  /** Tür: schlägt in den Raum auf? und Bandseite (vom Raum aus gesehen). */
  swingInward?: boolean;
  hinge?: 'left' | 'right';
  /** Fensterflügel öffnen nach innen (Dreh/Kipp) – relevant für Armaturen. */
  windowOpensInward?: boolean;
}

export type ObstacleKind = 'radiator' | 'column' | 'projection' | 'niche' | 'pipe' | 'sloped-ceiling' | 'other';

export interface Obstacle {
  id: Id;
  kind: ObstacleKind;
  label?: string;
  wallId?: Id;
  offsetMm: Measurement;
  widthMm: Measurement;
  depthMm: Measurement;
  heightMm: Measurement;
  elevationMm: Measurement;
  /** Darf im Zuge der Renovierung entfernt/versetzt werden. */
  removable?: boolean;
}

export type ConnectionKind = 'water' | 'drain' | 'socket' | 'stove' | 'vent' | 'gas' | 'light';

/**
 * Anschlüsse. `visibility`: visible = auf Foto/vor Ort gesehen, user = vom Nutzer angegeben,
 * assumed = vermutet (z. B. KI) – nie als sicher darstellen.
 */
export interface Connection {
  id: Id;
  kind: ConnectionKind;
  wallId: Id;
  offsetMm: Measurement;
  heightMm: Measurement;
  visibility: 'visible' | 'user' | 'assumed';
  note?: string;
}

export interface Room {
  name: string;
  walls: Wall[];
  heightMm: Measurement;
  openings: Opening[];
  obstacles: Obstacle[];
  connections: Connection[];
  /** Bestehende Möbel/Geräte (Ist-Zustand) – wiederverwendbare Geräte über `reuse`. */
  existing: ExistingItem[];
}

export interface ExistingItem {
  id: Id;
  label: string;
  category: ApplianceCategory | 'furniture';
  reuse: boolean;
  widthMm?: number;
  heightMm?: number;
  depthMm?: number;
}

// ---------------------------------------------------------------- Planung

export type ModuleType =
  | 'base' | 'base-drawer' | 'base-corner' | 'base-sink' | 'base-cooktop' | 'base-oven' | 'dishwasher'
  | 'wall' | 'wall-corner' | 'hood'
  | 'tall' | 'tall-fridge' | 'tall-oven' | 'tall-pantry'
  | 'filler' | 'island' | 'shelf';

export type FrontKind = 'door' | 'drawer' | 'flap' | 'none' | 'appliance';

export interface Front {
  kind: FrontKind;
  /** Bandseite bei Türen. */
  hinge?: 'left' | 'right';
  /** Anzahl Türen/Schubladen. */
  count?: number;
}

export type Placement =
  | { kind: 'wall'; wallId: Id; offsetMm: number }
  | { kind: 'free'; xMm: number; yMm: number; rotationDeg: number };

export interface Module {
  id: Id;
  type: ModuleType;
  label: string;
  placement: Placement;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  elevationMm: number;
  front: Front;
  /** Im Modul eingebaute Geräte (z. B. Herdumbau: ["cooktop","oven"]). */
  appliances?: ApplianceCategory[];
  /** Gewähltes Produkt (Möbel oder Gerät). */
  productId?: Id;
  /** Lüftungsquerschnitt/Belüftung vorgesehen (Einbaugeräte). */
  ventilation?: boolean;
  /** Vom Nutzer gesperrt (nicht automatisch ändern). */
  locked?: boolean;
}

export type LayoutType = 'single' | 'galley' | 'L' | 'U' | 'G' | 'island' | 'peninsula' | 'custom';

export type VariantStrategy = 'value' | 'storage' | 'design' | 'custom';

export interface Worktop {
  material: string;
  thicknessMm: number;
  heightMm: number;
  depthMm: number;
  overhangMm: number;
  productId?: Id;
}

export interface Variant {
  id: Id;
  name: string;
  strategy: VariantStrategy;
  layout: LayoutType;
  modules: Module[];
  worktop: Worktop;
  style: StyleSelection;
  /** Gewählte Geräte je Kategorie (Gerätekonfigurator). */
  applianceProducts?: Partial<Record<ApplianceCategory, Id>>;
  /** Qualitätsstufe für Richtwert-Schätzungen: 1 Einstieg, 2 Mittelklasse, 3 Premium. */
  tier?: 1 | 2 | 3;
  createdBy: 'rules' | 'ai' | 'user';
  createdAt: string;
  notes?: string;
  /** Bewertung durch Nutzer/Familie ("Das gefällt mir"). */
  ratings?: Rating[];
}

export interface StyleSelection {
  style: StyleId;
  frontColor: string;
  frontMaterial: string;
  handle: 'handleless' | 'bar' | 'knob' | 'recessed';
  worktopColor: string;
  wallColor: string;
  floor: string;
}

export type StyleId =
  | 'modern' | 'minimal' | 'scandi' | 'country' | 'industrial' | 'mediterranean'
  | 'classic' | 'luxury' | 'natural-wood' | 'handleless';

export interface Rating {
  by: string;
  value: 1 | -1;
  comment?: string;
  at: string;
}

// ---------------------------------------------------------------- Wünsche & Budget

export type ApplianceCategory =
  | 'oven' | 'cooktop' | 'fridge' | 'freezer' | 'dishwasher' | 'hood' | 'microwave' | 'sink' | 'tap' | 'coffee' | 'steamer';

export interface BrandWish {
  category: ApplianceCategory;
  brand: string;
  /** must = verbindlich (Ausschlusskriterium), prefer = Präferenz. */
  strength: 'must' | 'prefer';
}

export interface Wishes {
  /** Antworten aus dem Planungsassistenten (Gestaltung/Ausstattung). Alle optional. */
  highOven?: boolean;
  brandMode?: 'any' | 'all' | 'each';
  cooktopType?: 'induction' | 'ceramic' | 'gas';
  hoodType?: 'wall' | 'downdraft' | 'none';
  drawerPreference?: 'many' | 'mixed' | 'doors';
  wallCabinets?: 'cabinets' | 'shelves' | 'none';
  doorMechanism?: 'softclose' | 'push' | 'flaps';
  frontFinish?: 'matt' | 'gloss' | 'wood';
  handleStyle?: 'handleless' | 'bar' | 'knob' | 'recessed';
  worktopStyle?: string;
  householdSize?: number;
  bodyHeightCm?: number;
  cookingHabits?: string;
  styles: StyleId[];
  colors: string[];
  materials: string[];
  storageNeed?: 'low' | 'normal' | 'high';
  worktopNeed?: 'low' | 'normal' | 'high';
  appliances: ApplianceCategory[];
  brandWishes: BrandWish[];
  seating?: number;
  accessibility?: boolean;
  familyFriendly?: boolean;
  easyCare?: boolean;
  reuseExisting?: boolean;
  sustainability?: boolean;
  energyEfficiency?: boolean;
  deliveryAndAssembly?: boolean;
  postalCode?: string;
  layoutPreference?: LayoutType;
  freeText?: string;
}

export interface Budget {
  /** Verbindliches Maximum in Cent (brutto). */
  maxTotalCents: number | null;
  /** Gilt das Maximum inkl. Lieferung & Montage? */
  includesServices: boolean;
  /** Reserve in Prozent für Unvorhergesehenes. */
  reservePercent: number;
}

export interface Lock {
  /** z. B. "appliance:oven" oder "module:<id>" oder "brand:oven:Miele". */
  target: string;
  reason?: string;
}

// ---------------------------------------------------------------- Produkte & Preise

export type ProductCategory = ApplianceCategory | 'cabinet' | 'front' | 'worktop' | 'handle' | 'plinth' | 'filler' | 'light' | 'accessory' | 'hardware';

export interface PriceInfo {
  grossCents: number;
  currency: 'EUR';
  /** Woher stammt der Preis? URL, Angebot, Datei. */
  source: string;
  fetchedAt: string;
  /** verified = aus Händlerquelle/Angebot belegt; estimated = Richtwert. */
  status: 'verified' | 'estimated';
}

export interface Product {
  id: Id;
  providerId: Id;
  manufacturer?: string;
  name: string;
  category: ProductCategory;
  sku?: string;
  gtin?: string;
  /** Küchensystem (z. B. "METOD"), für Kompatibilitätsprüfung. */
  system?: string;
  widthMm?: number;
  heightMm?: number;
  depthMm?: number;
  material?: string;
  color?: string;
  energyClass?: string;
  annualKwh?: number;
  annualWaterL?: number;
  noiseDb?: number;
  features?: string[];
  installation?: {
    nicheWidthMm?: [number, number];
    nicheHeightMm?: [number, number];
    nicheDepthMinMm?: number;
    ventilationRequired?: boolean;
    builtIn?: boolean;
  };
  qualityTier?: 1 | 2 | 3;
  price?: PriceInfo;
  availability?: 'in-stock' | 'orderable' | 'unavailable' | 'unknown';
  deliveryDays?: number;
  imageUrl?: string;
  url?: string;
  warranty?: string;
  dataSource: string;
  lastCheckedAt?: string;
  /** Demodaten ausdrücklich gekennzeichnet. */
  isDemo?: boolean;
  priceHistory?: { at: string; grossCents: number }[];
  targetPriceCents?: number;
  watched?: boolean;
}

// ---------------------------------------------------------------- Projekt

export interface ProjectMedia {
  id: Id;
  kind: 'photo' | 'video' | 'floorplan' | 'sketch' | 'offer-document' | 'style-reference';
  name: string;
  mime: string;
  /** Lokaler Speicher-Schlüssel (IndexedDB) bzw. Server-Objekt-ID. */
  ref: string;
  sizeBytes: number;
  createdAt: string;
  wallId?: Id;
  note?: string;
}

export interface ChatMessage {
  id: Id;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  at: string;
  toolCalls?: { name: string; arguments: unknown; result?: string }[];
}

export interface Task {
  id: Id;
  title: string;
  done: boolean;
  source: 'advisor' | 'user' | 'fitcheck';
  createdAt: string;
}

export interface Comment {
  id: Id;
  by: string;
  text: string;
  at: string;
  target?: string;
}

export interface StepState {
  /** Letzter aktiver Schritt des geführten Ablaufs (Wiedereinstieg). */
  current: WizardStep;
  visited: WizardStep[];
}

export type WizardStep = 'room' | 'measures' | 'wishes' | 'variants' | 'check' | 'offers' | 'costs' | 'export';

export interface Project {
  schemaVersion: number;
  id: Id;
  name: string;
  createdAt: string;
  updatedAt: string;
  /** Monoton steigende Revision (Synchronisierung). */
  revision: number;
  room: Room;
  wishes: Wishes;
  budget: Budget;
  locks: Lock[];
  variants: Variant[];
  activeVariantId?: Id;
  products: Product[];
  offers: Offer[];
  media: ProjectMedia[];
  chat: ChatMessage[];
  tasks: Task[];
  comments: Comment[];
  steps: StepState;
  settings: ProjectSettings;
  /** Projekt enthält ausdrücklich gekennzeichnete Demodaten. */
  demo?: boolean;
  /** Fortschritt des Planungsassistenten (beantwortete/übersprungene Fragen). */
  interview?: {
    done: string[];
    /** Wie der Raum erfasst wird: per Fotos (KI schätzt) oder selbst eintragen. */
    method?: 'photos' | 'manual';
    /** Fragen, deren Antwort aus Fotos geschätzt wurde (gelb, bitte prüfen). */
    fromPhotos?: string[];
    /** Hinweise der Fotoauswertung (z. B. „Wand D nicht sichtbar“). */
    photoNotes?: string[];
  };
}

export interface ProjectSettings {
  /** Schätzwerte für Dienstleistungen (Montage …) verwenden statt "offen". */
  estimateServices: boolean;
  electricityCentPerKwh: number;
  waterCentPerM3: number;
  scoringWeights: ScoringWeights;
  excludedProviders: Id[];
  preferredProviders: Id[];
}

export interface ScoringWeights {
  price: number;
  function: number;
  quality: number;
  wishes: number;
  service: number;
}

export const DEFAULT_WEIGHTS: ScoringWeights = { price: 30, function: 25, quality: 20, wishes: 15, service: 10 };

// ---------------------------------------------------------------- Kosten & Angebote

export type CostCategory =
  | 'base' | 'wall' | 'tall' | 'front' | 'drawer' | 'hinge' | 'worktop' | 'handle' | 'plinth' | 'panel' | 'filler'
  | 'sink' | 'tap' | 'oven' | 'cooktop' | 'fridge' | 'freezer' | 'dishwasher' | 'hood' | 'microwave' | 'light'
  | 'hardware' | 'accessory' | 'delivery' | 'assembly' | 'survey' | 'connection' | 'removal' | 'disposal' | 'other';

export type CostStatus = 'confirmed' | 'estimated' | 'open';

export interface CostLine {
  id: Id;
  category: CostCategory;
  label: string;
  quantity: number;
  /** null = unbekannt (niemals 0 annehmen). */
  unitCents: number | null;
  /** Bandbreite für Schätzungen. */
  rangeCents?: [number, number];
  status: CostStatus;
  providerId?: Id;
  productId?: Id;
  sku?: string;
  url?: string;
  source: string;
  moduleId?: Id;
  /** MwSt.-Satz in Prozent (Preise sind brutto). */
  vatPercent: number;
}

export type OfferClass =
  | 'verified'            // Verifiziertes Angebot (Händlerangebot/Dokument)
  | 'composed-verified'   // Zusammenstellung aus verifizierten Einzelpreisen
  | 'partially-verified'
  | 'estimate'            // Unverbindliche Kostenschätzung
  | 'incomplete'
  | 'request-required';

export interface Offer {
  id: Id;
  providerId: Id;
  variantId: Id;
  title: string;
  lines: CostLine[];
  /** Angebot stammt aus einem Dokument (Angebotsprüfer). */
  documentMediaId?: Id;
  verifiedDocument?: boolean;
  deliveryDays?: number;
  createdAt: string;
  notes?: string;
}
