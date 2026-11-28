import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildRoomGeometry, detectedMeasure, formatMm, isKnown, isOrderReady, manualMeasure, measureWithReference, newId, orderRelevantMeasures,
  REFERENCE_OBJECTS, ROOM_PHOTO_PROMPT, unknownMeasure, type Connection, type ConnectionKind, type ExistingItem, type Measurement, type Obstacle, type ObstacleKind,
  type Opening, type Project, type Room,
} from '@kitchenpilot/core';
import { MeasureChip, MeasureField, ObjectUrl, Tabs } from '../components/ui';
import { FloorPlan, PlanLegend } from '../components/FloorPlan';
import { StepBar } from '../components/Steps';
import { getMedia, putMedia, toast, update, useStore, getState } from '../lib/store';
import { detectCapabilities, type Capability } from '../lib/platform';
import { blobToBase64, photoQuality, resizeJpeg, speak } from '../lib/image';
import { aiTurn } from '../lib/ai';
import { sendLive } from '../lib/api';
import { useRoute } from '../router';

type Tab = 'waende' | 'oeffnungen' | 'anschluesse' | 'hindernisse' | 'fotos' | 'pruefen' | 'referenz' | 'geraet';

const setRoom = (label: string, fn: (r: Room) => Room) => update(label, (p) => ({ ...p, room: fn(p.room) }));

/** Erfassungsdaten an verbundene Geräte senden (LiveScan Companion), wenn angemeldet. */
function live(type: string, payload: unknown) {
  const s = getState();
  if (s.auth.token && s.settings.serverUrl && s.current && s.sync[s.current.id]?.baseRevision) void sendLive(s.current.id, type, payload).catch(() => { /* offline */ });
}

export function RoomScreen() {
  const p = useStore((s) => s.current)!;
  const route = useRoute();
  const [tab, setTab] = useState<Tab>((route.params.get('tab') as Tab) || 'waende');
  useEffect(() => { const t = route.params.get('tab') as Tab | null; if (t) setTab(t); }, [route.params]);
  const geo = buildRoomGeometry(p.room);
  return <>
    <div className="topbar"><h1>Raum & Maße</h1></div>
    <StepBar current={tab === 'pruefen' ? 'measures' : 'room'} />
    <div className="grid-2">
      <div className="card">
        <Tabs value={tab} onChange={setTab} items={[['waende', 'Wände'], ['oeffnungen', 'Fenster & Türen'], ['anschluesse', 'Anschlüsse'], ['hindernisse', 'Hindernisse & Bestand'], ['fotos', 'Fotos & Scan-Assistent'], ['referenz', 'Messen mit Referenz'], ['pruefen', 'Maße prüfen'], ['geraet', 'Geräteprüfung']]} />
        {tab === 'waende' && <Walls p={p} />}
        {tab === 'oeffnungen' && <Openings p={p} />}
        {tab === 'anschluesse' && <Connections p={p} />}
        {tab === 'hindernisse' && <Obstacles p={p} />}
        {tab === 'fotos' && <Photos p={p} />}
        {tab === 'referenz' && <ReferenceTool p={p} />}
        {tab === 'pruefen' && <Review p={p} />}
        {tab === 'geraet' && <DeviceCheck />}
      </div>
      <div className="card">
        <h2>Digitaler Raumzwilling</h2>
        <FloorPlan room={p.room} />
        <PlanLegend />
        <p className="help" style={{ marginTop: 8 }}>
          {geo.unknownWalls.length ? `${geo.unknownWalls.length} Wand/Wände ohne Maß. ` : ''}
          {geo.closed ? `Raum geschlossen, Grundfläche ${(geo.areaMm2 / 1e6).toFixed(2)} m².` : geo.unknownWalls.length ? '' : `Raum schließt nicht: Abweichung ${formatMm(geo.closureErrorMm)} – bitte nachmessen.`}
          {' '}Farbige Flächen an den Wänden markieren unsichere Bereiche.
        </p>
      </div>
    </div>
  </>;
}

// ------------------------------------------------------------------ Wände

function Walls({ p }: { p: Project }) {
  const r = p.room;
  return <div>
    <p className="help">Messen Sie jede Wand am Boden von Ecke zu Ecke. Wände werden gegen den Uhrzeigersinn nacheinander erfasst; bei rechtwinkligen Räumen bleibt der Winkel 90°.</p>
    <MeasureField label="Raumhöhe" m={r.heightMm} onChange={(m) => { setRoom('Raumhöhe', (x) => ({ ...x, heightMm: m })); live('measure', { what: 'Raumhöhe', mm: m.valueMm, status: m.status }); }} />
    {r.walls.map((w, i) => <div key={w.id} className="card" style={{ padding: 12, boxShadow: 'none' }}>
      <div className="row"><input value={w.name} aria-label="Wandname" style={{ maxWidth: 200 }} onChange={(e) => setRoom('Wand umbenennen', (x) => ({ ...x, walls: x.walls.map((y) => y.id === w.id ? { ...y, name: e.target.value } : y) }))} />
        <span className="spacer" />
        <button className="btn small danger" onClick={() => setRoom('Wand entfernen', (x) => ({ ...x, walls: x.walls.filter((y) => y.id !== w.id) }))}>Entfernen</button></div>
      <div className="inline-fields" style={{ marginTop: 8 }}>
        <MeasureField label="Länge" m={w.lengthMm} onChange={(m) => { setRoom(`Länge ${w.name}`, (x) => ({ ...x, walls: x.walls.map((y) => y.id === w.id ? { ...y, lengthMm: m } : y) })); live('measure', { what: w.name, mm: m.valueMm, status: m.status }); }} />
        <div className="field"><label>Winkel zur nächsten Wand</label><select value={w.turnDeg} onChange={(e) => setRoom('Winkel', (x) => ({ ...x, walls: x.walls.map((y) => y.id === w.id ? { ...y, turnDeg: Number(e.target.value) } : y) }))}>
          {[90, 45, 135, -90, 0].map((d) => <option key={d} value={d}>{d === -90 ? '−90° (Vorsprung nach innen)' : d === 0 ? '0° (gerade weiter)' : `${d}°`}</option>)}
        </select></div>
      </div>
      {i === 0 && <p className="help">Wand {i + 1} beginnt in der Ecke links, wenn Sie in den Raum schauen.</p>}
    </div>)}
    <div className="row">
      <button className="btn" onClick={() => setRoom('Wand hinzufügen', (x) => ({ ...x, walls: [...x.walls, { id: newId('w'), name: `Wand ${String.fromCharCode(65 + x.walls.length)}`, lengthMm: unknownMeasure(), turnDeg: 90 }] }))}>＋ Wand</button>
      {r.walls.length === 0 && <button className="btn primary" onClick={() => setRoom('Rechteckiger Raum', (x) => ({ ...x, walls: ['A', 'B', 'C', 'D'].map((n, i) => ({ id: `w${i + 1}`, name: `Wand ${n}`, lengthMm: unknownMeasure(), turnDeg: 90 })) }))}>Rechteckigen Raum anlegen</button>}
    </div>
  </div>;
}

const wallSelect = (p: Project, value: string, onChange: (v: string) => void) =>
  <select value={value} onChange={(e) => onChange(e.target.value)}>{p.room.walls.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>;

// ------------------------------------------------------------------ Öffnungen

function Openings({ p }: { p: Project }) {
  const setO = (id: string, patch: Partial<Opening>) => setRoom('Öffnung ändern', (x) => ({ ...x, openings: x.openings.map((o) => o.id === id ? { ...o, ...patch } : o) }));
  if (!p.room.walls.length) return <p>Bitte zuerst Wände anlegen.</p>;
  return <div>
    {p.room.openings.map((o) => <div key={o.id} className="card" style={{ padding: 12, boxShadow: 'none' }}>
      <div className="row"><b>{o.kind === 'window' ? 'Fenster' : o.kind === 'door' ? 'Tür' : 'Durchgang'}</b>{wallSelect(p, o.wallId, (v) => setO(o.id, { wallId: v }))}
        <span className="spacer" /><button className="btn small danger" onClick={() => setRoom('Öffnung entfernen', (x) => ({ ...x, openings: x.openings.filter((y) => y.id !== o.id) }))}>Entfernen</button></div>
      <div className="inline-fields" style={{ marginTop: 8 }}>
        <MeasureField label="Abstand zur Wandecke (Anfang)" m={o.offsetMm} onChange={(m) => setO(o.id, { offsetMm: m })} />
        <MeasureField label="Breite" m={o.widthMm} onChange={(m) => setO(o.id, { widthMm: m })} />
        <MeasureField label="Höhe" m={o.heightMm} onChange={(m) => setO(o.id, { heightMm: m })} />
        {o.kind === 'window' && <MeasureField label="Brüstungshöhe (Boden bis Fensterbank)" m={o.sillMm} onChange={(m) => setO(o.id, { sillMm: m })} />}
      </div>
      {o.kind === 'door' && <div className="row"><label className="check"><input type="checkbox" checked={o.swingInward !== false} onChange={(e) => setO(o.id, { swingInward: e.target.checked })} />öffnet in die Küche</label>
        <select value={o.hinge ?? 'left'} onChange={(e) => setO(o.id, { hinge: e.target.value as 'left' | 'right' })} style={{ maxWidth: 220 }}><option value="left">Bänder am Wandanfang</option><option value="right">Bänder am Wandende</option></select></div>}
      {o.kind === 'window' && <label className="check"><input type="checkbox" checked={!!o.windowOpensInward} onChange={(e) => setO(o.id, { windowOpensInward: e.target.checked })} />Fensterflügel öffnet nach innen</label>}
    </div>)}
    <div className="row">
      {(['window', 'door', 'passage'] as const).map((k) => <button key={k} className="btn" onClick={() => setRoom('Öffnung hinzufügen', (x) => ({ ...x, openings: [...x.openings, { id: newId('o'), kind: k, wallId: x.walls[0].id, offsetMm: unknownMeasure(), widthMm: unknownMeasure(), heightMm: unknownMeasure(), sillMm: k === 'window' ? unknownMeasure() : manualMeasure(0), swingInward: k === 'door' }] }))}>＋ {k === 'window' ? 'Fenster' : k === 'door' ? 'Tür' : 'Durchgang'}</button>)}
    </div>
  </div>;
}

// ------------------------------------------------------------------ Anschlüsse

const CONN: [ConnectionKind, string][] = [['water', 'Wasser (Zulauf)'], ['drain', 'Abwasser'], ['stove', 'Herdanschluss (Starkstrom)'], ['socket', 'Steckdose'], ['vent', 'Lüftung/Abluft'], ['gas', 'Gas'], ['light', 'Lichtauslass']];

function Connections({ p }: { p: Project }) {
  const setC = (id: string, patch: Partial<Connection>) => setRoom('Anschluss ändern', (x) => ({ ...x, connections: x.connections.map((o) => o.id === id ? { ...o, ...patch } : o) }));
  if (!p.room.walls.length) return <p>Bitte zuerst Wände anlegen.</p>;
  return <div>
    <div className="notice info">Erfassen Sie nur, was Sie sehen oder sicher wissen. Verdeckte Leitungen bitte als „vermutet“ markieren – sie werden nie als sicher dargestellt.</div>
    {p.room.connections.map((c) => <div key={c.id} className="card" style={{ padding: 12, boxShadow: 'none' }}>
      <div className="row"><select value={c.kind} onChange={(e) => setC(c.id, { kind: e.target.value as ConnectionKind })} style={{ maxWidth: 230 }}>{CONN.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        {wallSelect(p, c.wallId, (v) => setC(c.id, { wallId: v }))}
        <select value={c.visibility} onChange={(e) => setC(c.id, { visibility: e.target.value as Connection['visibility'] })} style={{ maxWidth: 220 }}><option value="visible">gesehen / sichtbar</option><option value="user">sicher bekannt</option><option value="assumed">nur vermutet</option></select>
        <span className="spacer" /><button className="btn small danger" onClick={() => setRoom('Anschluss entfernen', (x) => ({ ...x, connections: x.connections.filter((y) => y.id !== c.id) }))}>Entfernen</button></div>
      <div className="inline-fields" style={{ marginTop: 8 }}>
        <MeasureField label="Abstand zur Wandecke (Anfang)" m={c.offsetMm} onChange={(m) => setC(c.id, { offsetMm: m })} />
        <MeasureField label="Höhe über Boden" m={c.heightMm} onChange={(m) => setC(c.id, { heightMm: m })} />
      </div>
    </div>)}
    <button className="btn" onClick={() => setRoom('Anschluss hinzufügen', (x) => ({ ...x, connections: [...x.connections, { id: newId('c'), kind: 'water', wallId: x.walls[0].id, offsetMm: unknownMeasure(), heightMm: unknownMeasure(), visibility: 'visible' }] }))}>＋ Anschluss</button>
  </div>;
}

// ------------------------------------------------------------------ Hindernisse & Bestand

const OBS: [ObstacleKind, string][] = [['radiator', 'Heizkörper'], ['column', 'Säule'], ['projection', 'Vorsprung'], ['niche', 'Nische'], ['pipe', 'Rohr'], ['sloped-ceiling', 'Dachschräge'], ['other', 'Sonstiges']];

function Obstacles({ p }: { p: Project }) {
  const setO = (id: string, patch: Partial<Obstacle>) => setRoom('Hindernis ändern', (x) => ({ ...x, obstacles: x.obstacles.map((o) => o.id === id ? { ...o, ...patch } : o) }));
  const setE = (id: string, patch: Partial<ExistingItem>) => setRoom('Bestand ändern', (x) => ({ ...x, existing: x.existing.map((o) => o.id === id ? { ...o, ...patch } : o) }));
  if (!p.room.walls.length) return <p>Bitte zuerst Wände anlegen.</p>;
  return <div>
    <h3>Hindernisse</h3>
    {p.room.obstacles.map((o) => <div key={o.id} className="card" style={{ padding: 12, boxShadow: 'none' }}>
      <div className="row"><select value={o.kind} onChange={(e) => setO(o.id, { kind: e.target.value as ObstacleKind })} style={{ maxWidth: 180 }}>{OBS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        {wallSelect(p, o.wallId ?? p.room.walls[0].id, (v) => setO(o.id, { wallId: v }))}
        <label className="check"><input type="checkbox" checked={!!o.removable} onChange={(e) => setO(o.id, { removable: e.target.checked })} />darf versetzt werden</label>
        <span className="spacer" /><button className="btn small danger" onClick={() => setRoom('Hindernis entfernen', (x) => ({ ...x, obstacles: x.obstacles.filter((y) => y.id !== o.id) }))}>Entfernen</button></div>
      <div className="inline-fields" style={{ marginTop: 8 }}>
        <MeasureField label="Abstand zur Wandecke" m={o.offsetMm} onChange={(m) => setO(o.id, { offsetMm: m })} />
        <MeasureField label="Breite" m={o.widthMm} onChange={(m) => setO(o.id, { widthMm: m })} />
        <MeasureField label="Tiefe (in den Raum)" m={o.depthMm} onChange={(m) => setO(o.id, { depthMm: m })} />
        <MeasureField label="Höhe" m={o.heightMm} onChange={(m) => setO(o.id, { heightMm: m })} />
        <MeasureField label="Abstand vom Boden" m={o.elevationMm} onChange={(m) => setO(o.id, { elevationMm: m })} />
      </div>
    </div>)}
    <button className="btn" onClick={() => setRoom('Hindernis hinzufügen', (x) => ({ ...x, obstacles: [...x.obstacles, { id: newId('ob'), kind: 'radiator', wallId: x.walls[0].id, offsetMm: unknownMeasure(), widthMm: unknownMeasure(), depthMm: manualMeasure(100), heightMm: unknownMeasure(), elevationMm: manualMeasure(150) }] }))}>＋ Hindernis</button>
    <h3 style={{ marginTop: 18 }}>Vorhandene Geräte & Möbel</h3>
    <p className="help">Markieren Sie Geräte, die weiterverwendet werden sollen – sie werden bei der Planung und im Budget berücksichtigt.</p>
    {p.room.existing.map((e) => <div key={e.id} className="row" style={{ marginBottom: 6 }}>
      <input value={e.label} onChange={(ev) => setE(e.id, { label: ev.target.value })} style={{ maxWidth: 220 }} />
      <select value={e.category} onChange={(ev) => setE(e.id, { category: ev.target.value as ExistingItem['category'] })} style={{ maxWidth: 160 }}>
        {['oven', 'cooktop', 'fridge', 'freezer', 'dishwasher', 'hood', 'microwave', 'furniture'].map((c) => <option key={c} value={c}>{c}</option>)}</select>
      <label className="check"><input type="checkbox" checked={e.reuse} onChange={(ev) => setE(e.id, { reuse: ev.target.checked })} />weiterverwenden</label>
      <button className="btn small danger" onClick={() => setRoom('Bestand entfernen', (x) => ({ ...x, existing: x.existing.filter((y) => y.id !== e.id) }))}>×</button>
    </div>)}
    <button className="btn" onClick={() => setRoom('Bestand hinzufügen', (x) => ({ ...x, existing: [...x.existing, { id: newId('ex'), label: 'Kühlschrank (vorhanden)', category: 'fridge', reuse: true }] }))}>＋ Vorhandenes Gerät</button>
  </div>;
}

// ------------------------------------------------------------------ Fotos & Scan-Assistent

function Photos({ p }: { p: Project }) {
  const [blobs, setBlobs] = useState<Record<string, Blob>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Record<string, string>>({});
  const voice = useStore((s) => s.settings.voiceHints);
  const photos = p.media.filter((m) => m.kind === 'photo' || m.kind === 'video' || m.kind === 'floorplan' || m.kind === 'sketch');
  useEffect(() => { void (async () => { const o: Record<string, Blob> = {}; for (const m of photos) { const b = await getMedia(p.id, m.id); if (b) o[m.id] = b; } setBlobs(o); })(); }, [p.id, photos.length]);

  const tasks = useMemo(() => scanTasks(p), [p]);
  useEffect(() => { if (voice && tasks[0]) speak(tasks[0]); }, [voice, tasks[0]]);

  const add = async (files: FileList | null, kind: 'photo' | 'video' | 'floorplan' | 'sketch', wallId?: string) => {
    for (const f of Array.from(files ?? [])) {
      if (f.size > 200 * 1024 * 1024) { toast(`${f.name} ist zu groß (max. 200 MB).`, 'error'); continue; }
      const isImg = f.type.startsWith('image/');
      if (!isImg && !f.type.startsWith('video/') && f.type !== 'application/pdf') { toast(`${f.name}: Dateityp nicht unterstützt.`, 'error'); continue; }
      const blob = isImg ? await resizeJpeg(f) : f;
      const id = newId('med');
      let note = '';
      if (isImg) { const q = await photoQuality(blob); note = q.ok ? '' : q.hints.join(' '); if (!q.ok) toast(q.hints[0], 'error'); }
      await putMedia(p.id, id, blob);
      update('Foto hinzufügen', (x) => ({ ...x, media: [...x.media, { id, kind, name: f.name, mime: blob.type || f.type, ref: id, sizeBytes: blob.size, createdAt: new Date().toISOString(), wallId, note: note || undefined }] }));
      live('photo', { wallId, name: f.name, quality: note || 'ok' });
    }
  };

  const analyze = async (id: string) => {
    const b = blobs[id];
    if (!b) return;
    setBusy(id);
    try {
      const r = await aiTurn({ system: 'Du analysierst Küchenfotos für eine Küchenplanung. Erfinde nichts.', messages: [{ role: 'user', content: ROOM_PHOTO_PROMPT, images: [{ mime: 'image/jpeg', base64: await blobToBase64(b) }] }], task: 'vision' }, 'photo-analysis', true);
      setAnalysis((a) => ({ ...a, [id]: r.text }));
      update('KI-Analyse speichern', (x) => ({ ...x, media: x.media.map((m) => m.id === id ? { ...m, note: `KI-Analyse (Schätzung): ${r.text.slice(0, 4000)}` } : m) }), { history: false });
    } catch (e) { toast((e as Error).message, 'error'); }
    setBusy(null);
  };

  return <div>
    <h3>Scan-Assistent</h3>
    {tasks.length ? <ol>{tasks.map((t) => <li key={t}>{t}</li>)}</ol> : <div className="notice ok">Alle für die Planung nötigen Aufnahmen und Maße sind vorhanden.</div>}
    <label className="check"><input type="checkbox" checked={voice} onChange={(e) => { import('../lib/store').then((s) => s.setSettings({ voiceHints: e.target.checked })); }} />Hinweise vorlesen</label>
    <div className="row" style={{ margin: '12px 0' }}>
      {p.room.walls.map((w) => <label key={w.id} className="btn" style={{ margin: 0 }}>📷 {w.name}<input type="file" accept="image/*" capture="environment" hidden multiple onChange={(e) => { void add(e.target.files, 'photo', w.id); e.target.value = ''; }} /></label>)}
      <label className="btn" style={{ margin: 0 }}>🎥 Video<input type="file" accept="video/*" capture="environment" hidden onChange={(e) => { void add(e.target.files, 'video'); e.target.value = ''; }} /></label>
      <label className="btn" style={{ margin: 0 }}>Grundriss/Skizze importieren<input type="file" accept="image/*,application/pdf" hidden onChange={(e) => { void add(e.target.files, 'floorplan'); e.target.value = ''; }} /></label>
    </div>
    <p className="help">Tipp: Jede Wand einmal vollständig von der gegenüberliegenden Seite fotografieren, dazu Nahaufnahmen von Anschlüssen (unter der Spüle, Herdanschlussdose). Aus Fotos werden keine millimetergenauen Maße abgeleitet – KI-Werte sind immer Schätzungen (gelb).</p>
    <div className="thumbs">{photos.map((m) => <figure key={m.id}>
      {m.mime.startsWith('image/') ? <ObjectUrl blob={blobs[m.id]} alt={m.name} /> : <div className="empty" style={{ padding: 20, aspectRatio: '1' }}>{m.kind === 'video' ? '🎥' : '📄'}</div>}
      <figcaption>{p.room.walls.find((w) => w.id === m.wallId)?.name ?? m.kind} · {m.name}</figcaption>
      {m.note && <small style={{ color: m.note.startsWith('KI') ? undefined : 'var(--warn)' }}>{m.note.startsWith('KI') ? 'KI-Analyse vorhanden' : m.note}</small>}
      <div className="row">{m.mime.startsWith('image/') && <button className="btn small" disabled={busy === m.id} onClick={() => analyze(m.id)}>{busy === m.id ? 'Analysiere …' : 'KI-Analyse'}</button>}
        <button className="btn small danger" onClick={() => update('Foto entfernen', (x) => ({ ...x, media: x.media.filter((y) => y.id !== m.id) }))}>×</button></div>
    </figure>)}</div>
    {Object.entries(analysis).map(([id, t]) => <div key={id} className="notice info" style={{ marginTop: 10, whiteSpace: 'pre-wrap' }}><b>KI-Analyse (nur Hinweise, keine Messung):</b>{'\n'}{t}</div>)}
  </div>;
}

/** Deterministischer Scan-Assistent: fordert gezielt nur fehlende Aufnahmen/Maße an. */
export function scanTasks(p: Project): string[] {
  const t: string[] = [];
  if (!p.room.walls.length) return ['Legen Sie zuerst die Wände an (Tab „Wände“).'];
  for (const w of p.room.walls) {
    if (!p.media.some((m) => m.wallId === w.id)) t.push(`Bitte fotografieren Sie ${w.name} vollständig von der gegenüberliegenden Seite.`);
    if (!isKnown(w.lengthMm)) t.push(`Bitte messen Sie die Länge von ${w.name} am Boden von Ecke zu Ecke.`);
    else if (!w.lengthMm.confirmed) t.push(`Bitte bestätigen Sie die Länge von ${w.name} (bisher ${w.lengthMm.status === 'sensor' ? 'sensorgestützt' : 'geschätzt'}).`);
  }
  if (!isKnown(p.room.heightMm)) t.push('Bitte bestätigen Sie die Raumhöhe.');
  if (!p.room.connections.some((c) => c.kind === 'water')) t.push('Bitte fotografieren Sie den Bereich unterhalb der Spüle – der Wasseranschluss ist noch nicht erfasst.');
  if (!p.room.connections.some((c) => c.kind === 'stove')) t.push('Bitte fotografieren Sie die Herdanschlussdose oder tragen Sie deren Position ein.');
  for (const o of p.room.openings) {
    if (!isKnown(o.offsetMm)) t.push(`Der Abstand zwischen ${o.kind === 'window' ? 'Fenster' : 'Tür'} und Wandecke ist noch unklar – bitte ausschließlich diese Strecke messen.`);
    if (o.kind === 'window' && !isKnown(o.sillMm)) t.push('Bitte messen Sie die Höhe der Fensterbank über dem Boden.');
  }
  return t.slice(0, 8);
}

// ------------------------------------------------------------------ Referenzmessung

function ReferenceTool({ p }: { p: Project }) {
  const [img, setImg] = useState<string | null>(null);
  const [pts, setPts] = useState<{ x: number; y: number }[]>([]);
  const [ref, setRef] = useState<string>(REFERENCE_OBJECTS[0].id);
  const [samePlane, setSamePlane] = useState(false);
  const [target, setTarget] = useState<string>(p.room.walls[0] ? `wall:${p.room.walls[0].id}` : '');
  const imgRef = useRef<HTMLImageElement>(null);
  const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  const result: Measurement | null = pts.length === 4 ? measureWithReference({ referenceRealMm: REFERENCE_OBJECTS.find((r) => r.id === ref)!.mm, referencePixels: d(pts[0], pts[1]), targetPixels: d(pts[2], pts[3]), samePlane, perspectiveCorrected: false }) : null;
  const apply = () => {
    if (!result || result.valueMm === null) return;
    if (target.startsWith('wall:')) {
      const id = target.slice(5);
      const w = p.room.walls.find((x) => x.id === id);
      if (w?.lengthMm.confirmed && !confirm('Diese Wand hat bereits ein bestätigtes Maß. Durch eine Schätzung ersetzen?')) return;
      setRoom('Referenzmessung', (x) => ({ ...x, walls: x.walls.map((y) => y.id === id ? { ...y, lengthMm: result } : y) }));
    } else if (target.startsWith('opening:')) {
      const id = target.slice(8);
      setRoom('Referenzmessung', (x) => ({ ...x, openings: x.openings.map((y) => y.id === id ? { ...y, widthMm: result } : y) }));
    }
    toast('Als Schätzung (gelb) übernommen – bitte vor einer Bestellung nachmessen.', 'ok');
    setPts([]);
  };
  return <div>
    <div className="notice warn">Ein Referenzobjekt ermöglicht nur eine <b>Schätzung</b> für Strecken in derselben Ebene (z. B. Fensterbreite, wenn das A4-Blatt flach an derselben Wand klebt). Für den ganzen Raum ist das nicht geeignet.</div>
    <div className="inline-fields">
      <div className="field"><label>Referenzobjekt</label><select value={ref} onChange={(e) => setRef(e.target.value)}>{REFERENCE_OBJECTS.map((r) => <option key={r.id} value={r.id}>{r.label} ({r.mm} mm)</option>)}</select></div>
      <div className="field"><label>Zielmaß</label><select value={target} onChange={(e) => setTarget(e.target.value)}>
        {p.room.walls.map((w) => <option key={w.id} value={`wall:${w.id}`}>Länge {w.name}</option>)}
        {p.room.openings.map((o) => <option key={o.id} value={`opening:${o.id}`}>Breite {o.kind === 'window' ? 'Fenster' : 'Tür'} ({p.room.walls.find((w) => w.id === o.wallId)?.name})</option>)}
      </select></div>
    </div>
    <label className="btn" style={{ margin: '0 0 10px' }}>Foto wählen<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setImg(URL.createObjectURL(f)); setPts([]); } }} /></label>
    {img && <>
      <p className="help">{['Tippen Sie auf den Anfang des Referenzobjekts.', 'Tippen Sie auf das Ende des Referenzobjekts.', 'Tippen Sie auf den Anfang der Zielstrecke.', 'Tippen Sie auf das Ende der Zielstrecke.', 'Fertig.'][pts.length]}</p>
      <div style={{ position: 'relative', display: 'inline-block', maxWidth: '100%' }}>
        <img ref={imgRef} src={img} alt="Messfoto" style={{ maxWidth: '100%', display: 'block', borderRadius: 8, cursor: 'crosshair' }} onClick={(e) => {
          if (pts.length >= 4) return;
          const r = (e.target as HTMLImageElement).getBoundingClientRect();
          const el = e.target as HTMLImageElement;
          setPts([...pts, { x: ((e.clientX - r.left) / r.width) * el.naturalWidth, y: ((e.clientY - r.top) / r.height) * el.naturalHeight }]);
        }} />
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} viewBox={`0 0 ${imgRef.current?.naturalWidth ?? 1} ${imgRef.current?.naturalHeight ?? 1}`}>
          {pts.map((q, i) => <circle key={i} cx={q.x} cy={q.y} r={(imgRef.current?.naturalWidth ?? 1000) / 120} fill={i < 2 ? '#f2b84b' : '#2b7bd6'} />)}
          {pts.length >= 2 && <line x1={pts[0].x} y1={pts[0].y} x2={pts[1].x} y2={pts[1].y} stroke="#f2b84b" strokeWidth={(imgRef.current?.naturalWidth ?? 1000) / 300} />}
          {pts.length >= 4 && <line x1={pts[2].x} y1={pts[2].y} x2={pts[3].x} y2={pts[3].y} stroke="#2b7bd6" strokeWidth={(imgRef.current?.naturalWidth ?? 1000) / 300} />}
        </svg>
      </div>
      <label className="check" style={{ marginTop: 8 }}><input type="checkbox" checked={samePlane} onChange={(e) => setSamePlane(e.target.checked)} />Referenzobjekt liegt flach in derselben Ebene wie die Zielstrecke und das Foto ist frontal aufgenommen</label>
      {result && <div className="notice info" style={{ marginTop: 8 }}>
        {result.valueMm === null ? result.source : <>Ergebnis: <b>{formatMm(result.valueMm)}</b> ± {result.uncertaintyMm} mm <MeasureChip m={result} /></>}
        <div className="row" style={{ marginTop: 6 }}><button className="btn small primary" disabled={result.valueMm === null} onClick={apply}>Als Schätzung übernehmen</button><button className="btn small" onClick={() => setPts([])}>Punkte neu setzen</button></div>
      </div>}
    </>}
  </div>;
}

// ------------------------------------------------------------------ Prüfen

function Review({ p }: { p: Project }) {
  const list = orderRelevantMeasures(p.room);
  const open = list.filter((x) => !isOrderReady(x.m));
  return <div>
    <p>Bestellrelevante Maße müssen <b>ausdrücklich bestätigt</b> sein. Sensor-, Foto- und KI-Werte genügen dafür nicht.</p>
    <div className={`notice ${open.length ? 'warn' : 'ok'}`}>{open.length ? `${open.length} von ${list.length} Maßen noch nicht bestätigt.` : 'Alle bestellrelevanten Maße sind bestätigt.'}</div>
    <div className="table-wrap"><table><thead><tr><th>Maß</th><th className="num">Wert</th><th>Status</th><th>Quelle</th></tr></thead><tbody>
      {list.map(({ label, m }, i) => <tr key={i}><td>{label}</td><td className="num">{formatMm(m.valueMm)}{m.uncertaintyMm && !m.confirmed ? ` ±${m.uncertaintyMm}` : ''}</td><td><MeasureChip m={m} /></td><td className="help">{m.source ?? '–'}</td></tr>)}
    </tbody></table></div>
    <p className="help">Zum Bestätigen tragen Sie den nachgemessenen Wert in den Tabs „Wände“, „Fenster & Türen“ bzw. „Hindernisse“ ein oder nutzen dort „Nachgemessen – bestätigen“.</p>
  </div>;
}

// ------------------------------------------------------------------ Geräteprüfung

function DeviceCheck() {
  const [caps, setCaps] = useState<Capability[] | null>(null);
  useEffect(() => { void detectCapabilities().then(setCaps); }, []);
  if (!caps) return <p>Prüfe Gerätefähigkeiten …</p>;
  return <div>
    <p>Welche Erfassungsverfahren dieses Gerät unterstützt:</p>
    <table><tbody>{caps.map((c) => <tr key={c.id}><td>{c.label}</td><td><span className={`chip ${c.available === true ? 'ok' : c.available === 'unknown' ? 'warn' : ''}`}>{c.available === true ? 'verfügbar' : c.available === 'unknown' ? 'unklar' : 'nicht verfügbar'}</span></td><td className="help">{c.note}</td></tr>)}</tbody></table>
  </div>;
}

export { detectedMeasure };
