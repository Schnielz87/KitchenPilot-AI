/**
 * Measure Confidence System (Masterprompt §6.4).
 *
 * Jedes Maß trägt seine Herkunft. Farben:
 *  - confirmed  (grün): manuell bestätigt
 *  - sensor     (blau): sensorgestützt ermittelt (AR/LiDAR/Tiefensensor/Laser)
 *  - estimated  (gelb): geschätzt (Foto, KI, Referenzobjekt) – Prüfung empfohlen
 *  - unknown    (rot):  unbekannt oder widersprüchlich
 *
 * Grundregel: Ein Maß wird nie "von selbst" bestätigt. Nur `confirmMeasure` setzt den Status
 * auf confirmed, und nur bestätigte Maße gelten als bestellrelevant freigegeben.
 */

export type MeasureStatus = 'confirmed' | 'sensor' | 'estimated' | 'unknown';

export type MeasureMethod =
  | 'manual'          // Maßband, Zollstock, Eingabe
  | 'laser'           // Laserentfernungsmesser (manuell abgelesen oder Bluetooth)
  | 'ar'              // ARCore/ARKit-Messung
  | 'lidar'
  | 'depth'           // Tiefensensor/Depth API
  | 'photo-reference' // Foto mit Referenzobjekt (A4, Marker ...)
  | 'ai-estimate'     // KI-Bildanalyse
  | 'floorplan'       // aus importiertem Grundriss
  | 'derived'         // rechnerisch abgeleitet
  | 'none';

export interface Measurement {
  /** Wert in Millimetern; null = unbekannt. */
  valueMm: number | null;
  status: MeasureStatus;
  method: MeasureMethod;
  /** ± Unsicherheit in mm, soweit bekannt. */
  uncertaintyMm?: number;
  /** ISO-Zeitstempel der Messung. */
  measuredAt?: string;
  /** Freitext: Gerät, Person, Dokument ... */
  source?: string;
  /** Verweis auf Originalaufnahme (Medien-ID). */
  mediaId?: string;
  /** Ausdrücklich durch den Nutzer bestätigt. */
  confirmed: boolean;
  confirmedAt?: string;
}

export const MEASURE_COLORS: Record<MeasureStatus, { label: string; color: string }> = {
  confirmed: { label: 'Manuell bestätigt', color: '#1f9d55' },
  sensor: { label: 'Sensorgestützt ermittelt', color: '#2b6cb0' },
  estimated: { label: 'Geschätzt – Überprüfung empfohlen', color: '#d69e2e' },
  unknown: { label: 'Unbekannt oder widersprüchlich', color: '#c53030' },
};

const SENSOR_METHODS: MeasureMethod[] = ['ar', 'lidar', 'depth', 'laser'];
const ESTIMATE_METHODS: MeasureMethod[] = ['photo-reference', 'ai-estimate', 'floorplan', 'derived'];

export function unknownMeasure(): Measurement {
  return { valueMm: null, status: 'unknown', method: 'none', confirmed: false };
}

/** Manuell gemessenes und eingegebenes Maß: Wer selbst misst und den Wert eingibt, bestätigt ihn damit. */
export function manualMeasure(valueMm: number, opts: { source?: string; uncertaintyMm?: number; at?: string } = {}): Measurement {
  const at = opts.at ?? new Date().toISOString();
  return {
    valueMm: roundMm(valueMm),
    status: 'confirmed',
    method: 'manual',
    uncertaintyMm: opts.uncertaintyMm ?? 2,
    measuredAt: at,
    source: opts.source ?? 'Manuelle Eingabe',
    confirmed: true,
    confirmedAt: at,
  };
}

/** Automatisch ermitteltes Maß. Status hängt von der Methode ab – niemals "confirmed". */
export function detectedMeasure(
  valueMm: number,
  method: MeasureMethod,
  opts: { uncertaintyMm?: number; source?: string; mediaId?: string; at?: string } = {},
): Measurement {
  if (method === 'manual') throw new Error('Manuelle Maße bitte mit manualMeasure anlegen.');
  const status: MeasureStatus = SENSOR_METHODS.includes(method)
    ? 'sensor'
    : ESTIMATE_METHODS.includes(method)
      ? 'estimated'
      : 'unknown';
  // Ohne bekannte Unsicherheit gilt ein Sensorwert nur als Schätzung.
  const effective: MeasureStatus = status === 'sensor' && opts.uncertaintyMm === undefined ? 'estimated' : status;
  return {
    valueMm: roundMm(valueMm),
    status: effective,
    method,
    uncertaintyMm: opts.uncertaintyMm,
    measuredAt: opts.at ?? new Date().toISOString(),
    source: opts.source,
    mediaId: opts.mediaId,
    confirmed: false,
  };
}

export function confirmMeasure(m: Measurement, valueMm?: number, at = new Date().toISOString()): Measurement {
  const v = valueMm ?? m.valueMm;
  if (v === null || !Number.isFinite(v) || v <= 0) throw new Error('Ein unbekanntes Maß kann nicht bestätigt werden.');
  return { ...m, valueMm: roundMm(v), status: 'confirmed', confirmed: true, confirmedAt: at, uncertaintyMm: m.uncertaintyMm ?? 2 };
}

/** Markiert ein Maß als widersprüchlich (z. B. Raum schließt nicht). */
export function contradictMeasure(m: Measurement, reason: string): Measurement {
  return { ...m, status: 'unknown', confirmed: false, source: [m.source, `Widerspruch: ${reason}`].filter(Boolean).join(' – ') };
}

export function isKnown(m: Measurement | undefined): m is Measurement & { valueMm: number } {
  return !!m && m.valueMm !== null && Number.isFinite(m.valueMm) && m.status !== 'unknown';
}

/** Bestellrelevant freigegeben = ausdrücklich bestätigt. Sensorwerte reichen dafür nicht. */
export function isOrderReady(m: Measurement | undefined): boolean {
  return !!m && m.confirmed && m.status === 'confirmed' && m.valueMm !== null;
}

/** Wert für Berechnungen (Planung arbeitet auch mit Schätzungen, markiert sie aber). */
export function mm(m: Measurement | undefined, fallback?: number): number {
  if (isKnown(m)) return m.valueMm;
  if (fallback !== undefined) return fallback;
  throw new Error('Maß unbekannt');
}

export function roundMm(v: number): number {
  return Math.round(v);
}

export function formatMm(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–';
  return `${Math.round(v).toLocaleString('de-DE')} mm`;
}

/**
 * Referenzobjekt-Messung (§6.3). Ein Referenzobjekt skaliert nur Strecken, die in derselben Ebene
 * und ungefähr in derselben Entfernung zur Kamera liegen. Liegt die Zielstrecke weiter als
 * `maxPlaneDeviationRatio` außerhalb der Referenzebene, wird nicht gemessen.
 */
export interface ReferenceMeasurementInput {
  referenceRealMm: number;      // z. B. 297 (A4 lange Seite)
  referencePixels: number;      // Länge der Referenz im Bild
  targetPixels: number;         // Länge der Zielstrecke im Bild
  samePlane: boolean;           // Nutzer bestätigt: gleiche Wand/Ebene
  perspectiveCorrected: boolean;// Bild entzerrt (4 Ecken der Referenz markiert)
  targetToReferenceRatio?: number; // Zielstrecke / Referenzlänge (zur Plausibilität)
}

export function measureWithReference(input: ReferenceMeasurementInput, at?: string): Measurement {
  if (!input.samePlane) {
    return { ...unknownMeasure(), source: 'Referenzobjekt liegt nicht in der Ebene der Zielstrecke – keine Messung möglich' };
  }
  if (input.referencePixels <= 0 || input.targetPixels <= 0 || input.referenceRealMm <= 0) {
    return { ...unknownMeasure(), source: 'Ungültige Referenzmessung' };
  }
  const value = (input.targetPixels / input.referencePixels) * input.referenceRealMm;
  const ratio = value / input.referenceRealMm;
  // Fehler wächst mit dem Hebel: 2 px Ungenauigkeit an der Referenz + Perspektive.
  const pixelErr = 2 / input.referencePixels;
  const perspectiveErr = input.perspectiveCorrected ? 0.01 : 0.05;
  const uncertaintyMm = Math.max(5, Math.round(value * (pixelErr + perspectiveErr) * Math.max(1, ratio / 5)));
  return {
    ...detectedMeasure(value, 'photo-reference', { uncertaintyMm, source: `Referenzobjekt ${input.referenceRealMm} mm`, at }),
    // Ab Hebel > 10 ist das Ergebnis nicht mehr belastbar.
    status: ratio > 10 ? 'unknown' : 'estimated',
  };
}

/** Typische Referenzobjekte (Normmaße, keine Produktangaben). */
export const REFERENCE_OBJECTS = [
  { id: 'a4-long', label: 'DIN-A4-Blatt, lange Seite', mm: 297 },
  { id: 'a4-short', label: 'DIN-A4-Blatt, kurze Seite', mm: 210 },
  { id: 'card', label: 'Scheckkarte (ISO 7810 ID-1), lange Seite', mm: 85.6 },
  { id: 'marker', label: 'KitchenPilot-Messmarker (gedruckt, 200 mm)', mm: 200 },
] as const;
