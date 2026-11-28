import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  activeVariant, checkVariant, clone, costLinesForVariant, formatEuro, improvements, MODULE_DEFAULTS, MODULE_LABELS, newId, planStandardVariants, planVariant,
  simulate, storageAnalysis, STORAGE_GROUPS, summarize, applianceAlternatives, type ApplianceCategory, type LayoutType, type Module, type ModuleType, type Project, type Variant, type VariantStrategy,
} from '@kitchenpilot/core';
import { FloorPlan, PlanLegend } from '../components/FloorPlan';
import { Scene3D, type LightMode } from '../components/Scene3D';
import { StepBar } from '../components/Steps';
import { ObjectUrl, SeverityChip, Tabs } from '../components/ui';
import { getMedia, toast, update, useStore } from '../lib/store';
import { go } from '../router';
import { APPLIANCES } from './Wishes';

type View = 'both' | '2d' | '3d' | 'compare' | 'reality';
type Side = 'module' | 'geraete' | 'verbessern' | 'stauraum' | 'ablauf';

const setVariant = (label: string, id: string, fn: (v: Variant) => Variant) => update(label, (p) => ({ ...p, variants: p.variants.map((v) => (v.id === id ? fn(v) : v)) }));

export function PlanScreen() {
  const p = useStore((s) => s.current)!;
  const v = activeVariant(p);
  const [view, setView] = useState<View>(() => (window.innerWidth > 1600 ? 'both' : '2d'));
  const [side, setSide] = useState<Side>('module');
  const [selected, setSelected] = useState<string | null>(null);
  const [light, setLight] = useState<LightMode>('day');
  const report = useMemo(() => (v ? checkVariant(p, v) : null), [p, v]);
  const onSelect = useCallback((id: string | null) => setSelected(id), []);

  const generate = () => {
    const r = planStandardVariants(p);
    if (!r.variants.length) { toast(r.notes[0] ?? 'Keine Variante möglich.', 'error'); return; }
    const stamp = Date.now().toString(36);
    const vs = r.variants.map((x) => ({ ...x, id: `${x.id}_${stamp}`, modules: x.modules.map((m) => ({ ...m, id: `${m.id}_${stamp}` })) }));
    update('Varianten erzeugen', (q) => ({ ...q, variants: [...q.variants, ...vs], activeVariantId: vs[0].id }));
    toast(`${vs.length} Varianten erstellt.${r.notes.length ? ' Hinweise beachten.' : ''}`, 'ok');
  };

  return <>
    <div className="topbar"><h1>Küchenplanung</h1>
      <button className="btn primary" onClick={generate}>✦ 3 Varianten erzeugen</button>
      <AddVariant p={p} />
    </div>
    <StepBar current="variants" />
    {!p.room.walls.length && <div className="notice warn">Bitte zuerst den Raum erfassen. <button className="btn small" onClick={() => go('/raum')}>Zum Raum</button></div>}
    {p.variants.length > 0 && <div className="card">
      <div className="row">{p.variants.map((x) => {
        const r = checkVariant(p, x);
        return <button key={x.id} className={`btn ${x.id === v?.id ? 'primary' : ''}`} onClick={() => update('Variante wählen', (q) => ({ ...q, activeVariantId: x.id }), { history: false })}>
          {x.name} {r.counts.critical ? <span className="chip bad">{r.counts.critical} krit.</span> : r.orderReady ? <span className="chip ok">bestellbereit</span> : null}
        </button>;
      })}</div>
      {v && <VariantHeader p={p} v={v} />}
    </div>}
    {v && <>
      <div className="row" style={{ margin: '12px 0' }}>
        <Tabs value={view} onChange={setView} items={[['both', '2D + 3D'], ['2d', 'Grundriss'], ['3d', '3D'], ['compare', 'Varianten vergleichen'], ['reality', 'Vorher/Nachher']]} />
        <span className="spacer" />
        <select value={light} onChange={(e) => setLight(e.target.value as LightMode)} style={{ maxWidth: 160 }} aria-label="Beleuchtung"><option value="day">Tageslicht</option><option value="evening">Abendlicht</option></select>
      </div>
      <div className={`plan-grid ${view === 'both' ? 'three' : ''}`}>
        {(view === 'both' || view === '2d') && <div className="card"><FloorPlan room={p.room} variant={v} selected={selected} onSelect={onSelect} findings={report?.findings}
          onMove={(id, off) => setVariant('Modul verschieben', v.id, (x) => ({ ...x, modules: x.modules.map((m) => m.id === id && m.placement.kind === 'wall' ? { ...m, placement: { ...m.placement, offsetMm: off } } : m) }))} /><PlanLegend /></div>}
        {(view === 'both' || view === '3d') && <div className="card"><Scene3D room={p.room} variant={v} light={light} selected={selected} onSelect={onSelect} /><p className="help">Maßstabsgetreue Planungsansicht – keine fotorealistische Darstellung.</p></div>}
        {view === 'compare' && <Compare p={p} light={light} />}
        {view === 'reality' && <Reality p={p} v={v} light={light} />}
        <div className="card" style={{ minWidth: 0 }}>
          <Tabs value={side} onChange={setSide} items={[['module', 'Element'], ['geraete', 'Geräte'], ['verbessern', 'Verbessern'], ['stauraum', 'Stauraum'], ['ablauf', 'Abläufe']]} />
          {side === 'module' && <ModuleEditor p={p} v={v} selected={selected} setSelected={setSelected} />}
          {side === 'geraete' && <ApplianceConfig p={p} v={v} />}
          {side === 'verbessern' && <Improvements p={p} v={v} />}
          {side === 'stauraum' && <Storage p={p} v={v} />}
          {side === 'ablauf' && <Simulator p={p} v={v} />}
        </div>
      </div>
      {report && <div className="card" style={{ marginTop: 16 }}>
        <div className="row"><h2 style={{ margin: 0 }}>Prüfung</h2><SeverityChip s={report.counts.critical ? 'critical' : report.counts.warning ? 'warning' : 'ok'} />
          <span>{report.counts.critical} kritisch · {report.counts.warning} Warnungen · {report.counts.missing} fehlende Angaben</span><span className="spacer" /><button className="btn small" onClick={() => go('/pruefung')}>Prüfbericht öffnen</button></div>
        <ul>{report.findings.filter((f) => f.severity === 'critical' || f.severity === 'warning').slice(0, 6).map((f, i) => <li key={i}><SeverityChip s={f.severity} /> {f.message} {f.moduleIds?.[0] && <button className="btn small ghost" onClick={() => setSelected(f.moduleIds![0])}>zeigen</button>}</li>)}</ul>
      </div>}
    </>}
    {!p.variants.length && p.room.walls.length > 0 && <div className="card empty">Noch keine Varianten. Klicken Sie auf „3 Varianten erzeugen“ – KitchenPilot plant auf Basis Ihrer Raummaße und Wünsche.</div>}
  </>;
}

function AddVariant({ p }: { p: Project }) {
  const [s, setS] = useState<VariantStrategy>('value');
  const [l, setL] = useState<LayoutType | ''>('');
  return <div className="row">
    <select value={s} onChange={(e) => setS(e.target.value as VariantStrategy)} style={{ maxWidth: 190 }} aria-label="Strategie"><option value="value">Preis-Leistung</option><option value="storage">Stauraum</option><option value="design">Design</option></select>
    <select value={l} onChange={(e) => setL(e.target.value as LayoutType | '')} style={{ maxWidth: 160 }} aria-label="Küchenform"><option value="">Form automatisch</option><option value="single">einzeilig</option><option value="galley">zweizeilig</option><option value="L">L-Form</option><option value="U">U-Form</option><option value="island">mit Insel</option></select>
    <button className="btn" onClick={() => {
      const r = planVariant(p, { strategy: s, layout: l || undefined, id: `var_${s}_${Date.now().toString(36)}` });
      if (!r.variant) { toast(r.notes.join(' '), 'error'); return; }
      if (l && r.variant.layout !== l) toast(`Form „${l}“ passt nicht in den Raum – ${r.variant.layout} geplant.`, 'info');
      update('Variante hinzufügen', (q) => ({ ...q, variants: [...q.variants, r.variant!], activeVariantId: r.variant!.id }));
    }}>＋ Weitere Variante</button>
  </div>;
}

function VariantHeader({ p, v }: { p: Project; v: Variant }) {
  const s = summarize(costLinesForVariant(p, v, { estimateServices: p.settings.estimateServices }));
  const like = (val: 1 | -1) => setVariant(val > 0 ? 'Gefällt mir' : 'Gefällt mir nicht', v.id, (x) => ({ ...x, ratings: [...(x.ratings ?? []).filter((r) => r.by !== 'ich'), { by: 'ich', value: val, at: new Date().toISOString() }] }));
  const mine = v.ratings?.find((r) => r.by === 'ich')?.value;
  return <div className="row" style={{ marginTop: 10 }}>
    <input value={v.name} onChange={(e) => setVariant('Variante umbenennen', v.id, (x) => ({ ...x, name: e.target.value }))} style={{ maxWidth: 380 }} aria-label="Name der Variante" />
    <span className="chip">{v.layout}</span><span className="chip">{v.modules.length} Elemente</span>
    <span className="chip info">{formatEuro(s.minCents)} – {formatEuro(s.maxCents)}{s.openCount ? ` + ${s.openCount} offen` : ''}</span>
    <button className={`btn small ${mine === 1 ? 'primary' : ''}`} onClick={() => like(1)} aria-label="Gefällt mir">👍</button>
    <button className={`btn small ${mine === -1 ? 'primary' : ''}`} onClick={() => like(-1)} aria-label="Gefällt mir nicht">👎</button>
    <span className="spacer" />
    <button className="btn small" onClick={() => { const c = clone(v); c.id = newId('var'); c.name = `${v.name} (Kopie)`; c.createdBy = 'user'; c.modules = c.modules.map((m) => ({ ...m, id: newId('m') })); update('Variante kopieren', (q) => ({ ...q, variants: [...q.variants, c], activeVariantId: c.id })); }}>Kopieren</button>
    <button className="btn small danger" onClick={() => { if (confirm(`Variante „${v.name}“ löschen?`)) update('Variante löschen', (q) => ({ ...q, variants: q.variants.filter((x) => x.id !== v.id), activeVariantId: q.variants.find((x) => x.id !== v.id)?.id })); }}>Löschen</button>
    {v.notes && <details style={{ width: '100%' }}><summary className="help">Planungshinweise</summary><pre className="help" style={{ whiteSpace: 'pre-wrap' }}>{v.notes}</pre></details>}
  </div>;
}

const TYPES: ModuleType[] = ['base', 'base-drawer', 'base-sink', 'base-cooktop', 'base-oven', 'dishwasher', 'base-corner', 'wall', 'hood', 'tall', 'tall-fridge', 'tall-oven', 'tall-pantry', 'filler', 'shelf'];

function ModuleEditor({ p, v, selected, setSelected }: { p: Project; v: Variant; selected: string | null; setSelected: (id: string | null) => void }) {
  const m = v.modules.find((x) => x.id === selected);
  const setM = (label: string, patch: Partial<Module>) => setVariant(label, v.id, (x) => ({ ...x, modules: x.modules.map((y) => (y.id === m!.id ? { ...y, ...patch } : y)) }));
  const add = (type: ModuleType) => {
    const wallId = p.room.walls[0]?.id; if (!wallId) return;
    const d = MODULE_DEFAULTS[type];
    const base = v.worktop.heightMm - v.worktop.thicknessMm;
    const nm: Module = { id: newId('m'), type, label: MODULE_LABELS[type], placement: { kind: 'wall', wallId, offsetMm: 0 }, widthMm: 600, depthMm: d.depthMm,
      heightMm: d.layer === 'base' ? base : d.layer === 'tall' ? 2150 : d.heightMm || 720, elevationMm: d.layer === 'wall' ? v.worktop.heightMm + 550 : 0, front: { ...d.front }, appliances: d.appliance ? [d.appliance] : undefined };
    setVariant('Element hinzufügen', v.id, (x) => ({ ...x, modules: [...x.modules, nm] }));
    setSelected(nm.id);
  };
  if (!m) return <div>
    <p className="help">Wählen Sie ein Element im Grundriss oder in der 3D-Ansicht. Im Grundriss können Sie Elemente entlang der Wand ziehen.</p>
    <label>Element hinzufügen</label>
    <select defaultValue="" onChange={(e) => { if (e.target.value) add(e.target.value as ModuleType); e.target.value = ''; }}><option value="">– Typ wählen –</option>{TYPES.map((t) => <option key={t} value={t}>{MODULE_LABELS[t]}</option>)}</select>
    <h3 style={{ marginTop: 14 }}>Gestaltung der Variante</h3>
    <StyleEditor v={v} />
  </div>;
  return <div>
    <div className="row"><h3 style={{ margin: 0 }}>{m.label}</h3><span className="spacer" /><button className="btn small" onClick={() => setSelected(null)}>Schließen</button></div>
    <div className="field"><label>Typ</label><select value={m.type} disabled={m.locked} onChange={(e) => { const t = e.target.value as ModuleType; const d = MODULE_DEFAULTS[t]; setM('Typ ändern', { type: t, label: MODULE_LABELS[t], front: { ...d.front }, appliances: d.appliance ? [d.appliance] : undefined, depthMm: d.depthMm }); }}>{TYPES.map((t) => <option key={t} value={t}>{MODULE_LABELS[t]}</option>)}</select></div>
    <div className="inline-fields">
      <div className="field"><label>Breite (mm)</label><input type="number" step={50} min={50} max={4000} value={m.widthMm} disabled={m.locked} onChange={(e) => setM('Breite', { widthMm: Math.max(10, Number(e.target.value)) })} /></div>
      {m.placement.kind === 'wall' && <div className="field"><label>Position ab Wandanfang (mm)</label><input type="number" step={10} min={0} value={m.placement.offsetMm} disabled={m.locked} onChange={(e) => setM('Position', { placement: { ...(m.placement as { kind: 'wall'; wallId: string }), offsetMm: Math.max(0, Number(e.target.value)) } as Module['placement'] })} /></div>}
      {m.placement.kind === 'wall' && <div className="field"><label>Wand</label><select value={m.placement.wallId} disabled={m.locked} onChange={(e) => setM('Wand', { placement: { kind: 'wall', wallId: e.target.value, offsetMm: (m.placement as { offsetMm: number }).offsetMm } })}>{p.room.walls.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></div>}
      <div className="field"><label>Tiefe (mm)</label><input type="number" step={10} value={m.depthMm} disabled={m.locked} onChange={(e) => setM('Tiefe', { depthMm: Number(e.target.value) })} /></div>
      <div className="field"><label>Höhe (mm)</label><input type="number" step={10} value={m.heightMm} disabled={m.locked} onChange={(e) => setM('Höhe', { heightMm: Number(e.target.value) })} /></div>
    </div>
    {m.front.kind === 'door' && <div className="field"><label>Türanschlag</label><select value={m.front.hinge ?? 'left'} onChange={(e) => setM('Türanschlag', { front: { ...m.front, hinge: e.target.value as 'left' | 'right' } })}><option value="left">links</option><option value="right">rechts</option></select></div>}
    <label className="check"><input type="checkbox" checked={!!m.locked} onChange={(e) => setM(e.target.checked ? 'Sperren' : 'Entsperren', { locked: e.target.checked })} />Element sperren (KI und Optimierer ändern es nicht)</label>
    <label className="check"><input type="checkbox" checked={!!m.ventilation} onChange={(e) => setM('Belüftung', { ventilation: e.target.checked })} />Belüftung vorgesehen</label>
    <div className="row" style={{ marginTop: 10 }}><button className="btn danger" disabled={m.locked} onClick={() => { setVariant('Element entfernen', v.id, (x) => ({ ...x, modules: x.modules.filter((y) => y.id !== m.id) })); setSelected(null); }}>Entfernen</button></div>
  </div>;
}

function StyleEditor({ v }: { v: Variant }) {
  const set = (label: string, patch: Partial<Variant['style']>) => setVariant(label, v.id, (x) => ({ ...x, style: { ...x.style, ...patch } }));
  return <div className="inline-fields">
    <div className="field"><label>Frontfarbe</label><input list="colors" value={v.style.frontColor} onChange={(e) => set('Frontfarbe', { frontColor: e.target.value })} /></div>
    <datalist id="colors">{['Weiß matt', 'Weiß Hochglanz', 'Anthrazit matt', 'Kaschmir', 'Salbeigrün', 'Nachtblau', 'Eiche natur', 'Nussbaum', 'Grau Beton'].map((c) => <option key={c} value={c} />)}</datalist>
    <div className="field"><label>Frontmaterial</label><select value={v.style.frontMaterial} onChange={(e) => set('Frontmaterial', { frontMaterial: e.target.value })}>{['Melamin', 'Lack', 'Lack Hochglanz', 'Furnier', 'Massivholz', 'Glas', 'Keramik'].map((x) => <option key={x}>{x}</option>)}</select></div>
    <div className="field"><label>Griffe</label><select value={v.style.handle} onChange={(e) => set('Griffe', { handle: e.target.value as Variant['style']['handle'] })}><option value="bar">Stangengriff</option><option value="knob">Knopf</option><option value="recessed">Griffmulde</option><option value="handleless">grifflos</option></select></div>
    <div className="field"><label>Arbeitsplatte</label><input value={v.worktop.material} onChange={(e) => setVariant('Arbeitsplatte', v.id, (x) => ({ ...x, worktop: { ...x.worktop, material: e.target.value } }))} /></div>
    <div className="field"><label>Arbeitshöhe (mm)</label><input type="number" step={10} min={800} max={1050} value={v.worktop.heightMm} onChange={(e) => { const h = Number(e.target.value); setVariant('Arbeitshöhe', v.id, (x) => ({ ...x, worktop: { ...x.worktop, heightMm: h }, modules: x.modules.map((m) => MODULE_DEFAULTS[m.type].layer === 'base' ? { ...m, heightMm: h - x.worktop.thicknessMm } : MODULE_DEFAULTS[m.type].layer === 'wall' && m.type !== 'shelf' ? { ...m, elevationMm: m.elevationMm + (h - x.worktop.heightMm) } : m) })); }} /></div>
    <div className="field"><label>Wandfarbe</label><input value={v.style.wallColor} onChange={(e) => set('Wandfarbe', { wallColor: e.target.value })} /></div>
  </div>;
}

function ApplianceConfig({ p, v }: { p: Project; v: Variant }) {
  const cats = [...new Set(v.modules.flatMap((m) => m.appliances ?? []))] as ApplianceCategory[];
  const products = new Map(p.products.map((x) => [x.id, x]));
  const opts = { estimateServices: p.settings.estimateServices };
  const base = summarize(costLinesForVariant(p, v, opts)).knownCents;
  return <div>
    <p className="help">Geräte aus Ihrer Produktliste (Import/Erfassung unter „Anbieter & Angebote“). Nach jedem Tausch werden Einbaumaße, Kompatibilität und Preis automatisch neu geprüft.</p>
    {cats.map((c) => {
      const cur = v.applianceProducts?.[c] ? products.get(v.applianceProducts[c]!) : undefined;
      const alts = applianceAlternatives(p, v, c);
      const locked = p.locks.some((l) => l.target === `appliance:${c}`);
      const must = p.wishes.brandWishes.find((b) => b.category === c && b.strength === 'must');
      const pick = (pid: string | undefined) => setVariant('Gerät tauschen', v.id, (x) => ({ ...x, applianceProducts: { ...(x.applianceProducts ?? {}), [c]: pid } }));
      const byPrice = [...alts].sort((a, b) => a.price!.grossCents - b.price!.grossCents);
      const labels: [string, string | undefined][] = [
        ['Günstigste', byPrice[0]?.id],
        ['Beste Preis-Leistung', [...alts].sort((a, b) => (b.qualityTier ?? 1) / b.price!.grossCents - (a.qualityTier ?? 1) / a.price!.grossCents)[0]?.id],
        ['Hochwertigste', [...alts].sort((a, b) => (b.qualityTier ?? 0) - (a.qualityTier ?? 0) || b.price!.grossCents - a.price!.grossCents)[0]?.id],
        ['Energieeffizienteste', [...alts].filter((a) => a.annualKwh).sort((a, b) => a.annualKwh! - b.annualKwh!)[0]?.id],
      ];
      return <div key={c} className="card" style={{ padding: 12, boxShadow: 'none' }}>
        <div className="row"><b>{APPLIANCES.find((a) => a[0] === c)?.[1] ?? c}</b>{must && <span className="chip bad">verbindlich: {must.brand}</span>}{locked && <span className="chip">gesperrt</span>}<span className="spacer" />
          <button className="btn small" onClick={() => update(locked ? 'Entsperren' : 'Sperren', (q) => ({ ...q, locks: locked ? q.locks.filter((l) => l.target !== `appliance:${c}`) : [...q.locks, { target: `appliance:${c}`, reason: 'vom Nutzer gesperrt' }] }))}>{locked ? 'Entsperren' : 'Sperren'}</button></div>
        <div>{cur ? <>{cur.manufacturer} {cur.name} – {formatEuro(cur.price?.grossCents ?? null)} {cur.isDemo && <span className="chip warn">DEMO</span>}</> : <span className="muted">kein Gerät gewählt (Richtwert)</span>}</div>
        {alts.length > 0 && <select disabled={locked} value={cur?.id ?? ''} onChange={(e) => pick(e.target.value || undefined)} style={{ marginTop: 6 }}>
          <option value="">– Richtwert verwenden –</option>
          {alts.map((a) => { const nv = { ...v, applianceProducts: { ...(v.applianceProducts ?? {}), [c]: a.id } }; const d = summarize(costLinesForVariant(p, nv, opts)).knownCents - base; return <option key={a.id} value={a.id}>{a.manufacturer} {a.name} · {formatEuro(a.price!.grossCents)} ({d >= 0 ? '+' : ''}{formatEuro(d)}){a.energyClass ? ` · ${a.energyClass}` : ''}</option>; })}
        </select>}
        {alts.length > 1 && <div className="row" style={{ marginTop: 6 }}>{labels.filter(([, id]) => id).map(([l, id]) => <button key={l} className="btn small" disabled={locked || id === cur?.id} onClick={() => pick(id)}>{l}</button>)}</div>}
        {!alts.length && <small className="muted">Keine passenden Produkte in den Projektdaten{must ? ` (Marke ${must.brand} verlangt)` : ''}.</small>}
      </div>;
    })}
  </div>;
}

function Improvements({ p, v }: { p: Project; v: Variant }) {
  const list = useMemo(() => improvements(p, v, { estimateServices: p.settings.estimateServices }), [p, v]);
  if (!list.length) return <p className="muted">Keine automatischen Verbesserungen gefunden. Fragen Sie den KI-Berater nach weiteren Ideen.</p>;
  return <div className="stack">{list.map((i) => <div key={i.id} className="proposal">
    <b>{i.title}</b>
    <p className="help" style={{ margin: '4px 0' }}>{i.reason}</p>
    <div className="help">Vorteile: {i.pros.join(', ')} · Nachteile: {i.cons.join(', ')}</div>
    <div className="help">Preisänderung: <b>{i.priceDeltaCents >= 0 ? '+' : ''}{formatEuro(i.priceDeltaCents)}</b> · {i.technical}</div>
    <div className="row" style={{ marginTop: 6 }}><button className="btn small primary" onClick={() => { setVariant(i.title, v.id, () => i.variant); toast('Übernommen – mit Strg+Z bzw. „Rückgängig“ zurücknehmen.', 'ok'); }}>Übernehmen</button></div>
  </div>)}</div>;
}

function Storage({ p, v }: { p: Project; v: Variant }) {
  const [sel, setSel] = useState<string[]>(STORAGE_GROUPS.map((g) => g.id));
  const s = storageAnalysis(p, v, sel);
  return <div>
    <div className="row">{STORAGE_GROUPS.map((g) => <label key={g.id} className="check"><input type="checkbox" checked={sel.includes(g.id)} onChange={() => setSel(sel.includes(g.id) ? sel.filter((x) => x !== g.id) : [...sel, g.id])} />{g.label}</label>)}</div>
    <p style={{ marginTop: 10 }}>Verfügbar ca. <b>{s.availableLitres} l</b> (Auszüge {s.byKind.drawer} l, Türen {s.byKind.door} l, Hängeschränke {s.byKind.wall} l, Hochschränke {s.byKind.tall} l) · Bedarf ca. <b>{s.needLitres} l</b></p>
    <div className="bar"><i style={{ width: `${Math.min(100, (s.availableLitres / Math.max(1, s.needLitres)) * 100)}%`, background: s.availableLitres >= s.needLitres ? 'var(--ok)' : 'var(--warn)' }} /></div>
    <table style={{ marginTop: 10 }}><tbody>{s.groups.map((g) => <tr key={g.label}><td>{g.label}</td><td className="num">{g.need} l</td><td className="help">{g.suggestion}</td></tr>)}</tbody></table>
    <p className="help">{s.assumption}</p>
  </div>;
}

function Simulator({ p, v }: { p: Project; v: Variant }) {
  const [persons, setPersons] = useState(1);
  const r = simulate(p, v, persons);
  return <div>
    <div className="row"><label className="check"><input type="radio" checked={persons === 1} onChange={() => setPersons(1)} />1 Person</label><label className="check"><input type="radio" checked={persons === 2} onChange={() => setPersons(2)} />2 Personen gleichzeitig</label></div>
    <table><tbody>{r.steps.map((s, i) => <tr key={i}><td>{s.from} → {s.to}</td><td className="num">{(s.mm / 1000).toFixed(1)} m</td></tr>)}<tr><td><b>Gesamter Weg</b></td><td className="num"><b>{(r.totalMm / 1000).toFixed(1)} m</b></td></tr></tbody></table>
    {r.missing.length > 0 && <p className="help">Nicht vorhanden: {r.missing.join(', ')}</p>}
    {r.conflicts.map((c) => <div key={c} className="notice warn" style={{ marginTop: 8 }}>{c}</div>)}
    {!r.conflicts.length && <div className="notice ok" style={{ marginTop: 8 }}>Keine Engstellen im typischen Ablauf erkannt.</div>}
  </div>;
}

function Compare({ p, light }: { p: Project; light: LightMode }) {
  const [a, setA] = useState(p.variants[0]?.id);
  const [b, setB] = useState(p.variants[1]?.id ?? p.variants[0]?.id);
  const pick = (id?: string) => p.variants.find((x) => x.id === id);
  return <div className="card" style={{ gridColumn: 'span 1' }}>
    <div className="grid-2">{[[a, setA], [b, setB]].map(([id, set], i) => {
      const vv = pick(id as string);
      const s = vv ? summarize(costLinesForVariant(p, vv, { estimateServices: p.settings.estimateServices })) : null;
      return <div key={i}>
        <select value={id as string} onChange={(e) => (set as (x: string) => void)(e.target.value)}>{p.variants.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        {vv && <><FloorPlan room={p.room} variant={vv} height={260} /><Scene3D room={p.room} variant={vv} light={light} />
          <p className="help">{vv.modules.length} Elemente · {s && `${formatEuro(s.minCents)}–${formatEuro(s.maxCents)}`} · {checkVariant(p, vv).counts.critical} kritisch</p></>}
      </div>;
    })}</div>
  </div>;
}

/** Vorher/Nachher: Foto der Bestandsküche gegen geplante Ansicht, Front-/Arbeitsplattenfarbe live tauschen. */
function Reality({ p, v, light }: { p: Project; v: Variant; light: LightMode }) {
  const photos = p.media.filter((m) => m.kind === 'photo');
  const [photo, setPhoto] = useState(photos[0]?.id);
  const [blob, setBlob] = useState<Blob>();
  const [pos, setPos] = useState(50);
  const [front, setFront] = useState(v.style.frontColor);
  const [top, setTop] = useState(v.worktop.material);
  useEffect(() => { if (photo) void getMedia(p.id, photo).then(setBlob); }, [photo, p.id]);
  return <div className="card">
    <div className="row"><select value={photo} onChange={(e) => setPhoto(e.target.value)} style={{ maxWidth: 260 }}>{photos.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
      <input value={front} onChange={(e) => setFront(e.target.value)} placeholder="Frontfarbe" style={{ maxWidth: 160 }} aria-label="Frontfarbe Vorschau" />
      <input value={top} onChange={(e) => setTop(e.target.value)} placeholder="Arbeitsplatte" style={{ maxWidth: 160 }} aria-label="Arbeitsplatte Vorschau" /></div>
    {!photos.length && <p className="help">Für den Vergleich bitte unter „Raum & Maße → Fotos“ ein Foto der bestehenden Küche aufnehmen.</p>}
    <div className="compare" style={{ marginTop: 8 }}>
      <div style={{ position: 'absolute', inset: 0 }}><Scene3D room={p.room} variant={v} light={light} frontColor={front} worktopColor={top} /></div>
      {blob && <div style={{ position: 'absolute', inset: 0, clipPath: `inset(0 ${100 - pos}% 0 0)` }}><ObjectUrl blob={blob} alt="Bestandsküche" /></div>}
    </div>
    <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Vorher-Nachher-Regler" />
    <p className="help">Links: Foto (vorher) · rechts: geplante Küche (maßstabsgetreue Ansicht). Identische Perspektiven erfordern eine Kamera-Kalibrierung (geplant, Master #052). Die Farbvorschau wird nicht gespeichert.</p>
  </div>;
}
