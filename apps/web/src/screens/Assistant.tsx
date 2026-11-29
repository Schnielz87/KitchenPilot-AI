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

function QuestionCard({ p, q, onSubmit, onSkip, onBack, canBack, counter }: { p: Project; q: Question; onSubmit: (a: Answer) => void; onSkip: () => void; onBack: () => void; canBack: boolean; counter: string }) {
  const initial = q.value?.(p);
  const [val, setVal] = useState<Answer | undefined>(initial);
  const [form, setForm] = useState<Record<string, unknown>>(() => (initial && typeof initial === 'object' && !Array.isArray(initial) ? { ...(initial as Record<string, unknown>) } : q.kind === 'form' && q.id === 'room.door' ? { inward: true } : {}));
  const showSketch = q.phase === 'raum' && q.id !== 'room.shape' && q.id !== 'room.reuse';
  const fields = typeof q.fields === 'function' ? q.fields(p) : q.fields ?? [];
  const formOk = q.kind === 'form' && fields.every((f) => f.optional || f.kind === 'yesno' || (form[f.key] !== undefined && form[f.key] !== ''));
  const numOk = (q.kind === 'cm' || q.kind === 'number') && val !== undefined && val !== null && val !== '' && Number(val) >= (q.min ?? 0) && Number(val) <= (q.max ?? 1e9);

  return <div className="card question">
    <div className="muted small-caps">{PHASE_LABEL[q.phase]} · {counter}</div>
    <h1 className="q-title">{q.title}</h1>
    {q.help && <p className="help q-help">{q.help}</p>}
    {showSketch && <RoomSketch p={p} highlight={q.kind === 'form' ? String(form.wall ?? '') : q.highlightWall} />}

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
        {f.kind === 'cm' && <div className="q-input small"><input inputMode="numeric" value={form[f.key] === undefined ? '' : String(form[f.key])} onChange={(e) => setForm({ ...form, [f.key]: e.target.value.replace(/[^\d,.]/g, '').replace(',', '.') })} aria-label={f.label} /><span className="unit">cm</span></div>}
        {f.kind === 'yesno' && <div className="row">{[true, false].map((b) => <button key={String(b)} className={`option compact ${form[f.key] === b ? 'selected' : ''}`} onClick={() => setForm({ ...form, [f.key]: b })}><b>{b ? 'Ja' : 'Nein'}</b></button>)}</div>}
        {f.hint && <small className="muted">{f.hint}</small>}
      </div>)}
    </div>}

    <div className="q-actions">
      {canBack && <button className="btn" onClick={onBack}>‹ Zurück</button>}
      <span className="spacer" />
      {(q.kind === 'cm' || q.kind === 'number') && <button className="btn primary big" disabled={!numOk} onClick={() => onSubmit(Number(val))}>Weiter ›</button>}
      {q.kind === 'multi' && <button className="btn primary big" onClick={() => onSubmit(Array.isArray(val) ? val : [])}>Weiter ›</button>}
      {q.kind === 'form' && <button className="btn primary big" disabled={!formOk} onClick={() => onSubmit(Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === 'string' && /^[\d.]+$/.test(v) ? Number(v) : v])))}>Weiter ›</button>}
    </div>
    <div className="row" style={{ marginTop: 10 }}>
      {q.noneLabel && <button className="btn ghost" onClick={() => onSubmit(null)}>{q.noneLabel}</button>}
      <button className="btn ghost small" onClick={onSkip}>Später beantworten</button>
    </div>
  </div>;
}

/** Schematische Raumskizze: A unten (Küchenwand), B rechts, C oben, D links. Punkt = Ecke, ab der gemessen wird. */
function RoomSketch({ p, highlight }: { p: Project; highlight?: string }) {
  const W = 260; const H = 190; const m = 30;
  const box = { x0: m, y0: m, x1: W - m, y1: H - m };
  const walls: Record<string, [number, number, number, number, string, number, number]> = {
    w1: [box.x0, box.y1, box.x1, box.y1, 'A', (box.x0 + box.x1) / 2, box.y1 + 20],
    w2: [box.x1, box.y1, box.x1, box.y0, 'B', box.x1 + 16, (box.y0 + box.y1) / 2],
    w3: [box.x1, box.y0, box.x0, box.y0, 'C', (box.x0 + box.x1) / 2, box.y0 - 10],
    w4: [box.x0, box.y0, box.x0, box.y1, 'D', box.x0 - 16, (box.y0 + box.y1) / 2],
  };
  const marks = [...p.room.openings.map((o) => ({ wall: o.wallId, kind: o.kind })), ...p.room.connections.filter((c) => c.kind === 'water' || c.kind === 'stove').map((c) => ({ wall: c.wallId, kind: c.kind }))];
  return <div className="sketch">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Raumskizze mit Wänden A bis D">
      <rect x={box.x0} y={box.y0} width={box.x1 - box.x0} height={box.y1 - box.y0} fill="var(--surface-2)" />
      {Object.entries(walls).map(([id, [x1, y1, x2, y2, label, lx, ly]]) => {
        const hl = highlight === id;
        const len = p.room.walls.find((w) => w.id === id)?.lengthMm.valueMm;
        return <g key={id}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={hl ? 'var(--accent)' : 'var(--text)'} strokeWidth={hl ? 9 : 5} strokeLinecap="round" />
          <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="13" fontWeight="700" fill={hl ? 'var(--accent)' : 'var(--muted)'}>{label}</text>
          {len ? <text x={(x1 + x2) / 2 + (id === 'w2' ? -24 : id === 'w4' ? 24 : 0)} y={(y1 + y2) / 2 + (id === 'w1' ? -10 : id === 'w3' ? 14 : 0)} textAnchor="middle" fontSize="10" fill="var(--muted)">{Math.round(len / 10)} cm</text> : null}
          {hl && <circle cx={x1} cy={y1} r="6" fill="var(--accent)"><title>Ab dieser Ecke messen</title></circle>}
        </g>;
      })}
      {marks.map((mk, i) => { const w = walls[mk.wall]; if (!w) return null; const t = 0.3 + (i % 3) * 0.2; const x = w[0] + (w[2] - w[0]) * t; const y = w[1] + (w[3] - w[1]) * t;
        return <text key={i} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize="14">{mk.kind === 'door' ? '🚪' : mk.kind === 'window' ? '🪟' : mk.kind === 'water' ? '💧' : '⚡'}</text>; })}
      <text x={W / 2} y={H / 2} textAnchor="middle" fontSize="11" fill="var(--muted)">Ihr Küchenraum</text>
    </svg>
    {highlight && <small className="muted">● = Ecke, ab der Sie messen (rechte Ecke, wenn Sie vor der Wand stehen)</small>}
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
