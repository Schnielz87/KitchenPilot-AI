/**
 * PDF-Projektdokumentation (§31). Unbestätigte Maße und geschätzte Kosten sind sichtbar gekennzeichnet.
 */
import { PDFDocument, PDFFont, PDFPage, rgb, StandardFonts } from 'pdf-lib';
import { layerOf } from '../catalog';
import { checkBudget, costLinesForVariant, formatEuro, lineTotal, summarize } from '../costs';
import { checkVariant, orderRelevantMeasures } from '../fitcheck';
import { buildRoomGeometry, moduleFootprint, obbCorners, wallPoint, type Vec } from '../geometry';
import { formatMm, MEASURE_COLORS, mm } from '../measure';
import type { Project } from '../model';
import { activeVariant } from '../project';

const A4: [number, number] = [595.28, 841.89];
const M = 48;
const BRAND = rgb(0.118, 0.227, 0.373);
const GREY = rgb(0.4, 0.4, 0.45);

/** Standardschriften kennen nur WinAnsi – nicht darstellbare Zeichen ersetzen. */
export function pdfSafe(s: string): string {
  return s.replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/≈/g, 'ca.').replace(/→/g, '->').replace(/Δ/g, 'Delta').replace(/[−‑]/g, '-').replace(/[  ]/g, ' ')
    .replace(/[^\x20-\x7E -ÿ€–—„“”‚‘’…•]/g, '?');
}

class Writer {
  page!: PDFPage;
  y = 0;
  pageNo = 0;
  constructor(public doc: PDFDocument, public font: PDFFont, public bold: PDFFont, public title: string) { this.newPage(); }
  newPage() {
    this.page = this.doc.addPage(A4);
    this.pageNo++;
    this.y = A4[1] - M;
    this.page.drawText(pdfSafe(this.title), { x: M, y: 24, size: 8, font: this.font, color: GREY });
    this.page.drawText(`Seite ${this.pageNo}`, { x: A4[0] - M - 40, y: 24, size: 8, font: this.font, color: GREY });
  }
  ensure(h: number) { if (this.y - h < M) this.newPage(); }
  text(s: string, o: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; indent?: number } = {}) {
    const size = o.size ?? 10;
    const f = o.bold ? this.bold : this.font;
    const maxW = A4[0] - 2 * M - (o.indent ?? 0);
    for (const para of pdfSafe(s).split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const t = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(t, size) > maxW && line) { this.flush(line, size, f, o); line = word; } else line = t;
      }
      this.flush(line, size, f, o);
    }
  }
  private flush(line: string, size: number, f: PDFFont, o: { color?: ReturnType<typeof rgb>; indent?: number }) {
    this.ensure(size + 4);
    this.page.drawText(line, { x: M + (o.indent ?? 0), y: this.y - size, size, font: f, color: o.color ?? rgb(0.1, 0.1, 0.12) });
    this.y -= size + 4;
  }
  h(s: string) { this.ensure(40); this.y -= 8; this.text(s, { size: 14, bold: true, color: BRAND }); this.y -= 2; }
  row(cols: string[], widths: number[], o: { bold?: boolean; fill?: ReturnType<typeof rgb> } = {}) {
    const size = 8.5;
    this.ensure(size + 6);
    if (o.fill) this.page.drawRectangle({ x: M, y: this.y - size - 3, width: A4[0] - 2 * M, height: size + 5, color: o.fill });
    let x = M + 2;
    cols.forEach((c, i) => {
      let t = pdfSafe(c);
      const f = o.bold ? this.bold : this.font;
      while (t.length > 1 && f.widthOfTextAtSize(t, size) > widths[i] - 4) t = t.slice(0, -2) + '…';
      this.page.drawText(t, { x, y: this.y - size, size, font: f });
      x += widths[i];
    });
    this.y -= size + 6;
  }
}

export async function exportPdf(p: Project, at = new Date()): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`KitchenPilot AI – ${p.name}`);
  doc.setCreator('KitchenPilot AI');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const w = new Writer(doc, font, bold, `KitchenPilot AI – ${p.name} – ${at.toLocaleDateString('de-DE')}`);
  const v = activeVariant(p);
  const opts = { estimateServices: p.settings.estimateServices };
  const lines = v ? costLinesForVariant(p, v, opts) : [];
  const sum = summarize(lines);

  // Deckblatt
  w.page.drawRectangle({ x: 0, y: A4[1] - 220, width: A4[0], height: 220, color: BRAND });
  w.page.drawText('KitchenPilot AI', { x: M, y: A4[1] - 90, size: 30, font: bold, color: rgb(1, 1, 1) });
  w.page.drawText(pdfSafe('Projektdokumentation Küchenplanung'), { x: M, y: A4[1] - 125, size: 14, font, color: rgb(1, 1, 1) });
  w.page.drawText(pdfSafe(p.name), { x: M, y: A4[1] - 170, size: 20, font: bold, color: rgb(1, 1, 1) });
  w.y = A4[1] - 260;
  w.text(`Stand: ${at.toLocaleString('de-DE')}`);
  w.text(`Variante: ${v?.name ?? '–'}`);
  w.text(`Budget: ${formatEuro(p.budget.maxTotalCents)}${p.budget.includesServices ? ' inkl. Lieferung & Montage' : ''}`);
  if (p.demo) w.text('ACHTUNG: Dieses Projekt enthält DEMODATEN.', { bold: true, color: rgb(0.75, 0, 0) });
  w.y -= 10;
  w.text('Hinweis: Diese Dokumentation dient der Planung und Angebotseinholung. Maße mit Status „geschätzt“, „sensorgestützt“ oder „unbekannt“ sind vor einer Bestellung durch Nachmessen zu bestätigen. Geschätzte Kosten sind Richtwerte, keine Händlerpreise. KI-Visualisierungen sind keine Montagebestätigung.', { size: 9, color: GREY });

  // Raum
  w.newPage();
  w.h('1. Raum und Maße');
  const geo = buildRoomGeometry(p.room);
  w.text(`Raumhöhe: ${formatMm(p.room.heightMm.valueMm)} (${MEASURE_COLORS[p.room.heightMm.status].label})`);
  w.text(geo.closed ? `Grundfläche ca. ${(geo.areaMm2 / 1e6).toFixed(2)} m²` : `Raum schließt nicht (Abweichung ${formatMm(geo.closureErrorMm)}) oder Maße fehlen.`);
  w.y -= 4;
  const widths = [190, 70, 170, 69];
  w.row(['Maß', 'Wert', 'Status', 'bestätigt'], widths, { bold: true, fill: rgb(0.9, 0.92, 0.95) });
  for (const { label, m } of orderRelevantMeasures(p.room)) {
    w.row([label, formatMm(m.valueMm), MEASURE_COLORS[m.status].label, m.confirmed ? 'ja' : 'NEIN'], widths, { fill: m.confirmed ? undefined : rgb(1, 0.95, 0.8) });
  }

  // Grundriss
  if (geo.frames.length && geo.unknownWalls.length < geo.frames.length) {
    w.h('2. Bemaßter Grundriss');
    const boxW = A4[0] - 2 * M;
    const boxH = 330;
    w.ensure(boxH + 20);
    const b = geo.bounds;
    const span = Math.max(b.maxX - b.minX, b.maxY - b.minY, 1);
    const scale = Math.min(boxW / (b.maxX - b.minX || 1), boxH / (b.maxY - b.minY || 1), 1) * 0.85;
    const ox = M + (boxW - (b.maxX - b.minX) * scale) / 2;
    const oy = w.y - boxH + (boxH - (b.maxY - b.minY) * scale) / 2;
    const T = (q: Vec) => ({ x: ox + (q.x - b.minX) * scale, y: oy + (q.y - b.minY) * scale });
    void span;
    for (const f of geo.frames) {
      const a = T(f.start); const e = T(f.end);
      w.page.drawLine({ start: a, end: e, thickness: 3, color: rgb(0.15, 0.15, 0.2) });
      const mid = T(wallPoint(f, f.length / 2, -250));
      w.page.drawText(pdfSafe(`${f.wall.name}: ${formatMm(f.wall.lengthMm.valueMm)}${f.wall.lengthMm.confirmed ? '' : ' (!)'}`), { x: mid.x - 40, y: mid.y, size: 7, font, color: f.wall.lengthMm.confirmed ? rgb(0.1, 0.4, 0.2) : rgb(0.7, 0.45, 0) });
    }
    for (const o of p.room.openings) {
      const f = geo.frames.find((x) => x.wall.id === o.wallId);
      if (!f) continue;
      const a = T(wallPoint(f, mm(o.offsetMm, 0)));
      const e = T(wallPoint(f, mm(o.offsetMm, 0) + mm(o.widthMm, 0)));
      w.page.drawLine({ start: a, end: e, thickness: 5, color: o.kind === 'window' ? rgb(0.4, 0.7, 0.95) : rgb(0.85, 0.6, 0.3) });
    }
    if (v) for (const m of v.modules) {
      const fp = moduleFootprint(geo, m);
      if (!fp) continue;
      const cs = obbCorners(fp).map(T);
      const layer = layerOf(m);
      const color = layer === 'wall' ? rgb(0.55, 0.65, 0.8) : layer === 'tall' ? rgb(0.35, 0.4, 0.55) : rgb(0.8, 0.83, 0.88);
      w.page.drawSvgPath(`M ${cs[0].x} ${-cs[0].y} L ${cs[1].x} ${-cs[1].y} L ${cs[2].x} ${-cs[2].y} L ${cs[3].x} ${-cs[3].y} Z`, { x: 0, y: 0, color, opacity: layer === 'wall' ? 0.4 : 0.9, borderColor: rgb(0.2, 0.2, 0.3), borderWidth: 0.5 });
    }
    w.y -= boxH + 10;
    w.text('Legende: Linien = Wände (!) = Maß nicht bestätigt; blau = Fenster; orange = Türen; Flächen = Unter-/Hoch-/Hängeschränke (Hängeschränke transparent).', { size: 8, color: GREY });
  }

  // Variante / Stückliste
  if (v) {
    w.newPage();
    w.h(`3. Küchenvariante: ${v.name}`);
    w.text(`Form: ${v.layout} · Stil: ${v.style.style} · Front: ${v.style.frontColor} ${v.style.frontMaterial} · Arbeitsplatte: ${v.worktop.material}, Höhe ${v.worktop.heightMm} mm`);
    if (v.notes) w.text(v.notes, { size: 9, color: GREY });
    w.y -= 4;
    const sw = [24, 190, 60, 60, 80, 85];
    w.row(['#', 'Element', 'Breite', 'Tiefe', 'Wand', 'Position'], sw, { bold: true, fill: rgb(0.9, 0.92, 0.95) });
    v.modules.forEach((m, i) => w.row([String(i + 1), m.label, `${m.widthMm}`, `${m.depthMm}`, m.placement.kind === 'wall' ? p.room.walls.find((x) => x.id === (m.placement as { wallId: string }).wallId)?.name ?? '' : 'frei', m.placement.kind === 'wall' ? `${m.placement.offsetMm} mm` : '–'], sw));

    // Kosten
    w.h('4. Kosten');
    const cw = [200, 40, 75, 75, 109];
    w.row(['Position', 'Menge', 'Einzelpreis', 'Gesamt', 'Status'], cw, { bold: true, fill: rgb(0.9, 0.92, 0.95) });
    const st = { confirmed: 'bestätigt', estimated: 'GESCHÄTZT', open: 'OFFEN' };
    for (const l of lines) w.row([l.label, String(l.quantity), formatEuro(l.unitCents), formatEuro(lineTotal(l)), st[l.status]], cw, { fill: l.status === 'open' ? rgb(0.98, 0.88, 0.88) : l.status === 'estimated' ? rgb(1, 0.96, 0.85) : undefined });
    w.y -= 6;
    w.text(`Bestätigt: ${formatEuro(sum.confirmedCents)} · Geschätzt: ${formatEuro(sum.estimatedCents)} (Spanne ${formatEuro(sum.minCents)}–${formatEuro(sum.maxCents)}) · Offen: ${sum.openCount} Position(en)`, { bold: true });
    w.text(`Budget: ${checkBudget(p.budget, lines).message}`);

    // Prüfbericht
    const rep = checkVariant(p, v);
    w.h('5. Technischer Prüfbericht');
    w.text(rep.orderReady ? 'Bestellbereit: Alle Prüfungen bestanden und Maße bestätigt.' : 'NICHT bestellbereit – siehe offene Punkte.', { bold: true, color: rep.orderReady ? rgb(0.1, 0.5, 0.2) : rgb(0.75, 0.1, 0.1) });
    w.text(`Bestanden: ${rep.passed.join(', ') || '–'}`, { size: 9 });
    const sev = { critical: 'KRITISCH', warning: 'Warnung', missing: 'Fehlende Information', info: 'Hinweis', ok: 'ok' };
    for (const f of rep.findings) w.text(`• ${sev[f.severity]}: ${f.message}${f.suggestion ? ` → ${f.suggestion}` : ''}${f.professional ? ' (Fachbetrieb)' : ''}`, { size: 9, indent: 6 });
  }

  // Offene Punkte
  w.h('6. Offene Punkte');
  const open = p.tasks.filter((t) => !t.done);
  if (!open.length) w.text('Keine offenen Aufgaben erfasst.');
  for (const t of open) w.text(`☐ ${t.title}`.replace('☐', '[ ]'), { size: 9 });
  return doc.save();
}
