/**
 * Planungsassistent – die neue Startseite. Eine Frage pro Bildschirm, wie im Gespräch mit einem Küchenberater:
 * 1. Ihr Raum heute → 2. Ihr Bedarf → 3. Ihre neue Küche → Küchenvorschau.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  activeVariant, answer, canPlan, checkVariant, costLinesForVariant, nextQuestion, PHASE_LABEL, planPreview, previousQuestion, progress,
  QUESTIONS, relevantQuestions, summarize, WALLS, type Answer, type Phase, type Project, type Question,
  newId, parsePhotoSurvey, PHOTO_WALL_GUIDE, photoSurveyPrompt, LETTER_TO_WALL, WALL_LETTERS, WALL_TO_LETTER, type PhotoSurveyAnswer, type WallLetter,
} from '@kitchenpilot/core';
import { ObjectUrl } from '../components/ui';
import { aiReady, aiTurn } from '../lib/ai';
import { blobToBase64, photoQuality, resizeJpeg } from '../lib/image';
import { getMedia, putMedia, toast } from '../lib/store';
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
    update('Später beantworten', (x) => ({ ...x, interview: { ...x.interview, done: [...new Set([...(x.interview?.done ?? []), id])] } }));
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
    {q?.kind === 'photos' ? <PhotoStep key={q.id} p={p} q={q} onSubmit={(a) => submit(q.id, a)} onBack={back} canBack={!!previousQuestion(p, q.id)} />
      : q?.kind === 'photocheck' ? <PhotoCheck key={q.id} p={p} q={q} onOk={() => submit(q.id, 'ok')} onEdit={(id) => setEditing(id)} />
      : q ? <QuestionCard key={q.id} p={p} q={q} onSubmit={(a) => submit(q.id, a)} onSkip={() => skip(q.id)} onBack={back}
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
        const wm = p.room.walls.find((x) => x.id === id)?.lengthMm; const known = wm?.valueMm; const est = wm?.status === 'estimated';
        const m0 = pt(id, wallLen(id) / 2); const mid = { x: m0.x - d.nx * 16, y: m0.y - d.ny * 16 };
        const rot = d.dx === 0 ? `rotate(${d.nx > 0 ? -90 : 90} ${mid.x} ${mid.y})` : undefined;
        return <g key={id} onClick={() => onWall?.(id)} style={{ cursor: onWall ? 'pointer' : undefined }}>
          <line x1={a.x} y1={a.y} x2={e.x} y2={e.y} stroke="transparent" strokeWidth="34" />
          <line x1={a.x} y1={a.y} x2={e.x} y2={e.y} stroke={hl ? 'var(--accent)' : 'var(--text)'} strokeWidth={hl ? 9 : 5} strokeLinecap="round" />
          <text x={mid.x} y={mid.y} transform={rot} textAnchor="middle" dominantBaseline="middle" fontSize="13" fontWeight="700" fill={hl ? 'var(--accent)' : 'var(--muted)'}>{d.label}{known ? ` · ${est ? '≈' : ''}${Math.round(known / 10)} cm` : ''}</text>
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
          <line x1={a.x} y1={a.y} x2={e.x} y2={e.y} stroke={col} strokeWidth="9" strokeDasharray={o.offsetMm.status === 'estimated' ? '6 3' : undefined} />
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
  const show = (q: Question) => { const t = answerText(p, q); return p.interview?.fromPhotos?.includes(q.id) && q.value?.(p) !== undefined ? `≈ ${t} (aus Fotos)` : t; };
  return <div className="card">
    <div className="row"><h1 style={{ margin: 0 }}>Ihre Antworten</h1><span className="spacer" /><button className="btn" onClick={onClose}>Zurück</button></div>
    {PHASES.map((ph) => <div key={ph} style={{ marginTop: 14 }}>
      <h3>{PHASE_LABEL[ph]}</h3>
      {qs.filter((q) => q.phase === ph && q.kind !== 'photocheck').map((q) => <button key={q.id} className="answer-row" onClick={() => onPick(q.id)}><span>{q.title}</span><b>{show(q)}</b><span className="muted">ändern ›</span></button>)}
    </div>)}
  </div>;
}

function answerText(p: Project, q: Question): string {
    if (q.kind === 'photos') { const n = p.media.filter((m) => m.kind === 'photo' && m.wallId).length; return p.interview?.method === 'photos' && p.interview.done.includes(q.id) ? `${n} Foto${n === 1 ? '' : 's'} ausgewertet` : p.interview?.method === 'manual' ? 'selbst eintragen' : 'offen'; }
    if (q.id === 'room.walls') { const ws = p.room.walls.filter((w) => w.lengthMm.valueMm); if (ws.length) return ws.map((w) => `${WALL_TO_LETTER[w.id] ?? w.name} ${Math.round(w.lengthMm.valueMm! / 10)}`).join(' · ') + ' cm'; }
    {
    const v = q.value?.(p);
    if (v === undefined) return p.interview?.fromPhotos?.includes(q.id) && q.noneLabel ? q.noneLabel : p.interview?.done.includes(q.id) ? 'übersprungen' : 'offen';
    if (v === null) return q.noneLabel ?? '–';
    if (Array.isArray(v)) return v.map((x) => q.options?.find((o) => o.value === x)?.label ?? x).join(', ') || 'keine';
    if (typeof v === 'object' && q.id === 'needs.brandEach') return Object.entries(v as Record<string, unknown>).filter(([, b]) => b).map(([c, b]) => `${c}: ${b}`).join(', ') || 'egal';
    if (typeof v === 'object') { const f = v as Record<string, unknown>; return [f.wall ? `Wand ${WALLS.find((w) => w.value === f.wall)?.label}` : '', f.offset !== undefined ? `${f.offset} cm von rechts` : '', f.width ? `${f.width} cm breit` : ''].filter(Boolean).join(', ') || 'erfasst'; }
    return q.options?.find((o) => o.value === v)?.label ?? `${v}${q.unit ? ` ${q.unit}` : ''}`;
    }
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

// ------------------------------------------------------------------ Raumerfassung per Fotos

function PhotoStep({ p, q, onSubmit, onBack, canBack }: { p: Project; q: Question; onSubmit: (a: Answer) => void; onBack: () => void; canBack: boolean }) {
  const ok = useStore((s) => aiReady(s.settings));
  const [blobs, setBlobs] = useState<Record<string, Blob>>({});
  const [refA, setRefA] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photos = p.media.filter((m) => m.kind === 'photo' && m.wallId && WALL_TO_LETTER[m.wallId]);
  useEffect(() => { void (async () => { const o: Record<string, Blob> = {}; for (const m of photos) { const b = await getMedia(p.id, m.id); if (b) o[m.id] = b; } setBlobs(o); })(); }, [p.id, photos.length]);
  const has = (l: WallLetter) => photos.some((m) => m.wallId === LETTER_TO_WALL[l]);
  const nextWall = WALL_LETTERS.find((l) => !has(l));

  const add = async (files: FileList | null, l: WallLetter) => {
    for (const f of Array.from(files ?? [])) {
      if (!f.type.startsWith('image/')) { toast(`${f.name}: bitte ein Foto wählen.`, 'error'); continue; }
      const blob = await resizeJpeg(f, 1280, 0.82);
      const qa = await photoQuality(blob);
      if (!qa.ok) toast(qa.hints[0], 'error');
      const id = newId('med');
      await putMedia(p.id, id, blob);
      update('Wandfoto', (x) => ({ ...x, media: [...x.media, { id, kind: 'photo', name: `Wand ${l}`, mime: 'image/jpeg', ref: id, sizeBytes: blob.size, createdAt: new Date().toISOString(), wallId: LETTER_TO_WALL[l], note: qa.ok ? undefined : qa.hints.join(' ') }] }));
    }
  };
  const move = (id: string, l: WallLetter) => update('Foto zuordnen', (x) => ({ ...x, media: x.media.map((m) => (m.id === id ? { ...m, wallId: LETTER_TO_WALL[l], name: `Wand ${l}` } : m)) }), { history: false });
  const remove = (id: string) => update('Foto entfernen', (x) => ({ ...x, media: x.media.filter((m) => m.id !== id) }));

  const evaluate = async () => {
    setBusy(true); setError(null);
    try {
      const ordered = WALL_LETTERS.flatMap((l) => photos.filter((m) => m.wallId === LETTER_TO_WALL[l]).slice(0, 2).map((m) => ({ l, m })));
      const images = [];
      for (const { m } of ordered) { const b = blobs[m.id] ?? await getMedia(p.id, m.id); if (b) images.push({ mime: 'image/jpeg', base64: await blobToBase64(b) }); }
      const a = Number(refA.replace(',', '.'));
      const reference = a >= 100 && a <= 2000 ? { A: Math.round(a) } : undefined;
      const r = await aiTurn({ system: 'Du bist ein erfahrener Küchenplaner und wertest Raumfotos aus. Erfinde nichts. Antworte nur mit JSON.', messages: [{ role: 'user', content: photoSurveyPrompt(ordered.map((o) => o.l), reference), images }], task: 'vision' }, 'photo-survey');
      const survey = parsePhotoSurvey(r.text);
      const ans: PhotoSurveyAnswer = { survey, reference, photographed: WALL_LETTERS.filter(has), mediaIds: ordered.map((o) => o.m.id) };
      onSubmit(ans as unknown as Answer);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  if (!ok) return <div className="card question">
    <div className="muted small-caps">Ihr Raum heute</div>
    <h1 className="q-title">Für die Fotoauswertung brauchen Sie ChatGPT</h1>
    <p className="help">Verbinden Sie einmal Ihr ChatGPT-Konto – danach erkennt die KI Fenster, Tür und Anschlüsse auf Ihren Fotos.</p>
    <AiSetupCard compact />
    <div className="q-actions">{canBack && <button className="btn" onClick={onBack}>‹ Zurück</button>}<button className="btn ghost" onClick={() => onSubmit(null)}>{q.noneLabel}</button></div>
  </div>;

  return <div className="card question">
    <div className="muted small-caps">Ihr Raum heute · Fotos</div>
    <h1 className="q-title">{q.title}</h1>
    <p className="help">{q.help} Jede Wand bekommt ihren Buchstaben – so weiß die KI, welches Foto welche Wand zeigt.</p>
    <RoomSketch p={p} highlight={nextWall ? LETTER_TO_WALL[nextWall] : undefined} />
    {nextWall && <div className="notice info"><b>Als Nächstes: {PHOTO_WALL_GUIDE[nextWall].name}</b><br />{PHOTO_WALL_GUIDE[nextWall].how}</div>}
    <div className="photo-walls">{WALL_LETTERS.map((l) => {
      const list = photos.filter((m) => m.wallId === LETTER_TO_WALL[l]);
      return <div key={l} className={`photo-wall ${l === nextWall ? 'next' : ''}`}>
        <div className="row"><span className="wall-badge">{l}</span><b>{PHOTO_WALL_GUIDE[l].name.split(' – ')[1]}</b><span className="spacer" />{list.length ? <span className="ok-mark">✓</span> : null}</div>
        {list.map((m) => <figure key={m.id} className="photo-thumb">
          <ObjectUrl blob={blobs[m.id]} alt={m.name} />
          <div className="row tight">{WALL_LETTERS.map((x) => <button key={x} className={`chip ${x === l ? 'on' : ''}`} aria-label={`Foto Wand ${x} zuordnen`} onClick={() => move(m.id, x)}>{x}</button>)}<button className="chip danger" aria-label="Foto entfernen" onClick={() => remove(m.id)}>×</button></div>
          {m.note && <small style={{ color: 'var(--warn)' }}>{m.note}</small>}
        </figure>)}
        <label className={`btn ${l === nextWall ? 'primary' : ''}`} style={{ margin: 0 }}>📷 {list.length ? 'Weiteres Foto' : `Wand ${l} fotografieren`}<input type="file" accept="image/*" hidden onChange={(e) => { void add(e.target.files, l); e.target.value = ''; }} /></label>
      </div>;
    })}</div>
    <div className="field" style={{ marginTop: 14 }}>
      <label htmlFor="ref-a"><b>Wand A selbst gemessen</b> (empfohlen)</label>
      <div className="q-input small"><input id="ref-a" inputMode="numeric" value={refA} onChange={(e) => setRefA(e.target.value.replace(/[^\d,.]/g, ''))} placeholder="z. B. 360" /><span className="unit">cm</span></div>
      <small className="muted">Ein einziges gemessenes Maß macht alle Schätzungen deutlich genauer.</small>
    </div>
    {error && <div className="notice bad">{error}</div>}
    <div className="q-actions">
      {canBack && <button className="btn" onClick={onBack} disabled={busy}>‹ Zurück</button>}
      <button className="btn primary big" disabled={busy || !photos.length} onClick={() => void evaluate()}>{busy ? <><span className="spinner" /> KI wertet aus …</> : `Fotos auswerten (${WALL_LETTERS.filter(has).length} von 4 Wänden)`}</button>
    </div>
    {!busy && photos.length > 0 && photos.length < 4 && <small className="muted">Tipp: Mit Fotos von allen vier Wänden erkennt die KI am meisten. Sie können aber auch schon jetzt auswerten.</small>}
    <button className="btn ghost small" onClick={() => onSubmit(null)} disabled={busy}>{q.noneLabel}</button>
  </div>;
}

function PhotoCheck({ p, q, onOk, onEdit }: { p: Project; q: Question; onOk: () => void; onEdit: (id: string) => void }) {
  const ids = p.interview?.fromPhotos ?? [];
  const items = QUESTIONS.filter((x) => ids.includes(x.id));
  const notes = p.interview?.photoNotes ?? [];
  const missing = relevantQuestions(p).filter((x) => x.phase === 'raum' && x.kind !== 'photos' && x.kind !== 'photocheck' && x.id !== 'room.method' && x.id !== 'room.shape' && x.id !== 'room.reuse' && !p.interview?.done.includes(x.id));
  return <div className="card question">
    <div className="muted small-caps">Ihr Raum heute · Prüfen</div>
    <h1 className="q-title">{q.title}</h1>
    <p className="help">{q.help}</p>
    <RoomSketch p={p} />
    <div className="options">{items.map((x) => <button key={x.id} className="answer-row" onClick={() => onEdit(x.id)}>
      <span>{x.title}</span><b>{x.value?.(p) !== undefined ? '≈ ' : ''}{answerText(p, x)}</b><span className="muted">ändern ›</span></button>)}</div>
    {notes.length > 0 && <div className="notice info" style={{ marginTop: 12 }}><b>Hinweise der KI:</b><ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{notes.map((n) => <li key={n}>{n}</li>)}</ul></div>}
    {missing.length > 0 && <p className="help">Danach frage ich Sie noch: {missing.map((x) => x.title.replace(/\?$/, '')).join(' · ')}.</p>}
    <div className="notice warn" style={{ marginTop: 12 }}>Geschätzte Maße (≈) reichen für die Vorschau. Vor einer Bestellung bitte mit dem Zollstock nachmessen – die App erinnert Sie daran.</div>
    <div className="q-actions"><span className="spacer" /><button className="btn primary big" onClick={onOk}>Passt so – weiter ›</button></div>
  </div>;
}
