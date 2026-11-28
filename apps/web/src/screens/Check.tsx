import { activeVariant, checkVariant } from '@kitchenpilot/core';
import { FloorPlan, PlanLegend } from '../components/FloorPlan';
import { StepBar } from '../components/Steps';
import { SeverityChip } from '../components/ui';
import { update, useStore } from '../lib/store';
import { go } from '../router';

export function CheckScreen() {
  const p = useStore((s) => s.current)!;
  const v = activeVariant(p);
  if (!v) return <><div className="topbar"><h1>Technische Prüfung</h1></div><StepBar current="check" /><div className="card empty">Noch keine Variante. <button className="btn" onClick={() => go('/planung')}>Zur Planung</button></div></>;
  const r = checkVariant(p, v);
  const groups = [['critical', 'Kritische Fehler (verhindern die Freigabe)'], ['missing', 'Fehlende Informationen'], ['warning', 'Warnungen'], ['info', 'Hinweise']] as const;
  return <>
    <div className="topbar"><h1>Technische Prüfung</h1>
      <select value={v.id} onChange={(e) => update('Variante wählen', (q) => ({ ...q, activeVariantId: e.target.value }), { history: false })} style={{ maxWidth: 360 }}>{p.variants.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
    <StepBar current="check" />
    <div className={`notice ${r.orderReady ? 'ok' : r.technicallyValid ? 'warn' : 'bad'}`}>
      <b>{r.orderReady ? 'Bestellbereit.' : r.technicallyValid ? 'Technisch plausibel, aber noch nicht bestellbereit.' : 'Nicht freigegeben: kritische Fehler vorhanden.'}</b>{' '}
      Geprüft am {new Date(r.checkedAt).toLocaleString('de-DE')}. Die Prüfung ist deterministisch und unabhängig von der KI.
    </div>
    <div className="grid-2">
      <div className="card">
        {groups.map(([sev, title]) => { const fs = r.findings.filter((f) => f.severity === sev); return fs.length ? <div key={sev} style={{ marginBottom: 14 }}>
          <h3>{title} ({fs.length})</h3>
          <ul style={{ paddingLeft: 18 }}>{fs.map((f, i) => <li key={i} style={{ marginBottom: 6 }}><SeverityChip s={f.severity} /> {f.message}{f.professional && <span className="chip warn" style={{ marginLeft: 6 }}>Fachbetrieb</span>}{f.suggestion && <div className="help">Lösung: {f.suggestion}</div>}</li>)}</ul>
        </div> : null; })}
        <h3>Erfolgreich geprüft ({r.passed.length})</h3>
        <ul style={{ paddingLeft: 18 }}>{r.passed.map((x) => <li key={x}>✓ {x}</li>)}</ul>
        <p className="help">Elektrische, sanitäre und bauliche Änderungen müssen durch einen Fachbetrieb geprüft und ausgeführt werden. Herstellerangaben zu Einbaumaßen werden nur geprüft, wenn sie in den Produktdaten vorliegen.</p>
      </div>
      <div className="card"><FloorPlan room={p.room} variant={v} findings={r.findings} /><PlanLegend /><p className="help">Rot umrandet: kritisch · Orange: Warnung</p></div>
    </div>
  </>;
}
