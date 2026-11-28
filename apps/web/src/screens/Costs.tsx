import { useMemo, useState } from 'react';
import {
  activeVariant, budgetSensitivity, checkBudget, costLinesForVariant, formatEuro, lineTotal, operatingCosts, optimizeToBudget, optionalServiceLines, savingMoves, applyMove, summarize, newId,
  type CostLine, type Project, type Variant,
} from '@kitchenpilot/core';
import { StepBar } from '../components/Steps';
import { Tabs } from '../components/ui';
import { toast, update, useStore } from '../lib/store';
import { go } from '../router';

type Tab = 'aufstellung' | 'budget' | 'sparen' | 'betrieb' | 'renovierung';
const setVariant = (label: string, v: Variant) => update(label, (p) => ({ ...p, variants: p.variants.map((x) => (x.id === v.id ? v : x)) }));

export function CostsScreen() {
  const p = useStore((s) => s.current)!;
  const v = activeVariant(p);
  const [tab, setTab] = useState<Tab>('aufstellung');
  const [removal, setRemoval] = useState(p.room.existing.length > 0);
  if (!v) return <><div className="topbar"><h1>Kosten & Budget</h1></div><StepBar current="costs" /><div className="card empty">Noch keine Variante. <button className="btn" onClick={() => go('/planung')}>Zur Planung</button></div></>;
  const opts = { estimateServices: p.settings.estimateServices };
  const lines = [...costLinesForVariant(p, v, opts), ...optionalServiceLines(opts, removal)];
  const s = summarize(lines);
  const b = checkBudget(p.budget, lines);
  return <>
    <div className="topbar"><h1>Kosten & Budget</h1>
      <select value={v.id} onChange={(e) => update('Variante wählen', (q) => ({ ...q, activeVariantId: e.target.value }), { history: false })} style={{ maxWidth: 340 }}>{p.variants.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
    <StepBar current="costs" />
    <div className="grid">
      <div className="card kpi"><span className="l">Bestätigte Kosten</span><span className="v" style={{ color: 'var(--ok)' }}>{formatEuro(s.confirmedCents)}</span><small>aus Angeboten/Händlerdaten</small></div>
      <div className="card kpi"><span className="l">Geschätzte Kosten</span><span className="v" style={{ color: 'var(--warn)' }}>{formatEuro(s.estimatedCents)}</span><small>Spanne {formatEuro(s.minCents)} – {formatEuro(s.maxCents)}</small></div>
      <div className="card kpi"><span className="l">Offene Kosten</span><span className="v" style={{ color: s.openCount ? 'var(--bad)' : undefined }}>{s.openCount} Position(en)</span><small>werden nie mit 0 € angesetzt</small></div>
      <div className={`card kpi`}><span className="l">Budget</span><span className="v">{formatEuro(p.budget.maxTotalCents)}</span>
        <span className={`chip ${b.state === 'within' ? 'ok' : b.state === 'over' ? 'bad' : 'warn'}`}>{b.state === 'within' ? 'im Budget' : b.state === 'over' ? 'überschritten' : b.state === 'no-budget' ? 'kein Budget' : 'nicht prüfbar'}</span><small>{b.message}</small></div>
    </div>
    <div className="card" style={{ marginTop: 16 }}>
      <Tabs value={tab} onChange={setTab} items={[['aufstellung', 'Einzelkosten'], ['budget', 'Budget-Optimierer'], ['sparen', 'Smart Savings'], ['betrieb', 'Betriebskosten'], ['renovierung', 'Renovierung & Zeitplan']]} />
      {tab === 'aufstellung' && <>
        <div className="row"><label className="check"><input type="checkbox" checked={p.settings.estimateServices} onChange={(e) => update('Schätzung Dienstleistungen', (q) => ({ ...q, settings: { ...q.settings, estimateServices: e.target.checked } }))} />Richtwerte für Lieferung, Montage & Anschluss verwenden (statt „offen“)</label>
          <label className="check"><input type="checkbox" checked={removal} onChange={(e) => setRemoval(e.target.checked)} />Demontage & Entsorgung Altküche</label></div>
        <LinesTable lines={lines} />
        <p className="help">Alle Preise brutto inkl. 19 % MwSt. (enthalten: {formatEuro(s.vatCents)}). Richtwerte sind grobe Marktannahmen (siehe Handbuch) und keine Händlerpreise.</p>
      </>}
      {tab === 'budget' && <BudgetTab p={p} v={v} opts={opts} />}
      {tab === 'sparen' && <Savings p={p} v={v} opts={opts} />}
      {tab === 'betrieb' && <Operating p={p} v={v} />}
      {tab === 'renovierung' && <Renovation p={p} />}
    </div>
  </>;
}

function LinesTable({ lines }: { lines: CostLine[] }) {
  const groups: [CostLine['status'], string][] = [['confirmed', 'Bestätigt'], ['estimated', 'Geschätzt'], ['open', 'Offen']];
  return <div className="table-wrap"><table><thead><tr><th>Position</th><th className="num">Menge</th><th className="num">Einzelpreis</th><th className="num">Gesamt</th><th>Quelle</th></tr></thead><tbody>
    {groups.map(([st, label]) => { const ls = lines.filter((l) => l.status === st); return ls.length ? [
      <tr key={st}><td colSpan={5}><b>{label}</b> ({ls.length})</td></tr>,
      ...ls.map((l) => <tr key={l.id}><td>{l.url ? <a href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a> : l.label}{l.sku ? <small> · {l.sku}</small> : null}</td><td className="num">{l.quantity}</td><td className="num">{formatEuro(l.unitCents)}{l.rangeCents && <small><br />{formatEuro(l.rangeCents[0])}–{formatEuro(l.rangeCents[1])}</small>}</td><td className="num">{lineTotal(l) === null ? 'offen' : formatEuro(lineTotal(l))}</td><td className="help">{l.source}</td></tr>),
    ] : null; })}
  </tbody></table></div>;
}

function BudgetTab({ p, v, opts }: { p: Project; v: Variant; opts: { estimateServices: boolean } }) {
  const base = p.budget.maxTotalCents ?? 1_000_000;
  const [slider, setSlider] = useState(base);
  const delta = slider - base;
  const moves = useMemo(() => budgetSensitivity(p, v, opts, delta), [p, v, opts, delta]);
  const r = useMemo(() => optimizeToBudget({ ...p, budget: { ...p.budget, maxTotalCents: slider } }, v, opts), [p, v, opts, slider]);
  return <div>
    <div className="field"><label>Budget ausprobieren: {formatEuro(slider)} ({delta >= 0 ? '+' : ''}{formatEuro(delta)})</label>
      <input type="range" min={Math.round(base * 0.5)} max={Math.round(base * 1.5)} step={10000} value={slider} onChange={(e) => setSlider(Number(e.target.value))} /></div>
    <div className="row"><button className="btn small" onClick={() => update('Budget übernehmen', (q) => ({ ...q, budget: { ...q.budget, maxTotalCents: slider } }))}>Als Budget übernehmen</button></div>
    <h3 style={{ marginTop: 12 }}>{delta >= 0 ? 'Was ein höheres Budget ermöglicht' : 'Nötige Einsparungen'}</h3>
    {moves.length ? <ul>{moves.slice(0, 8).map((m) => <li key={m.id}>{m.description}: <b>{m.savingCents > 0 ? '−' : '+'}{formatEuro(Math.abs(m.savingCents))}</b> <small className="muted">{m.functionNote}</small></li>)}</ul> : <p className="muted">Keine Alternativen in den Projektdaten. Importieren Sie Produkte, um Optionen zu sehen.</p>}
    <h3 style={{ marginTop: 12 }}>Automatisch optimieren</h3>
    <p>{r.message}</p>
    {r.applied.length > 0 && <><ul>{r.applied.map((m) => <li key={m.id}>{m.description} (−{formatEuro(m.savingCents)})</li>)}</ul>
      <button className="btn primary" onClick={() => { setVariant('Budgetoptimierung', r.variant); toast('Optimierung übernommen. Rückgängig mit Strg+Z.', 'ok'); }}>Änderungen übernehmen</button></>}
    <p className="help">Gesperrte Komponenten und verbindliche Markenwünsche werden nie verändert. „Im Budget“ nur, wenn alle Kosten bekannt sind; Schätzungen zählen mit ihrem Höchstwert, plus {p.budget.reservePercent} % Reserve.</p>
  </div>;
}

function Savings({ p, v, opts }: { p: Project; v: Variant; opts: { estimateServices: boolean } }) {
  const moves = savingMoves(p, v, opts).filter((m) => m.savingCents > 0);
  if (!moves.length) return <p className="muted">Keine Einsparmöglichkeiten mit belegten Daten gefunden.</p>;
  return <div className="table-wrap"><table><thead><tr><th>Möglichkeit</th><th className="num">Ursprünglich</th><th className="num">Alternative</th><th className="num">Ersparnis</th><th>Qualität</th><th>Funktion / Technik</th><th /></tr></thead><tbody>
    {moves.map((m) => <tr key={m.id}><td>{m.description}</td><td className="num">{formatEuro(m.originalCents)}</td><td className="num">{formatEuro(m.alternativeCents)}</td><td className="num"><b>{formatEuro(m.savingCents)}</b></td>
      <td>{m.qualityDelta < 0 ? <span className="chip warn">niedriger</span> : m.qualityDelta > 0 ? <span className="chip ok">höher</span> : <span className="chip">gleich/unbekannt</span>}</td>
      <td className="help">{m.functionNote} {m.technicalNote}</td><td><button className="btn small" onClick={() => setVariant(m.description, applyMove(v, m))}>Übernehmen</button></td></tr>)}
  </tbody></table></div>;
}

function Operating({ p, v }: { p: Project; v: Variant }) {
  const list = operatingCosts(p, v);
  return <div>
    <div className="inline-fields">
      <div className="field"><label>Strompreis (ct/kWh)</label><input type="number" value={p.settings.electricityCentPerKwh} onChange={(e) => update('Strompreis', (q) => ({ ...q, settings: { ...q.settings, electricityCentPerKwh: Number(e.target.value) } }))} /></div>
      <div className="field"><label>Wasserpreis (ct/m³)</label><input type="number" value={p.settings.waterCentPerM3} onChange={(e) => update('Wasserpreis', (q) => ({ ...q, settings: { ...q.settings, waterCentPerM3: Number(e.target.value) } }))} /></div>
    </div>
    {!list.length && <p className="muted">Wählen Sie im Gerätekonfigurator konkrete Geräte mit Verbrauchsangaben.</p>}
    <table><thead><tr><th>Gerät</th><th className="num">pro Jahr</th><th className="num">5 J.</th><th className="num">10 J.</th><th className="num">15 J.</th></tr></thead><tbody>
      {list.map((o) => <tr key={o.label}><td>{o.label}<div className="help">{o.basis}</div></td><td className="num">{formatEuro(o.annualCents)}</td><td className="num">{formatEuro(o.years[5])}</td><td className="num">{formatEuro(o.years[10])}</td><td className="num">{formatEuro(o.years[15])}</td></tr>)}
    </tbody></table>
    <p className="help">Geschätzte Betriebskosten sind von den Anschaffungskosten getrennt und enthalten keine Preissteigerungen.</p>
  </div>;
}

const WORKS = ['Malerarbeiten', 'Bodenarbeiten', 'Fliesenspiegel / Nischenrückwand', 'Wasseranschlüsse versetzen (Sanitärbetrieb)', 'Elektroinstallation / Herdanschluss (Elektrobetrieb)', 'Beleuchtung', 'Demontage Altküche', 'Entsorgung'];

function Renovation({ p }: { p: Project }) {
  return <div>
    <p>Welche Arbeiten vor dem Einbau anfallen könnten – übernehmen Sie sie in Ihre Aufgabenliste:</p>
    <div className="row">{WORKS.map((w) => { const has = p.tasks.some((t) => t.title === w); return <button key={w} className={`btn small ${has ? 'primary' : ''}`} onClick={() => update('Aufgabe', (q) => ({ ...q, tasks: has ? q.tasks.filter((t) => t.title !== w) : [...q.tasks, { id: newId('t'), title: w, done: false, source: 'user', createdAt: new Date().toISOString() }] }))}>{has ? '✓ ' : ''}{w}</button>; })}</div>
    <h3 style={{ marginTop: 14 }}>Aufgaben & Zeitplan</h3>
    {!p.tasks.length && <p className="muted">Noch keine Aufgaben.</p>}
    <ul style={{ listStyle: 'none', padding: 0 }}>{p.tasks.map((t) => <li key={t.id} className="row"><input type="checkbox" checked={t.done} onChange={(e) => update('Aufgabe erledigt', (q) => ({ ...q, tasks: q.tasks.map((x) => (x.id === t.id ? { ...x, done: e.target.checked } : x)) }))} /><span style={{ textDecoration: t.done ? 'line-through' : undefined }}>{t.title}</span><small className="muted">{t.source === 'advisor' ? 'KI-Berater' : ''}</small></li>)}</ul>
    <p className="help">Eine Zeitplanübersicht mit Dauerannahmen enthält der Excel-Export (Blatt „Projektzeitplan“).</p>
  </div>;
}
