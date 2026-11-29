import { useEffect, useState } from 'react';
import { DEFAULT_MODELS, monthlySpend, type UsageEntry } from '@kitchenpilot/core';
import { Tabs } from '../components/ui';
import { QrCode } from '../components/Qr';
import { api, login, logout, register } from '../lib/api';
import { aiTurn, usageLog } from '../lib/ai';
import { AiSetupCard } from '../components/AiSetup';
import { APP_VERSION, platform, PLATFORM_LABEL } from '../lib/platform';
import { checkForUpdate, installAndroid, installWindows, type UpdateStatus } from '../lib/update';
import { setSettings, toast, useStore, getState } from '../lib/store';
import { clear } from 'idb-keyval';

type Tab = 'konto' | 'ki' | 'updates' | 'darstellung' | 'datenschutz';

export function SettingsScreen() {
  const [tab, setTab] = useState<Tab>('ki');
  return <>
    <div className="topbar"><h1>Einstellungen</h1></div>
    <div className="card">
      <Tabs value={tab} onChange={setTab} items={[['ki', 'KI-Verbindung'], ['konto', 'Konto & Geräte'], ['updates', 'Updates'], ['darstellung', 'Darstellung'], ['datenschutz', 'Datenschutz & Daten']]} />
      {tab === 'konto' && <Account />}
      {tab === 'ki' && <AiSettings />}
      {tab === 'updates' && <Updates />}
      {tab === 'darstellung' && <Appearance />}
      {tab === 'datenschutz' && <Privacy />}
    </div>
  </>;
}

function Account() {
  const s = useStore((x) => x.settings);
  const auth = useStore((x) => x.auth);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [totp, setTotp] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const [sessions, setSessions] = useState<{ id: string; kind: string; deviceName: string | null; lastSeen: string; current: boolean }[] | null>(null);
  const [twofa, setTwofa] = useState<{ secret: string; otpauth: string } | null>(null);
  const [code, setCode] = useState('');
  const doLogin = async (fn: () => Promise<void>) => { try { await fn(); toast('Angemeldet.', 'ok'); setPw(''); } catch (e) { const b = (e as { body?: { totpRequired?: boolean } }).body; if (b?.totpRequired) setNeedTotp(true); toast((e as Error).message, 'error'); } };
  return <div className="grid-2">
    <div>
      <h3>Server</h3>
      <div className="field"><label>Adresse des KitchenPilot-Servers</label><input value={s.serverUrl} onChange={(e) => setSettings({ serverUrl: e.target.value.trim() })} placeholder="https://kitchenpilot.example.de" />
        <small>Ohne Server arbeitet die App vollständig lokal auf diesem Gerät. Für Konto, Synchronisierung, Geräteverbindung und KI über den Server wird ein Server benötigt (siehe Handbuch „Server einrichten“).</small></div>
      <button className="btn small" disabled={!s.serverUrl} onClick={async () => { try { const r = await api<{ schema: number }>('GET', '/api/health', undefined, { token: null }); toast(`Server erreichbar (Schema ${r.schema}).`, 'ok'); } catch (e) { toast((e as Error).message, 'error'); } }}>Verbindung testen</button>
      <h3 style={{ marginTop: 16 }}>Konto</h3>
      {auth.token ? <div>
        <p>{auth.kind === 'device' ? <>Gekoppeltes Gerät (Zugriff nur auf ein Projekt).</> : <>Angemeldet als <b>{auth.email}</b>.</>}</p>
        <button className="btn" onClick={() => logout()}>Abmelden</button>
      </div> : <div>
        <div className="field"><label>E-Mail</label><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label>Passwort</label><input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        {needTotp && <div className="field"><label>Code aus der Authenticator-App</label><input inputMode="numeric" value={totp} onChange={(e) => setTotp(e.target.value)} /></div>}
        <div className="row"><button className="btn primary" disabled={!s.serverUrl} onClick={() => doLogin(() => login(email, pw, totp || undefined))}>Anmelden</button>
          <button className="btn" disabled={!s.serverUrl} onClick={() => doLogin(() => register(email, pw))}>Konto erstellen</button>
          <button className="btn ghost small" disabled={!email} onClick={async () => { try { await api('POST', '/api/auth/password/forgot', { email }, { token: null }); toast('Falls ein Konto existiert, wurde eine E-Mail versendet.', 'ok'); } catch (e) { toast((e as Error).message, 'error'); } }}>Passwort vergessen?</button></div>
        <p className="help">Google- und Apple-Anmeldung sind vorbereitet, aber noch nicht aktiv (benötigt eigene OAuth-Zugangsdaten des Betreibers).</p>
      </div>}
    </div>
    {auth.token && auth.kind === 'login' && <div>
      <h3>Angemeldete Geräte</h3>
      <button className="btn small" onClick={async () => { try { setSessions(await api('GET', '/api/sessions')); } catch (e) { toast((e as Error).message, 'error'); } }}>Geräte anzeigen</button>
      {sessions && <table style={{ marginTop: 8 }}><tbody>{sessions.map((x) => <tr key={x.id}><td>{x.deviceName ?? '–'} {x.current && <span className="chip ok">dieses Gerät</span>}<div className="help">{x.kind === 'device' ? 'gekoppelt (ein Projekt)' : 'Anmeldung'} · zuletzt {new Date(x.lastSeen).toLocaleString('de-DE')}</div></td>
        <td className="num">{!x.current && <button className="btn small danger" onClick={async () => { await api('DELETE', `/api/sessions/${x.id}`); setSessions(sessions.filter((y) => y.id !== x.id)); toast('Gerät getrennt.', 'ok'); }}>Trennen</button>}</td></tr>)}</tbody></table>}
      <h3 style={{ marginTop: 16 }}>Zwei-Faktor-Anmeldung (optional)</h3>
      {!twofa ? <button className="btn small" onClick={async () => { try { setTwofa(await api('POST', '/api/auth/2fa/setup', {})); } catch (e) { toast((e as Error).message, 'error'); } }}>Einrichten</button>
        : <div><QrCode text={twofa.otpauth} size={180} /><p className="help">Mit einer Authenticator-App scannen oder Schlüssel eingeben: <code>{twofa.secret}</code></p>
          <div className="row"><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-stelliger Code" style={{ maxWidth: 160 }} /><button className="btn small primary" onClick={async () => { try { await api('POST', '/api/auth/2fa/enable', { code }); toast('Zwei-Faktor-Anmeldung aktiv.', 'ok'); setTwofa(null); } catch (e) { toast((e as Error).message, 'error'); } }}>Aktivieren</button></div></div>}
    </div>}
  </div>;
}

function AiSettings() {
  return <div>
    <AiSetupCard />
    <details className="card" style={{ marginTop: 16 }}><summary><b>Erweitert</b> <small className="muted">– Server, Verbrauch, lokale Modelle (normalerweise nicht nötig)</small></summary>
      <AiAdvanced />
    </details>
  </div>;
}

function AiAdvanced() {
  const s = useStore((x) => x.settings);
  const auth = useStore((x) => x.auth);
  const [key, setKey] = useState('');
  const [usage, setUsage] = useState<UsageEntry[]>([]);
  const [testing, setTesting] = useState(false);
  const [serverStatus, setServerStatus] = useState<{ monthSpendUsd: number; monthlyLimitUsd: number; keyStorage: boolean } | null>(null);
  useEffect(() => { void usageLog().then(setUsage); }, []);
  useEffect(() => { if (s.aiMode === 'server' && auth.token) void api('GET', '/api/ai/status').then((r) => setServerStatus(r as typeof serverStatus)).catch(() => setServerStatus(null)); }, [s.aiMode, auth.token]);
  const keyProvider = s.aiProvider === 'anthropic' || s.aiProvider === 'openai';
  return <div style={{ marginTop: 12 }}>
    {keyProvider && <label className="check"><input type="checkbox" checked={s.aiMode === 'server'} onChange={(e) => setSettings({ aiMode: e.target.checked ? 'server' : 'device' })} />KI über den KitchenPilot-Server nutzen (Schlüssel liegt dann verschlüsselt auf dem Server)</label>}
    {s.aiMode === 'server' && keyProvider && (!auth.token ? <p className="help">Dafür bitte unter „Konto & Geräte“ anmelden.</p> : <>
      {serverStatus && <p>Verbrauch diesen Monat: <b>{serverStatus.monthSpendUsd.toFixed(2)} USD</b>{serverStatus.monthlyLimitUsd ? ` von ${serverStatus.monthlyLimitUsd} USD` : ''}</p>}
      <div className="row"><input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Schlüssel für den Server" style={{ maxWidth: 300 }} />
        <button className="btn" disabled={key.length < 20} onClick={async () => { try { await api('PUT', '/api/ai/key', { provider: s.aiProvider, apiKey: key }); setKey(''); toast('Schlüssel verschlüsselt auf dem Server gespeichert.', 'ok'); } catch (e) { toast((e as Error).message, 'error'); } }}>Auf Server speichern</button></div>
    </>)}
    {keyProvider && <div className="field" style={{ marginTop: 10 }}><label>Monatliches Ausgabenlimit (USD, 0 = ohne)</label><input type="number" min={0} value={s.aiMonthlyLimitUsd} onChange={(e) => setSettings({ aiMonthlyLimitUsd: Number(e.target.value) })} style={{ maxWidth: 160 }} /></div>}
    <label className="check" style={{ marginTop: 10 }}><input type="checkbox" checked={s.aiProvider === 'openai-compatible'} onChange={(e) => setSettings(e.target.checked ? { aiProvider: 'openai-compatible', aiMode: 'device', aiModels: DEFAULT_MODELS['openai-compatible'] } : { aiProvider: 'chatgpt', aiModels: { simple: '', complex: '', vision: '' } })} />Lokales oder OpenAI-kompatibles Modell (z. B. Ollama)</label>
    {s.aiProvider === 'openai-compatible' && <div className="inline-fields"><div className="field"><label>Adresse</label><input value={s.aiBaseUrl} onChange={(e) => setSettings({ aiBaseUrl: e.target.value })} placeholder="http://localhost:11434/v1" /></div>
      <div className="field"><label>Modell</label><input value={s.aiModels.complex} onChange={(e) => setSettings({ aiModels: { simple: e.target.value, complex: e.target.value, vision: e.target.value } })} /></div></div>}
    <div className="row" style={{ marginTop: 10 }}><button className="btn small" disabled={testing || s.aiMode === 'off'} onClick={async () => {
      setTesting(true);
      try { const r = await aiTurn({ system: 'Antworte nur mit OK.', messages: [{ role: 'user', content: 'Test' }], task: 'simple', maxTokens: 256 }, 'test'); toast(`Verbindung erfolgreich (${r.model}).`, 'ok'); } catch (e) { toast((e as Error).message, 'error'); }
      setTesting(false);
    }}>{testing ? 'Teste …' : 'Verbindung prüfen'}</button>
      <span className="help">Aufrufe auf diesem Gerät: {usage.length} · diesen Monat {monthlySpend(usage).toFixed(2)} USD{s.aiProvider === 'chatgpt' ? ' (ChatGPT-Abo: keine API-Kosten)' : ''}</span></div>
  </div>;
}

function Updates() {
  const s = useStore((x) => x.settings);
  const [st, setSt] = useState<UpdateStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState<number | null>(null);
  const p = platform();
  return <div>
    <table><tbody>
      <tr><td>Installierte Version</td><td><b>{APP_VERSION}</b> ({PLATFORM_LABEL[p]})</td></tr>
      <tr><td>Neueste verfügbare Version</td><td>{st?.latest ? `${st.latest.version} vom ${new Date(st.latest.publishedAt).toLocaleDateString('de-DE')}` : '–'}</td></tr>
      <tr><td>Update verfügbar</td><td>{st ? (st.available ? <span className="chip ok">ja</span> : 'nein') : '–'}</td></tr>
      <tr><td>Letzte Prüfung</td><td>{s.lastUpdateCheck ? new Date(s.lastUpdateCheck).toLocaleString('de-DE') : 'noch nie'}</td></tr>
      <tr><td>Update-Kanal</td><td><select value={s.updateChannel} onChange={(e) => setSettings({ updateChannel: e.target.value as typeof s.updateChannel })} style={{ maxWidth: 220 }}><option value="stable">Stabil</option><option value="beta">Beta</option><option value="alpha">Alpha</option><option value="dev">Entwicklung</option></select></td></tr>
      <tr><td>Beim Start prüfen</td><td><input type="checkbox" checked={s.autoUpdateCheck} onChange={(e) => setSettings({ autoUpdateCheck: e.target.checked })} /></td></tr>
    </tbody></table>
    {st?.error && <div className="notice bad">{st.error}</div>}
    <div className="row" style={{ marginTop: 10 }}>
      <button className="btn" disabled={busy} onClick={async () => { setBusy(true); setSt(await checkForUpdate()); setBusy(false); }}>Jetzt prüfen</button>
      {st?.available && st.latest && p !== 'web' && <button className="btn primary" disabled={busy} onClick={async () => {
        setBusy(true);
        try { toast(p === 'android' ? await installAndroid(st.latest!, setPct) : await installWindows(setPct), 'ok'); } catch (e) { toast((e as Error).message, 'error'); }
        setBusy(false); setPct(null);
      }}>Update herunterladen und installieren</button>}
      {st?.available && p === 'web' && <button className="btn primary" onClick={() => location.reload()}>Neu laden</button>}
    </div>
    {pct !== null && <div className="bar" style={{ marginTop: 8 }}><i style={{ width: `${pct}%` }} /></div>}
    {st?.latest?.notes && <><h3 style={{ marginTop: 14 }}>Änderungsprotokoll</h3><pre style={{ whiteSpace: 'pre-wrap', fontSize: '.85rem' }}>{st.latest.notes}</pre></>}
    <p className="help">Updates werden nur installiert, wenn Signatur und Prüfsumme stimmen. Ihre Projekte und Einstellungen bleiben bei jedem Update erhalten.</p>
  </div>;
}

function Appearance() {
  const s = useStore((x) => x.settings);
  return <div>
    <div className="field"><label>Darstellung</label><select value={s.theme} onChange={(e) => setSettings({ theme: e.target.value as typeof s.theme })} style={{ maxWidth: 260 }}><option value="system">wie System</option><option value="light">hell</option><option value="dark">dunkel</option></select></div>
    <label className="check"><input type="checkbox" checked={s.voiceHints} onChange={(e) => setSettings({ voiceHints: e.target.checked })} />Hinweise des Scan-Assistenten vorlesen</label>
    <h3 style={{ marginTop: 14 }}>Tastenkombinationen</h3>
    <table><tbody><tr><td>Strg+Z / Strg+Y</td><td>Rückgängig / Wiederholen</td></tr><tr><td>Strg+1 … Strg+9</td><td>Bereiche wechseln</td></tr><tr><td>F11</td><td>Vollbild (Windows)</td></tr></tbody></table>
  </div>;
}

function Privacy() {
  const auth = useStore((x) => x.auth);
  const [pw, setPw] = useState('');
  return <div>
    <p>Wohnraumfotos und Grundrisse sind besonders schützenswert. KitchenPilot speichert Ihre Daten lokal auf diesem Gerät und – nur wenn Sie sich anmelden – verschlüsselt übertragen auf Ihrem KitchenPilot-Server. An KI-Anbieter gehen Daten nur, wenn Sie eine KI-Funktion nutzen.</p>
    {auth.token && auth.kind === 'login' && <>
      <h3>Meine Daten auf dem Server</h3>
      <div className="row"><button className="btn" onClick={async () => { try { const d = await api('GET', '/api/me/export'); const { saveBytes } = await import('../lib/platform'); toast(await saveBytes('KitchenPilot-Datenexport.json', new TextEncoder().encode(JSON.stringify(d, null, 2)), 'application/json'), 'ok'); } catch (e) { toast((e as Error).message, 'error'); } }}>Datenexport (DSGVO)</button></div>
      <h3 style={{ marginTop: 14 }}>Konto löschen</h3>
      <div className="row"><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Passwort zur Bestätigung" style={{ maxWidth: 240 }} />
        <button className="btn danger" disabled={!pw} onClick={async () => { if (!confirm('Konto und alle Projekte auf dem Server endgültig löschen?')) return; try { await api('DELETE', '/api/me', { password: pw }); await logout(); toast('Konto gelöscht.', 'ok'); } catch (e) { toast((e as Error).message, 'error'); } }}>Konto endgültig löschen</button></div>
    </>}
    <h3 style={{ marginTop: 14 }}>Daten auf diesem Gerät</h3>
    <button className="btn danger" onClick={async () => { if (!confirm('Alle lokalen Projekte, Fotos und Einstellungen auf diesem Gerät löschen? Sichern Sie vorher ein Projektarchiv.')) return; await clear(); try { localStorage.clear(); sessionStorage.clear(); } catch { /* */ } location.reload(); }}>Alle lokalen Daten löschen</button>
    <p className="help" style={{ marginTop: 10 }}>Version {APP_VERSION}. Quellcode und Sicherheitskonzept: siehe SECURITY.md im Projekt.</p>
    {getState().settings.aiMode === 'device' && <p className="help">Hinweis: Im Modus „direkt von diesem Gerät“ werden Anfragen ohne Umweg an den KI-Anbieter gesendet.</p>}
  </div>;
}
