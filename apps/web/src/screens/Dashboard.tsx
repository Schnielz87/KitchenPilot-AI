import { dashboard, formatEuro } from '@kitchenpilot/core';
import { go } from '../router';
import { newProject, useStore } from '../lib/store';
import { STEPS } from '../components/Steps';
import { aiAvailableHint } from '../lib/ai';
import { AiSetupCard } from '../components/AiSetup';
import { PLATFORM_LABEL, platform } from '../lib/platform';

export function Dashboard() {
  const p = useStore((s) => s.current);
  const sync = useStore((s) => (s.current ? s.sync[s.current.id] : undefined));
  const projects = useStore((s) => s.projects);
  const ready = useStore((s) => s.settings.aiMode !== 'off' && !!s.settings.aiModels.complex);
  const d = p ? dashboard(p) : null;
  const resume = p ? STEPS.find(([k]) => k === p.steps.current) : undefined;
  const syncLabel = !sync || sync.state === 'local' ? 'nur auf diesem Gerät' : { synced: 'vollständig', pending: 'Änderungen ausstehend', conflict: 'Konflikt gesichert', error: 'Fehler', offline: 'offline' }[sync.state];

  return <>
    <div className="topbar"><h1>{p ? p.name : 'KitchenPilot AI'}</h1><span className="chip">{PLATFORM_LABEL[platform()]}</span><span className={`chip ${ready ? 'ok' : 'warn'}`}>{aiAvailableHint()}</span></div>
    {!ready && <div style={{ marginBottom: 16 }}>
      <AiSetupCard compact />
    </div>}
    {p?.demo && <div className="demo-banner">Dieses Projekt enthält ausdrücklich gekennzeichnete DEMODATEN.</div>}
    <div className="grid" style={{ marginBottom: 16 }}>
      <button className="btn accent" style={{ minHeight: 64 }} onClick={async () => { if (!p) await newProject('Meine Küche'); go('/raum?tab=fotos'); }}>📷 Meine Küche erfassen</button>
      <button className="btn primary" style={{ minHeight: 64 }} onClick={async () => { await newProject(`Küche ${new Date().toLocaleDateString('de-DE')}`); go('/raum'); }}>＋ Neue Küche planen</button>
      <button className="btn" style={{ minHeight: 64 }} onClick={() => go(p ? '/angebote?tab=pruefen' : '/projekte')}>🧾 Bestehendes Angebot prüfen</button>
      <button className="btn" style={{ minHeight: 64 }} onClick={() => go('/projekte')}>▤ Gespeichertes Projekt öffnen ({projects.length})</button>
      <button className="btn" style={{ minHeight: 64 }} onClick={() => go('/koppeln')}>⌁ Am PC weiterplanen</button>
      <button className="btn" style={{ minHeight: 64 }} onClick={() => go(p ? '/angebote?tab=recherche' : '/projekte')}>↻ Preise aktualisieren</button>
    </div>
    {p && d && <>
      {resume && <div className="notice info row"><span>Sie waren zuletzt bei <b>{resume[1]}</b>.</span><span className="spacer" /><button className="btn small primary" onClick={() => go(resume[2])}>Hier weitermachen</button></div>}
      <div className="grid">
        <div className="card kpi"><span className="l">Raumvermessung</span><span className="v">{d.measurePercent} %</span><div className="bar"><i style={{ width: `${d.measurePercent}%` }} /></div><small>{d.measuresMissing} Maß(e) fehlen</small></div>
        <div className="card kpi"><span className="l">Maßbestätigung</span><span className="v">{d.measuresUnconfirmed === 0 ? 'vollständig' : `${d.measuresUnconfirmed} offen`}</span><small>bestellrelevante Maße</small></div>
        <div className="card kpi"><span className="l">Küchenplanung</span><span className="v">{d.variants} Variante(n)</span></div>
        <div className="card kpi"><span className="l">Händlerrecherche</span><span className="v">{d.providersEvaluated} von {d.providersSelected}</span><small>Anbietern mit Daten ausgewertet</small></div>
        <div className="card kpi"><span className="l">Budget</span><span className="v">{formatEuro(d.budgetCents)}</span></div>
        <div className="card kpi"><span className="l">Bestes vollständiges Angebot</span><span className="v">{d.bestCompleteOfferCents === null ? '–' : formatEuro(d.bestCompleteOfferCents)}</span><small>{d.bestCompleteOfferCents === null ? 'noch kein vollständiges Angebot' : ''}</small></div>
        <div className="card kpi"><span className="l">Technische Prüfung</span><span className="v">{d.openChecks === null ? '–' : d.openChecks === 0 ? 'bestanden' : `${d.openChecks} offen`}</span><small>{d.orderReady ? 'bestellbereit' : 'noch nicht bestellbereit'}</small></div>
        <div className="card kpi"><span className="l">Synchronisierung</span><span className="v" style={{ fontSize: '1.1rem' }}>{syncLabel}</span></div>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <h2>Ihre nächsten Schritte</h2>
        {d.nextSteps.length ? <ol>{d.nextSteps.map((s) => <li key={s}>{s}</li>)}</ol> : <p>Alles Wichtige ist erledigt. Exportieren Sie Ihre Planung oder fragen Sie Angebote an.</p>}
      </div>
    </>}
    {!p && <div className="card"><h2>So funktioniert es</h2><ol>
      <li>Küche erfassen: Fotos aufnehmen und Maße eintragen – jedes Maß wird farblich nach Zuverlässigkeit markiert.</li>
      <li>Wünsche und Budget angeben.</li>
      <li>KitchenPilot erzeugt drei technisch geprüfte Küchenvarianten in 2D und 3D.</li>
      <li>Kosten vergleichen, Budget optimieren, Angebote einholen und als Excel/PDF exportieren.</li>
    </ol><p className="muted">Alle Daten bleiben auf diesem Gerät, bis Sie sich anmelden und die Synchronisierung nutzen.</p></div>}
  </>;
}
