/**
 * Planungsassistent – die neue Startseite. Eine Frage pro Bildschirm, wie im Gespräch mit einem Küchenberater:
 * 1. Ihr Raum heute → 2. Ihr Bedarf → 3. Ihre neue Küche → Küchenvorschau.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  activeVariant, answer, canPlan, checkVariant, costLinesForVariant, nextQuestion, PHASE_LABEL, planPreview, previousQuestion, progress,
  QUESTIONS, relevantQuestions, summarize, WALLS, type Answer, type Phase, type Project, type Question,
} from '@kitchenpilot/core';
import { FloorPlan } from '../components/FloorPlan';
import { Scene3D } from '../components/Scene3D';
import { AiSetupCard } from '../components/AiSetup';
import { getState, update, useStore } from '../lib/store';
import { go } from '../router';

const PHASES: Phase[] = ['raum', 'bedarf', 'gestaltung'];
const euro100 = (c: number) => `${(Math.round(c / 10000) * 100).toLocaleString('de-DE')} €`;

export function AssistantScreen() {
  const p = useStore((s) => s.current)!;
  const [editing, setEditing] = useState<string | null>(null);
  const [overview, setOverview] = useState(false);
  const q = editing ? QUESTIONS.find((x) => x.id === editing) ?? null : nextQuestion(p);
  const prog = progress(p);

  const submit = (id: string, a: Answer) => {
    // Geänderte Antworten → Vorschau wird neu geplant
    update('Antwort', (x) => { const n = answer(x, id, a); return { ...n, variants: n.variants.filter((v) => v.createdBy !== 'rules') }; });
    setEditing(null);
    window.scrollTo(0, 0);
  };
  const skip = (id: string) => {
    update('Später beantworten', (x) => ({ ...x, interview: { done: [...new Set([...(x.interview?.done ?? []), id])] } }));
    setEditing(null);
  };
  const back = () => {
    const prev = previousQuestion(getState().current!, q?.id ?? null);
    if (prev) setEditing(prev.id);
  };

  if (overview) return <AnswersOverview p={p} onPick={(id) => { setEditing(id); setOverview(false); }} onClose={() => setOverview(false)} />;

  return <div className="assistant">
    <div className="phase-bar">
      {PHASES.map((ph, i) => <span key={ph} className={`phase ${q?.phase === ph ? 'current' : prog.phase === 'fertig' || PHASES.indexOf(q?.phase ?? 'gestaltung') > i ? 'done' : ''}`}>{i + 1}. {PHASE_LABEL[ph]}</span>)}
      <span className={`phase ${!q ? 'current' : ''}`}>Vorschau</span>
    </div>
    <div className="bar" aria-label={`Fortschritt ${prog.percent} Prozent`}><i style={{ width: `${q ? prog.percent : 100}%` }} /></div>
    {q ? <QuestionCard key={q.id} p={p} q={q} onSubmit={(a) => submit(q.id, a)} onSkip={() => skip(q.id)} onBack={back}
        canBack={!!previousQuestion(p, q.id)} counter={`Frage ${Math.min(prog.done + 1, prog.total)} von ${prog.total}`} />
      : <Preview p={p} onEdit={() => setOverview(true)} />}
    {q && prog.done > 0 && <button className="btn ghost small" style={{ marginTop: 8 }} onClick={() => setOverview(true)}>Alle Antworten ansehen / ändern</button>}
  </div>;
}

// ------------------------------------------------------------------ eine Frage

const showSketchFor = (q: Question) => q.phase === 'raum' && q.id !== 'room.shape' && q.id !== 'room.reuse';

function QuestionCard({ p, q, onSubmit, onSkip, onBack, canBack, counter }: { p: Project; q: Question; onSubmit: (a: Answer) => void; onSkip: () => void; onBack: () => void; canBack: boolean; counter: string }) {
  const initial = q.value?.(p);
  const [val, setVal] = useState<Answer | undefined>(initial);
  const [form, setForm] = useState<Record<string, unknown>>(() => (initial && typeof initial === 'object' && !Array.isArray(initial) ? { ...(initial as Record<string, unknown>) } : q.kind === 'form' && q.id === 'room.door' ? { inward: true } : {}));
  const showSketch = showSketchFor(q);
  const fields = typeof q.fields === 'function' ? q.fields(p) : q.fields ?? [];
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const hasWallField = fields.some((f) => f.kind === 'wall');
  const isWallLengths = q.id === 'room.walls';
  const toAnswer = (f: Record<string, unknown>) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'string' && /^[\d.]+$/.test(v) ? Number(v) : v]));
  /** Live-Vorschau: aktuelle Eingabe schon in der Skizze zeigen. */
  const live = useMemo(() => {
    if (q.kind !== 'form' || !showSketchFor(q)) return p;
    try { return q.apply(p, toAnswer(form)); } catch { return p; }
  }, [p, q, form]);
  const onWall = (wallId: string) => {
    if (hasWallField) setForm({ ...form, wall: wallId });
    else if (isWallLengths) { setFocusKey(wallId); document.getElementById(`f-${wallId}`)?.focus(); }
  };
  const formOk = q.kind === 'form' && fields.every((f) => f.optional || f.kind === 'yesno' || (form[f.key] !== undefined && form[f.key] !== ''));
  const numOk = (q.kind === 'cm' || q.kind === 'number') && val !== undefined && val !== null && val !== '' && Number(val) >= (q.min ?? 0) && Number(val) <= (q.max ?? 1e9);

  return <div className="card question">
    <div className="muted small-caps">{PHASE_LABEL[q.phase]} · {counter}</div>
    <h1 className="q-title">{q.title}</h1>
    {q.help && <p className="help q-help">{q.help}</p>}
    {showSketch && <RoomSketch p={live} highlight={isWallLengths ? focusKey ?? undefined : q.kind === 'form' ? (form.wall ? String(form.wall) : undefined) : q.highlightWall} onWall={hasWallField || isWallLengths ? onWall : undefined} />}

    {(q.kind === 'cm' || q.kind === 'number') && <div className="q-input">
      <input autoFocus inputMode="numeric" value={val === undefined || val === null ? '' : String(val)} onChange={(e) => setVal(e.target.value.replace(/[^\d,.]/g, '').replace(',', '.'))}
        onKeyDown={(e) => { if (e.key === 'Enter' && numOk) onSubmit(Number(val)); }} aria-label={q.title} />
      <span className="unit">{q.unit}</span>
    </div>}

    {q.kind === 'choice' && <div className="options">
      {q.options!.map((o) => <button key={o.value} className={`option ${val === o.value ? 'selected' : ''}`} onClick={() => onSubmit(o.value)}>
        {o.swatch && <span className="swatch" style={{ background: o.swatch }} />}
        <span><b>{o.label}</b>{o.hint && <small>{o.hint}</small>}</span>
      </button>)}
    </div>}

    {q.kind === 'multi' && <div className="options">
      {q.options!.map((o) => { const sel = Array.isArray(val) && val.includes(o.value); return <button key={o.value} className={`option ${sel ? 'selected' : ''}`} aria-pressed={sel}
        onClick={() => { const arr = Array.isArray(val) ? val : []; setVal(sel ? arr.filter((x) => x !== o.value) : [...arr, o.value]); }}>
        <span className="tick">{sel ? '✓' : ''}</span><span><b>{o.label}</b></span></button>; })}
    </div>}

    {q.kind === 'form' && <div className="stack" style={{ marginTop: 8 }}>
      {fields.map((f) => <div key={f.key} className="field">
        <label>{f.label}{f.optional && f.kind !== 'select' ? ' (falls bekannt)' : ''}</label>
        {f.kind === 'select' && <select value={String(form[f.key] ?? '')} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} aria-label={f.label} className="big-select">
          {f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}
        {f.kind === 'wall' && <div className="wall-pick">{WALLS.map((w) => <button key={w.value} className={`option compact ${form.wall === w.value ? 'selected' : ''}`} onClick={() => setForm({ ...form, wall: w.value })}><b>Wand {w.label}</b><small>{w.hint}</small></button>)}</div>}
        {f.kind === 'cm' && <div className="q-input small"><input id={`f-${f.key}`} onFocus={() => setFocusKey(f.key)} inputMode="numeric" value={form[f.key] === undefined ? '' : String(form[f.key])} onChange={(e) => setForm({ ...form, [f.key]: e.target.value.replace(/[^\d,.]/g, '').replace(',', '.') })} aria-label={f.label} /><span className="unit">cm</span></div>}
        {f.kind === 'yesno' && <div className="row">{[true, false].map((b) => <button key={String(b)} className={`option compact ${form[f.key] === b ? 'selected' : ''}`} onClick={() => setForm({ ...form, [f.key]: b })}><b>{b ? 'Ja' : 'Nein'}</b></button>)}</div>}
        {f.hint && <small className="muted">{f.hint}</small>}
      </div>)}
    </div>}

    <div className="q-actions">
      {canBack && <button className="btn" onClick={onBack}>‹ Zurück</button>}
      <span className="spacer" />
      {(q.kind === 'cm' || q.kind === 'number') && <button className="btn primary big" disabled={!numOk} onClick={() => onSubmit(Number(val))}>Weiter ›</button>}
      {q.kind === 'multi' && <button className="btn primary big" onClick={() => onSubmit(Array.isArray(val) ? val : [])}>Weiter ›</button>}
      {q.kind === 'form' && <button className="btn primary big" disabled={!formOk} onClick={() => onSubmit(toAnswer(form))}>Weiter ›</button>}
    </div>
    <div className="row" style={{ marginTop: 10 }}>
      {q.noneLabel && <button className="btn ghost" onClick={() => onSubmit(null)}>{q.noneLabel}</button>}
      <button className="btn ghost small" onClick={onSkip}>Später beantworten</button>
    </div>
  </div>;
}

/**
 * Maßstabsgetreue, antippbare Raumskizze: A unten (Küchenwand), B rechts, C oben, D links.
 * Punkt = Ecke, ab der gemessen wird (rechte Ecke, wenn man vor der Wand steht).
 */
const DIRS: Record<string, { sx: 'x0' | 'x1'; sy: 'y0' | 'y1'; dx: number; dy: number; nx: number; ny: number; label: string }> = {
  w1: { sx: 'x0', sy: 'y1', dx: 1, dy: 0, nx: 0, ny: -1, label: 'A' },
  w2: { sx: 'x1', sy: 'y1', dx: 0, dy: -1, nx: -1, ny: 0, label: 'B' },
  w3: { sx: 'x1', sy: 'y0', dx: -1, dy: 0, nx: 0, ny: 1, label: 'C' },
  w4: { sx: 'x0', sy: 'y0', dx: 0, dy: 1, nx: 1, ny: 0, label: 'D' },
};

function RoomSketch({ p, highlight, onWall }: { p: Project; highlight?: string; onWall?: (wallId: string) => void }) {
  const len = (id: string, fb: number) => p.room.walls.find((w) => w.id === id)?.lengthMm.valueMm ?? fb;
  const A = len('w1', 3600); const B = len('w2', 3000);
  const VW = 320; const VH = 250; const pad = 38;
  const k = Math.min((VW - 2 * pad) / A, (VH - 2 * pad) / B);
  const w = A * k; const h = B * k;
  const box = { x0: (VW - w) / 2, y0: (VH - h) / 2, x1: (VW + w) / 2, y1: (VH + h) / 2 };
  const pt = (wall: string, offMm: number, inMm = 0) => { const d = DIRS[wall]; return { x: box[d.sx] + d.dx * offMm * k + d.nx * inMm * k, y: box[d.sy] + d.dy * offMm * k + d.ny * inMm * k }; };
  const wallLen = (id: string) => (id === 'w1' || id === 'w3' ? A : B);
  const icon: Record<string, string> = { water: '💧', stove: '⚡' };
  return <div className="sketch">
    <svg viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label="Raumskizze – Wände antippen">
      <rect x={box.x0} y={box.y0} width={w} height={h} fill="var(--surface-2)" />
      {Object.keys(DIRS).map((id) => {
        const a = pt(id, 0); const e = pt(id, wallLen(id)); const hl = highlight === id; const d = DIRS[id];
        const known = p.room.walls.find((x) => x.id === id)?.lengthMm.valueMm;
        const m0 = pt(id, wallLen(id) / 2); const mid = { x: m0.x - d.nx * 16, y: m0.y - d.ny * 16 };
        const rot = d.dx === 0 ? `rotate(${d.nx > 0 ? -90 : 90} ${mid.x} ${mid.y})` : undefined;
        return <g key={id} onClick={() => onWall?.(id)} style={{ cursor: onWall ? 'pointer' : undefined }}>
          <line x1={a.x} y1={a.y} x2={e.x} y2={e.y} stroke="transparent" strokeWidth="34" />
          <line x1={a.x} y1={a.y} x2={e.x} y2={e.y} stroke={hl ? 'var(--accent)' : 'var(--text)'} strokeWidth={hl ? 9 : 5} strokeLinecap="round" />
          <text x={mid.x} y={mid.y} transform={rot} textAnchor="middle" dominantBaseline="middle" fontSize="13" fontWeight="700" fill={hl ? 'var(--accent)' : 'var(--muted)'}>{d.label}{known ? ` · ${Math.round(known / 10)} cm` : ''}</text>
          {hl && <circle cx={a.x} cy={a.y} r="7" fill="var(--accent)" />}
        </g>;
      })}
      {p.room.openings.map((o) => {
        if (!DIRS[o.wallId] || o.offsetMm.valueMm === null || o.widthMm.valueMm === null) return null;
        const off = o.offsetMm.valueMm; const ow = o.widthMm.valueMm;
        const a = pt(o.wallId, off); const e = pt(o.wallId, off + ow);
        const col = o.kind === 'window' ? '#4aa3e8' : '#e0913a';
        const leaf = pt(o.wallId, off, ow);
        return <g key={o.id} pointerEvents="none">
          <line x1={a.x} y1={a.y} x2={e.x} y2={e.y} stroke={col} strokeWidth="9" />
          {o.kind === 'door' && o.swingInward !== false && <path d={`M ${a.x} ${a.y} L ${leaf.x} ${leaf.y} A ${ow * k} ${ow * k} 0 0 ${DIRS[o.wallId].dx + DIRS[o.wallId].dy > 0 ? 1 : 0} ${e.x} ${e.y}`} fill="none" stroke={col} strokeWidth="2" strokeDasharray="4 3" />}
        </g>;
      })}
      {p.room.connections.filter((c) => icon[c.kind] && DIRS[c.wallId]).map((c) => { const q = pt(c.wallId, c.offsetMm.valueMm ?? wallLen(c.wallId) / 2, 160); return <text key={c.id} x={q.x} y={q.y} textAnchor="middle" dominantBaseline="middle" fontSize="15" pointerEvents="none">{icon[c.kind]}</text>; })}
      {p.room.obstacles.filter((o) => o.wallId && DIRS[o.wallId] && o.offsetMm.valueMm !== null).map((o) => { const a = pt(o.wallId!, o.offsetMm.valueMm!, 60); const e = pt(o.wallId!, o.offsetMm.valueMm! + (o.widthMm.valueMm ?? 600), 60); return <line key={o.id} x1={a.x} y1={a.y} x2={e.x} y2={e.y} stroke="#e57373" strokeWidth="6" pointerEvents="none" />; })}
    </svg>
    <div className="legend" style={{ justifyContent: 'center' }}>
      <span><i className="dot" style={{ background: '#4aa3e8' }} />Fenster</span><span><i className="dot" style={{ background: '#e0913a' }} />Tür</span><span>💧 Wasser</span><span>⚡ Herd</span>
    </div>
    {onWall && <small className="muted">Tippen Sie auf eine Wand, um sie auszuwählen.{highlight ? ' ● = Ecke, ab der Sie messen (rechte Ecke, wenn Sie vor der Wand stehen).' : ''}</small>}
  </div>;
}

// ------------------------------------------------------------------ Antworten im Überblick

function AnswersOverview({ p, onPick, onClose }: { p: Project; onPick: (id: string) => void; onClose: () => void }) {
  const qs = relevantQuestions(p);
  const show = (q: Question): string => {
    const v = q.value?.(p);
    if (v === undefined) return p.interview?.done.includes(q.id) ? 'übersprungen' : 'offen';
    if (v === null) return q.noneLabel ?? '–';
    if (Array.isArray(v)) return v.map((x) => q.options?.find((o) => o.value === x)?.label ?? x).join(', ') || 'keine';
    if (typeof v === 'object' && q.id === 'needs.brandEach') return Object.entries(v as Record<string, unknown>).filter(([, b]) => b).map(([c, b]) => `${c}: ${b}`).join(', ') || 'egal';
    if (typeof v === 'object') { const f = v as Record<string, unknown>; return [f.wall ? `Wand ${WALLS.find((w) => w.value === f.wall)?.label}` : '', f.offset !== undefined ? `${f.offset} cm von rechts` : '', f.width ? `${f.width} cm breit` : ''].filter(Boolean).join(', ') || 'erfasst'; }
    return q.options?.find((o) => o.value === v)?.label ?? `${v}${q.unit ? ` ${q.unit}` : ''}`;
  };
  return <div className="card">
    <div className="row"><h1 style={{ margin: 0 }}>Ihre Antworten</h1><span className="spacer" /><button className="btn" onClick={onClose}>Zurück</button></div>
    {PHASES.map((ph) => <div key={ph} style={{ marginTop: 14 }}>
      <h3>{PHASE_LABEL[ph]}</h3>
      {qs.filter((q) => q.phase === ph).map((q) => <button key={q.id} className="answer-row" onClick={() => onPick(q.id)}><span>{q.title}</span><b>{show(q)}</b><span className="muted">ändern ›</span></button>)}
    </div>)}
  </div>;
}

// ------------------------------------------------------------------ Vorschau

function Preview({ p, onEdit }: { p: Project; onEdit: () => void }) {
  const ready = canPlan(p);
  const planned = p.variants.some((v) => v.createdBy === 'rules');
  const [selected, setSelected] = useState<string | null>(null);
  const aiOk = useStore((s) => s.settings.aiMode !== 'off' && !!s.settings.aiModels.complex);
  useEffect(() => {
    if (ready.ok && !planned) update('Küchenvorschau planen', (x) => planPreview(x).project);
  }, [ready.ok, planned]);
  const v = activeVariant(p);
  const reports = useMemo(() => new Map(p.variants.map((x) => [x.id, checkVariant(p, x)])), [p]);

  if (!ready.ok) return <div className="card question">
    <h1 className="q-title">Fast geschafft</h1>
    <p>Für eine Vorschau fehlen noch: <b>{ready.missing.join(', ')}</b>.</p>
    <button className="btn primary big" onClick={onEdit}>Antworten ergänzen</button>
  </div>;

  return <div>
    <div className="card question">
      <h1 className="q-title">Ihre Küchenvorschau</h1>
      <p className="help">Drei Vorschläge auf Basis Ihrer Antworten. Tippen Sie einen an, um ihn anzusehen.</p>
      <div className="options">{p.variants.map((x) => {
        const s = summarize(costLinesForVariant(p, x, { estimateServices: true }));
        const r = reports.get(x.id)!;
        return <button key={x.id} className={`option ${x.id === v?.id ? 'selected' : ''}`} onClick={() => { update('Variante wählen', (q) => ({ ...q, activeVariantId: x.id }), { history: false }); setSelected(x.id); }}>
          <span><b>{x.name}</b><small>ca. {euro100(s.minCents)} – {euro100(s.maxCents)}{p.budget.maxTotalCents ? (s.maxCents <= p.budget.maxTotalCents ? ' · passt ins Budget' : s.minCents > p.budget.maxTotalCents ? ' · über Budget' : ' · Budget knapp') : ''} · {r.counts.critical ? 'technisch prüfen' : 'technisch passend'}</small></span>
        </button>;
      })}</div>
    </div>
    {v && <div className="card" key={selected ?? v.id}>
      <h2>{v.name}</h2>
      <Scene3D room={p.room} variant={v} />
      <div style={{ marginTop: 12 }}><FloorPlan room={p.room} variant={v} height={320} /></div>
      <p className="help">Grobe Kostenschätzung (Richtwerte), keine Händlerpreise. Echte Preise sucht die Händler-Recherche.</p>
    </div>}
    <div className="card">
      <h2>Wie geht es weiter?</h2>
      <div className="options">
        <button className="option" onClick={() => go('/angebote?tab=recherche')}><span><b>Preise bei Händlern suchen</b><small>IKEA, XXXLutz, Höffner, ROLLER … automatisch</small></span></button>
        <button className="option" onClick={() => go('/berater')}><span><b>Mit dem KI-Berater anpassen</b><small>z. B. „mehr Stauraum“ oder „günstiger“</small></span></button>
        <button className="option" onClick={() => go('/planung')}><span><b>Selbst im Detail bearbeiten</b><small>Schränke verschieben, Türanschlag, Maße</small></span></button>
        <button className="option" onClick={onEdit}><span><b>Antworten ändern</b><small>Raum, Bedarf oder Gestaltung anpassen</small></span></button>
        <button className="option" onClick={() => update('Neu planen', (x) => planPreview(x).project)}><span><b>Vorschläge neu berechnen</b></span></button>
        <button className="option" onClick={() => go('/export')}><span><b>Als PDF/Excel speichern</b></span></button>
      </div>
    </div>
    {!aiOk && <AiSetupCard compact />}
  </div>;
}
