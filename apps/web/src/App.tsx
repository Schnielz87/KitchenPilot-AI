import { useEffect } from 'react';
import { go, useRoute } from './router';
import { getState, newProject, openProject, redo, toast, undo, useStore } from './lib/store';
import { APP_VERSION, desktop, platform } from './lib/platform';
import { checkForUpdate } from './lib/update';
import { useAutoSync, useLiveSync } from './lib/live';
import { Dashboard } from './screens/Dashboard';
import { AssistantScreen } from './screens/Assistant';
import { Projects } from './screens/Projects';
import { RoomScreen } from './screens/Room';
import { WishesScreen } from './screens/Wishes';
import { PlanScreen } from './screens/Plan';
import { CheckScreen } from './screens/Check';
import { OffersScreen } from './screens/Offers';
import { CostsScreen } from './screens/Costs';
import { AdvisorScreen } from './screens/Advisor';
import { ExportScreen } from './screens/Export';
import { ConnectScreen } from './screens/Connect';
import { SettingsScreen } from './screens/Settings';
import { HelpScreen } from './screens/Help';
import { PasswordReset } from './screens/PasswordReset';

const NAV: { path: string; label: string; ico: string; needsProject?: boolean; section?: string }[] = [
  { path: '/', label: 'Planungsassistent', ico: '✎', needsProject: true },
  { path: '/uebersicht', label: 'Übersicht', ico: '◧' },
  { path: '/projekte', label: 'Projekte', ico: '▤' },
  { path: '/raum', label: 'Raum & Maße', ico: '⬚', needsProject: true, section: 'Planung' },
  { path: '/wuensche', label: 'Wünsche & Budget', ico: '♡', needsProject: true },
  { path: '/planung', label: 'Küchenplanung', ico: '▦', needsProject: true },
  { path: '/pruefung', label: 'Technische Prüfung', ico: '✓', needsProject: true },
  { path: '/angebote', label: 'Anbieter & Angebote', ico: '⇄', needsProject: true },
  { path: '/kosten', label: 'Kosten & Budget', ico: '€', needsProject: true },
  { path: '/berater', label: 'KI-Berater', ico: '✦', needsProject: true },
  { path: '/export', label: 'Export & Sicherung', ico: '⇩', needsProject: true },
  { path: '/koppeln', label: 'Geräte verbinden', ico: '⌁', section: 'Mehr' },
  { path: '/einstellungen', label: 'Einstellungen', ico: '⚙' },
  { path: '/hilfe', label: 'Hilfe & Handbuch', ico: '?' },
];
const MOBILE = ['/', '/planung', '/angebote', '/berater'];
const MOBILE_LABEL: Record<string, string> = { '/': 'Assistent', '/planung': 'Küche', '/angebote': 'Angebote', '/berater': 'KI-Berater' };

export function App() {
  const route = useRoute();
  const ready = useStore((s) => s.ready);
  const current = useStore((s) => s.current);
  const theme = useStore((s) => s.settings.theme);
  const t = useStore((s) => s.toast);
  useLiveSync();
  useAutoSync();

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', theme);
  }, [theme]);

  // Tastenkombinationen (vor allem Windows/Desktop)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
      else if (e.key === 'F11' && desktop) { e.preventDefault(); desktop.toggleFullscreen(); }
      else if (mod && /^[1-9]$/.test(e.key)) { const n = NAV[Number(e.key) - 1]; if (n) { e.preventDefault(); go(n.path); } }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Automatische Update-Prüfung beim Start (Android/Windows)
  useEffect(() => {
    if (!ready || platform() === 'web' || !getState().settings.autoUpdateCheck) return;
    void checkForUpdate().then((s) => { if (s.available && s.latest) toast(`Update verfügbar: Version ${s.latest.version} – unter Einstellungen → Updates.`, 'info'); });
  }, [ready]);

  // Erster Start: automatisch ein Projekt anlegen, damit alle Bereiche sofort funktionieren
  useEffect(() => {
    if (ready && !getState().current && !getState().projects.length) void newProject('Meine Küche');
  }, [ready]);

  /** Bereich öffnen – fehlt ein Projekt, wird es angelegt bzw. das zuletzt genutzte geöffnet (nie tote Knöpfe). */
  const open = async (path: string) => {
    const n = NAV.find((x) => x.path === path);
    if (n?.needsProject && !getState().current) {
      const last = getState().projects[0];
      if (last) await openProject(last.id); else await newProject('Meine Küche');
    }
    go(path);
  };

  if (!ready) return <div className="empty">KitchenPilot AI wird geladen …</div>;

  const screen = (() => {
    switch (route.path) {
      case '/uebersicht': return <Dashboard />;
      case '/projekte': return <Projects />;
      case '/koppeln': return <ConnectScreen params={route.params} />;
      case '/einstellungen': return <SettingsScreen />;
      case '/hilfe': return <HelpScreen />;
      case '/passwort': return <PasswordReset token={route.params.get('token') ?? ''} />;
    }
    if (!current) return <div className="empty">Projekt wird vorbereitet …</div>;
    switch (route.path) {
      case '/': return <AssistantScreen />;
      case '/raum': return <RoomScreen />;
      case '/wuensche': return <WishesScreen />;
      case '/planung': return <PlanScreen />;
      case '/pruefung': return <CheckScreen />;
      case '/angebote': return <OffersScreen />;
      case '/kosten': return <CostsScreen />;
      case '/berater': return <AdvisorScreen />;
      case '/export': return <ExportScreen />;
      default: return <AssistantScreen />;
    }
  })();

  return <div className="app">
    <nav className="sidebar" aria-label="Hauptnavigation">
      <div className="logo"><img src="./icon.svg" alt="" />KitchenPilot AI</div>
      {NAV.map((n) => <div key={n.path}>
        {n.section && <div className="nav-section">{n.section}</div>}
        <button className={`nav-item ${route.path === n.path ? 'active' : ''}`} onClick={() => open(n.path)}>
          <span className="ico" aria-hidden>{n.ico}</span>{n.label}
        </button>
      </div>)}
      <div className="grow" />
      {current && <div className="nav-section" style={{ textTransform: 'none', letterSpacing: 0 }}>Projekt: <b style={{ color: '#fff' }}>{current.name}</b></div>}
      <div className="nav-section" style={{ textTransform: 'none', letterSpacing: 0 }}>Version {APP_VERSION}</div>
    </nav>
    <main className="main">{screen}</main>
    <nav className="mobile-nav" aria-label="Navigation">
      {MOBILE.map((p) => { const n = NAV.find((x) => x.path === p)!; return <button key={p} className={route.path === p ? 'active' : ''} onClick={() => open(p)}><span className="ico" aria-hidden>{n.ico}</span>{MOBILE_LABEL[p]}</button>; })}
      <button className={!MOBILE.includes(route.path) ? 'active' : ''} onClick={() => go('/projekte')}><span className="ico">☰</span>Mehr</button>
    </nav>
    {t && <div className={`toast ${t.kind}`} role="status">{t.text}</div>}
  </div>;
}

export function MobileMore() {
  return <div className="grid">{NAV.map((n) => <button key={n.path} className="btn" onClick={() => go(n.path)}>{n.ico} {n.label}</button>)}</div>;
}
