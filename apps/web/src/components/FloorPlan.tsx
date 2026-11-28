/**
 * Interaktiver 2D-Grundriss. Arbeitet direkt auf der gemeinsamen Geometrie (core/geometry):
 * Was hier verschoben wird, ändert dieselben Moduldaten, die die 3D-Ansicht und die Prüfmaschine nutzen.
 */
import { useRef, useState } from 'react';
import {
  buildRoomGeometry, frontZone, layerOf, MEASURE_COLORS, mm, moduleFootprint, obbCorners, wallPoint, type Finding, type Module, type Room, type Variant, type Vec,
} from '@kitchenpilot/core';

const PAD = 600;
const LAYER_FILL: Record<string, string> = { base: '#c9d6e3', tall: '#6f86a0', wall: 'rgba(91,124,168,.35)', free: '#d8c8a8' };

export function FloorPlan({ room, variant, selected, onSelect, onMove, findings = [], showZones = true, height }: {
  room: Room; variant?: Variant; selected?: string | null; onSelect?: (id: string | null) => void;
  onMove?: (id: string, offsetMm: number) => void; findings?: Finding[]; showZones?: boolean; height?: number;
}) {
  const geo = buildRoomGeometry(room);
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ id: string; startOffset: number; startAlong: number } | null>(null);
  const [preview, setPreview] = useState<{ id: string; offset: number } | null>(null);
  if (!geo.frames.length) return <div className="plan-wrap" style={{ padding: 40, textAlign: 'center' }}>Noch keine Wände erfasst.</div>;
  const b = geo.bounds;
  const W = b.maxX - b.minX + 2 * PAD;
  const H = b.maxY - b.minY + 2 * PAD;
  const T = (q: Vec) => ({ x: q.x - b.minX + PAD, y: b.maxY - q.y + PAD });
  const poly = (pts: Vec[]) => pts.map(T).map((p) => `${p.x},${p.y}`).join(' ');
  const badIds = new Set(findings.filter((f) => f.severity === 'critical').flatMap((f) => f.moduleIds ?? []));
  const warnIds = new Set(findings.filter((f) => f.severity === 'warning').flatMap((f) => f.moduleIds ?? []));

  const toRoom = (e: React.PointerEvent): Vec | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const m = svg.getScreenCTM();
    if (!m) return null;
    const p = pt.matrixTransform(m.inverse());
    return { x: p.x + b.minX - PAD, y: b.maxY + PAD - p.y };
  };
  const along = (mod: Module, q: Vec) => {
    if (mod.placement.kind !== 'wall') return 0;
    const f = geo.frames.find((x) => x.wall.id === (mod.placement as { wallId: string }).wallId)!;
    return (q.x - f.start.x) * f.dir.x + (q.y - f.start.y) * f.dir.y;
  };

  const modules = [...(variant?.modules ?? [])].sort((a, c) => (layerOf(a) === 'wall' ? 1 : 0) - (layerOf(c) === 'wall' ? 1 : 0));
  const fontSize = Math.max(W, H) / 55;

  return <div className="plan-wrap">
    <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} style={height ? { maxHeight: height } : undefined} role="img" aria-label="Grundriss der Küche"
      onPointerMove={(e) => {
        if (!drag || !onMove) return;
        const q = toRoom(e); if (!q) return;
        const mod = variant?.modules.find((x) => x.id === drag.id); if (!mod) return;
        const off = Math.round((drag.startOffset + along(mod, q) - drag.startAlong) / 10) * 10;
        setPreview({ id: drag.id, offset: Math.max(0, off) });
      }}
      onPointerUp={() => { if (drag && preview && onMove) onMove(drag.id, preview.offset); setDrag(null); setPreview(null); }}
      onPointerLeave={() => { setDrag(null); setPreview(null); }}
      onClick={(e) => { if (e.target === svgRef.current) onSelect?.(null); }}>
      <polygon points={poly(geo.corners)} fill="var(--surface)" stroke="none" />
      {/* Unsichere Bereiche: Wände ohne bestätigtes Maß */}
      {geo.frames.map((f) => !f.wall.lengthMm.confirmed && f.length > 0 && <polygon key={`u${f.wall.id}`} points={poly([f.start, f.end, wallPoint(f, f.length, 400), wallPoint(f, 0, 400)])} fill={MEASURE_COLORS[f.wall.lengthMm.status].color} opacity={0.12} />)}
      {geo.frames.map((f) => {
        const a = T(f.start); const e = T(f.end);
        const color = MEASURE_COLORS[f.wall.lengthMm.status].color;
        const mid = T(wallPoint(f, f.length / 2, -260));
        return <g key={f.wall.id}>
          <line x1={a.x} y1={a.y} x2={e.x} y2={e.y} stroke="var(--text)" strokeWidth={60} strokeLinecap="square" strokeDasharray={f.wall.lengthMm.confirmed ? undefined : '120 80'} />
          <text x={mid.x} y={mid.y} fontSize={fontSize} textAnchor="middle" dominantBaseline="middle" fill={color} fontWeight={700}>
            {f.wall.name}: {f.wall.lengthMm.valueMm === null ? '?' : `${f.wall.lengthMm.valueMm} mm`}
          </text>
        </g>;
      })}
      {room.openings.map((o) => {
        const f = geo.frames.find((x) => x.wall.id === o.wallId); if (!f) return null;
        const off = mm(o.offsetMm, 0); const w = mm(o.widthMm, 0);
        const a = T(wallPoint(f, off)); const e = T(wallPoint(f, off + w));
        const swing = o.kind === 'door' && o.swingInward !== false;
        const hingeAtStart = o.hinge !== 'right';
        const h = T(wallPoint(f, hingeAtStart ? off : off + w));
        const leaf = T(wallPoint(f, hingeAtStart ? off : off + w, w));
        return <g key={o.id}>
          <line x1={a.x} y1={a.y} x2={e.x} y2={e.y} stroke={o.kind === 'window' ? '#5aa7e8' : '#d9893b'} strokeWidth={90} />
          {swing && <><line x1={h.x} y1={h.y} x2={leaf.x} y2={leaf.y} stroke="#d9893b" strokeWidth={14} />
            <path d={`M ${leaf.x} ${leaf.y} A ${w} ${w} 0 0 ${hingeAtStart ? 0 : 1} ${hingeAtStart ? e.x : a.x} ${hingeAtStart ? e.y : a.y}`} fill="none" stroke="#d9893b" strokeWidth={10} strokeDasharray="40 30" /></>}
        </g>;
      })}
      {room.obstacles.map((ob) => {
        const f = geo.frames.find((x) => x.wall.id === ob.wallId); if (!f) return null;
        const off = mm(ob.offsetMm, 0); const w = mm(ob.widthMm, 0); const d = mm(ob.depthMm, 100);
        return <polygon key={ob.id} points={poly([wallPoint(f, off), wallPoint(f, off + w), wallPoint(f, off + w, d), wallPoint(f, off, d)])} fill={ob.kind === 'radiator' ? '#e57373' : '#9e9e9e'} opacity={0.8}><title>{ob.label ?? ob.kind}</title></polygon>;
      })}
      {modules.map((m) => {
        const mm2 = preview?.id === m.id && m.placement.kind === 'wall' ? { ...m, placement: { ...m.placement, offsetMm: preview.offset } } : m;
        const fp = moduleFootprint(geo, mm2); if (!fp) return null;
        const layer = layerOf(m);
        const sel = selected === m.id;
        const stroke = badIds.has(m.id) ? 'var(--bad)' : warnIds.has(m.id) ? 'var(--warn)' : sel ? 'var(--focus)' : '#4b5d70';
        const c = obbCorners(fp);
        const center = T({ x: (c[0].x + c[2].x) / 2, y: (c[0].y + c[2].y) / 2 });
        const zone = sel && showZones && m.front.kind !== 'none' ? frontZone(fp, m.type === 'dishwasher' ? 600 : m.front.kind === 'drawer' ? 520 : Math.min(600, m.widthMm / (m.front.count ?? 1))) : null;
        return <g key={m.id} style={{ cursor: onMove && m.placement.kind === 'wall' && !m.locked ? 'grab' : 'pointer' }}
          onPointerDown={(e) => {
            e.stopPropagation(); onSelect?.(m.id);
            if (onMove && m.placement.kind === 'wall' && !m.locked) { const q = toRoom(e); if (q) { (e.target as Element).setPointerCapture?.(e.pointerId); setDrag({ id: m.id, startOffset: m.placement.offsetMm, startAlong: along(m, q) }); } }
          }}>
          {zone && <polygon points={poly(obbCorners(zone))} fill="var(--focus)" opacity={0.12} stroke="var(--focus)" strokeDasharray="30 20" strokeWidth={8} />}
          <polygon points={poly(c)} fill={m.type === 'filler' ? '#e0e0e0' : LAYER_FILL[layer]} stroke={stroke} strokeWidth={sel || badIds.has(m.id) ? 30 : 10} strokeDasharray={layer === 'wall' ? '40 25' : undefined} />
          {layer !== 'wall' && m.widthMm >= 300 && <text x={center.x} y={center.y} fontSize={fontSize * 0.7} textAnchor="middle" dominantBaseline="middle" fill="#1d2a38" pointerEvents="none">{shortLabel(m)}</text>}
          <title>{`${m.label} – ${m.widthMm} mm${m.locked ? ' (gesperrt)' : ''}`}</title>
        </g>;
      })}
      {room.connections.map((c) => {
        const f = geo.frames.find((x) => x.wall.id === c.wallId); if (!f) return null;
        const p = T(wallPoint(f, mm(c.offsetMm, 0), 80));
        const col = { water: '#1e88e5', drain: '#5d4037', socket: '#fbc02d', stove: '#e53935', vent: '#7cb342', gas: '#ff7043', light: '#ffee58' }[c.kind];
        return <g key={c.id}><circle cx={p.x} cy={p.y} r={70} fill={col} stroke="#fff" strokeWidth={14} strokeDasharray={c.visibility === 'assumed' ? '20 14' : undefined} /><title>{`${c.kind}${c.visibility === 'assumed' ? ' (vermutet)' : ''}`}</title></g>;
      })}
    </svg>
  </div>;
}

function shortLabel(m: Module): string {
  const map: Partial<Record<Module['type'], string>> = { 'base-sink': 'Spüle', dishwasher: 'GS', 'base-oven': 'Herd', 'base-cooktop': 'Kochfeld', 'tall-fridge': 'Kühl', 'tall-oven': 'Ofen', 'base-corner': 'Ecke', 'base-drawer': 'Ausz.', base: 'US', island: 'Insel', tall: 'HS', 'tall-pantry': 'Vorrat', filler: '' };
  return map[m.type] ?? '';
}

export function PlanLegend() {
  return <div className="legend">
    <span><i className="dot" style={{ background: '#c9d6e3' }} />Unterschrank</span>
    <span><i className="dot" style={{ background: '#6f86a0' }} />Hochschrank</span>
    <span><i className="dot" style={{ background: 'rgba(91,124,168,.5)' }} />Hängeschrank</span>
    <span><i className="dot" style={{ background: '#5aa7e8' }} />Fenster</span>
    <span><i className="dot" style={{ background: '#d9893b' }} />Tür</span>
    <span><i className="dot" style={{ background: '#1e88e5' }} />Wasser</span>
    <span><i className="dot" style={{ background: '#e53935' }} />Herdanschluss</span>
    <span>gestrichelte Wand = Maß nicht bestätigt</span>
  </div>;
}
