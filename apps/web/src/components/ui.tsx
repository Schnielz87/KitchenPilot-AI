import { useEffect, useRef, useState, type ReactNode } from 'react';
import { confirmMeasure, formatEuro, manualMeasure, MEASURE_COLORS, type Measurement, type MeasureStatus, type Severity } from '@kitchenpilot/core';

export function MeasureChip({ m }: { m: Measurement }) {
  const cls: Record<MeasureStatus, string> = { confirmed: 'ok', sensor: 'sensor', estimated: 'warn', unknown: 'bad' };
  return <span className={`chip ${cls[m.status]}`} title={[m.source, m.uncertaintyMm ? `±${m.uncertaintyMm} mm` : '', m.measuredAt?.slice(0, 16).replace('T', ' ')].filter(Boolean).join(' · ')}>
    <span className="dot" style={{ background: MEASURE_COLORS[m.status].color }} />{MEASURE_COLORS[m.status].label}
  </span>;
}

/** Maßeingabe mit Vertrauensstatus. Eingabe = manuell gemessen = bestätigt; Schätzungen können bestätigt werden. */
export function MeasureField({ label, m, onChange, hint }: { label: string; m: Measurement; onChange: (m: Measurement) => void; hint?: string }) {
  const [txt, setTxt] = useState(m.valueMm === null ? '' : String(m.valueMm));
  useEffect(() => { setTxt(m.valueMm === null ? '' : String(m.valueMm)); }, [m.valueMm]);
  const commit = () => {
    const t = txt.trim().replace(',', '.');
    if (t === '' ) return;
    const v = Number(t);
    if (!Number.isFinite(v) || v < 0 || v > 50000) { setTxt(m.valueMm === null ? '' : String(m.valueMm)); return; }
    if (v === m.valueMm) return;
    onChange(manualMeasure(v));
  };
  return <div className="field">
    <label>{label}</label>
    <div className="row" style={{ flexWrap: 'nowrap' }}>
      <input inputMode="numeric" value={txt} placeholder="mm" onChange={(e) => setTxt(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} aria-label={`${label} in Millimetern`} style={{ maxWidth: 130 }} />
      <span className="muted">mm</span>
    </div>
    <div className="row" style={{ marginTop: 4 }}>
      <MeasureChip m={m} />
      {!m.confirmed && m.valueMm !== null && <button className="btn small" onClick={() => onChange(confirmMeasure(m))} title="Nur bestätigen, wenn Sie den Wert selbst nachgemessen haben">Nachgemessen – bestätigen</button>}
    </div>
    {hint && <div className="help">{hint}</div>}
  </div>;
}

export function SeverityChip({ s }: { s: Severity }) {
  const map: Record<Severity, [string, string]> = { critical: ['bad', 'Kritisch'], warning: ['warn', 'Warnung'], missing: ['warn', 'Fehlt'], info: ['info', 'Hinweis'], ok: ['ok', 'OK'] };
  return <span className={`chip ${map[s][0]}`}>{map[s][1]}</span>;
}

export const Euro = ({ c }: { c: number | null | undefined }) => <span className="num">{formatEuro(c)}</span>;

export function Kpi({ v, l, sub }: { v: ReactNode; l: string; sub?: ReactNode }) {
  return <div className="card kpi"><span className="l">{l}</span><span className="v">{v}</span>{sub && <small>{sub}</small>}</div>;
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return <div className="tabs" role="tablist">{items.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} className={`tab ${value === k ? 'active' : ''}`} onClick={() => onChange(k)}>{l}</button>)}</div>;
}

export function Empty({ children }: { children: ReactNode }) { return <div className="empty">{children}</div>; }

export function useInterval(fn: () => void, ms: number | null) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => { if (ms === null) return; const t = setInterval(() => ref.current(), ms); return () => clearInterval(t); }, [ms]);
}

export function Confirm({ text, onYes, children, className = 'btn' }: { text: string; onYes: () => void; children: ReactNode; className?: string }) {
  return <button className={className} onClick={() => { if (window.confirm(text)) onYes(); }}>{children}</button>;
}

export function ObjectUrl({ blob, alt }: { blob?: Blob; alt: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => { if (!blob) return; const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  return url ? <img src={url} alt={alt} /> : <div style={{ aspectRatio: '1', background: 'var(--surface-2)', borderRadius: 8 }} />;
}
