import { useEffect, useState } from 'react';
import { exportArchive, type Project } from '@kitchenpilot/core';
const exportsLib = () => import('@kitchenpilot/core/export');
import { get, set } from 'idb-keyval';
import { StepBar } from '../components/Steps';
import { getMedia, importProject, toast, update, useStore } from '../lib/store';
import { api } from '../lib/api';
import { APP_VERSION, saveBytes } from '../lib/platform';
import { blobToBase64 } from '../lib/image';

const fileBase = (p: Project) => `KitchenPilot-${p.name.replace(/[^\wäöüÄÖÜß-]+/g, '_').slice(0, 40)}-${new Date().toISOString().slice(0, 10)}`;

export function ExportScreen() {
  const p = useStore((s) => s.current)!;
  const auth = useStore((s) => s.auth);
  const sync = useStore((s) => s.sync[p.id]);
  const [busy, setBusy] = useState<string | null>(null);
  const [withMedia, setWithMedia] = useState(true);
  const run = async (what: string, fn: () => Promise<string>) => { setBusy(what); try { toast(await fn(), 'ok'); } catch (e) { toast(`${what} fehlgeschlagen: ${(e as Error).message}`, 'error'); } setBusy(null); };
  return <>
    <div className="topbar"><h1>Export & Sicherung</h1></div>
    <StepBar current="export" />
    <div className="grid">
      <div className="card"><h2>Excel-Auswertung</h2><p>17 Tabellenblätter mit Formeln, Filtern, Budgetampel, Produktlinks und Kennzeichnung geschätzter Kosten.</p>
        <button className="btn primary" disabled={!!busy} onClick={() => run('Excel-Export', async () => saveBytes(`${fileBase(p)}.xlsx`, await (await exportsLib()).exportXlsx(p), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'))}>{busy === 'Excel-Export' ? 'Erstelle …' : 'XLSX herunterladen'}</button></div>
      <div className="card"><h2>PDF-Dokumentation</h2><p>Deckblatt, Maße, bemaßter Grundriss, Stückliste, Kosten, Prüfbericht und offene Punkte – zur Weitergabe an Küchenstudios.</p>
        <button className="btn primary" disabled={!!busy} onClick={() => run('PDF-Export', async () => saveBytes(`${fileBase(p)}.pdf`, await (await exportsLib()).exportPdf(p), 'application/pdf'))}>{busy === 'PDF-Export' ? 'Erstelle …' : 'PDF herunterladen'}</button></div>
      <div className="card"><h2>Projektarchiv</h2><p>Vollständige Sicherung aller Planungsdaten – unabhängig von Servern wiederherstellbar.</p>
        <label className="check"><input type="checkbox" checked={withMedia} onChange={(e) => setWithMedia(e.target.checked)} />Fotos und Dokumente einschließen</label>
        <button className="btn" disabled={!!busy} onClick={() => run('Archiv', async () => {
          const media: Record<string, { mime: string; base64: string }> = {};
          if (withMedia) for (const m of p.media) { const b = await getMedia(p.id, m.id); if (b) media[m.id] = { mime: m.mime, base64: await blobToBase64(b) }; }
          const text = JSON.stringify(exportArchive(p, `KitchenPilot AI ${APP_VERSION}`, withMedia ? media : undefined));
          return saveBytes(`${fileBase(p)}.kitchenpilot.json`, new TextEncoder().encode(text), 'application/json');
        })}>Archiv speichern</button>
        <p className="help">Wiederherstellen: Projekte → „Projektarchiv importieren“.</p></div>
    </div>
    <ExcelImport p={p} />
    <LocalBackups p={p} />
    {auth.token && sync?.baseRevision ? <ServerVersions p={p} /> : <div className="card"><h2>Versionsverlauf auf dem Server</h2><p className="muted">Nach Anmeldung und Synchronisierung speichert der Server jeden Stand als Version, die Sie wiederherstellen können.</p></div>}
  </>;
}

/** Kontrollierter Excel-Import: Budget und Gerätepreise – nur nach Bestätigung. */
function ExcelImport({ p }: { p: Project }) {
  const [changes, setChanges] = useState<{ label: string; apply: (q: Project) => Project }[] | null>(null);
  const read = async (f: File) => {
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await f.arrayBuffer());
    const out: { label: string; apply: (q: Project) => Project }[] = [];
    const b = wb.getWorksheet('Budgetübersicht')?.getCell('B2').value;
    const budget = typeof b === 'number' ? Math.round(b * 100) : null;
    if (budget !== null && budget !== p.budget.maxTotalCents && budget > 0) out.push({ label: `Budget: ${(p.budget.maxTotalCents ?? 0) / 100} € → ${budget / 100} €`, apply: (q) => ({ ...q, budget: { ...q.budget, maxTotalCents: budget } }) });
    wb.getWorksheet('Elektrogeräte')?.eachRow((row, n) => {
      if (n === 1) return;
      const name = String(row.getCell(3).value ?? ''); const price = row.getCell(8).value;
      const prod = p.products.find((x) => x.name === name);
      if (prod && typeof price === 'number' && Math.round(price * 100) !== prod.price?.grossCents) {
        const cents = Math.round(price * 100);
        out.push({ label: `${name}: ${prod.price ? prod.price.grossCents / 100 : '–'} € → ${price} € (als Schätzung)`, apply: (q) => ({ ...q, products: q.products.map((x) => (x.id === prod.id ? { ...x, price: { grossCents: cents, currency: 'EUR', source: `Excel-Import ${f.name}`, fetchedAt: new Date().toISOString(), status: 'estimated' }, priceHistory: [...(x.priceHistory ?? []), { at: new Date().toISOString(), grossCents: cents }] } : x)) }) });
      }
    });
    setChanges(out);
  };
  return <div className="card"><h2>Änderungen aus Excel übernehmen</h2>
    <p>Budget oder Gerätepreise in der exportierten Datei geändert? Laden Sie die Datei hoch – Sie sehen jede Änderung und bestätigen sie einzeln.</p>
    <label className="btn">Excel-Datei wählen<input type="file" accept=".xlsx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f).catch((er) => toast(`Datei ungültig: ${er.message}`, 'error')); e.target.value = ''; }} /></label>
    {changes && (changes.length ? <ul style={{ marginTop: 10 }}>{changes.map((c, i) => <li key={i} className="row">{c.label}<button className="btn small primary" onClick={() => { update('Excel-Import', c.apply); setChanges(changes.filter((_, j) => j !== i)); }}>Übernehmen</button></li>)}</ul> : <p className="muted">Keine übernehmbaren Änderungen gefunden.</p>)}
  </div>;
}

/** Automatische lokale Sicherungen (je Tag eine, die letzten 14). */
function LocalBackups({ p }: { p: Project }) {
  const [list, setList] = useState<{ at: string; project: Project }[]>([]);
  useEffect(() => { void (async () => {
    const key = `backups:${p.id}`;
    const l = ((await get(key)) as { at: string; project: Project }[] | undefined) ?? [];
    const today = new Date().toISOString().slice(0, 10);
    if (!l.some((x) => x.at.startsWith(today))) { l.unshift({ at: new Date().toISOString(), project: p }); await set(key, l.slice(0, 14)); }
    setList(l.slice(0, 14));
  })(); }, [p.id]);
  return <div className="card"><h2>Automatische Sicherungen auf diesem Gerät</h2>
    {list.map((b) => <div key={b.at} className="row" style={{ marginBottom: 4 }}>{new Date(b.at).toLocaleString('de-DE')}<button className="btn small" onClick={async () => { await importProject({ ...b.project, name: `${b.project.name} (Sicherung ${b.at.slice(0, 10)})` }, { asCopy: true }); toast('Sicherung als Kopie wiederhergestellt.', 'ok'); }}>Als Kopie wiederherstellen</button></div>)}
    <button className="btn small" onClick={async () => { const l = [{ at: new Date().toISOString(), project: p }, ...list].slice(0, 14); await set(`backups:${p.id}`, l); setList(l); toast('Sicherung erstellt.', 'ok'); }}>Jetzt sichern</button>
  </div>;
}

function ServerVersions({ p }: { p: Project }) {
  const [list, setList] = useState<{ revision: number; createdAt: string; device: string | null }[] | null>(null);
  return <div className="card"><h2>Versionsverlauf auf dem Server</h2>
    <button className="btn small" onClick={async () => { try { setList(await api('GET', `/api/projects/${p.id}/versions`)); } catch (e) { toast((e as Error).message, 'error'); } }}>Versionen laden</button>
    {list && <table style={{ marginTop: 8 }}><tbody>{list.map((v) => <tr key={v.revision}><td>Rev. {v.revision}</td><td>{new Date(v.createdAt).toLocaleString('de-DE')}</td><td>{v.device ?? ''}</td>
      <td className="num"><button className="btn small" onClick={async () => { const r = await api<{ project: Project }>('GET', `/api/projects/${p.id}/versions/${v.revision}`); await importProject({ ...r.project, name: `${r.project.name} (Version ${v.revision})` }, { asCopy: true }); toast('Version als Kopie geöffnet.', 'ok'); }}>Als Kopie öffnen</button></td></tr>)}</tbody></table>}
  </div>;
}
