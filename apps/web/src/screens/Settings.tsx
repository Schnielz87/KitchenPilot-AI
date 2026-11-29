import { useEffect, useState } from 'react';
import { CHATGPT_USAGE_URL, DEFAULT_MODELS, listChatGptModels, monthlySpend, testConnection, type ProviderId, type UsageEntry } from '@kitchenpilot/core';
import { Tabs } from '../components/ui';
import { QrCode } from '../components/Qr';
import { api, login, logout, register } from '../lib/api';
import { deviceConfig, keyName, usageLog } from '../lib/ai';
import { APP_VERSION, chatgptBridge, platform, PLATFORM_LABEL, secretStore, type ChatGptStatus } from '../lib/platform';
import { checkForUpdate, installAndroid, installWindows, type UpdateStatus } from '../lib/update';
import { setSettings, toast, useStore, getState } from '../lib/store';
import { clear } from 'idb-keyval';

type Tab = 'konto' | 'ki' | 'updates' | 'darstellung' | 'datenschutz';

export function SettingsScreen() {
  const [tab, setTab] = useState<Tab>('konto');
  return <>
    <div className="topbar"><h1>Einstellungen</h1></div>
    <div className="card">
      <Tabs value={tab} onChange={setTab} items={[['konto', 'Konto & Geräte'], ['ki', 'KI-Verbindung'], ['updates', 'Updates'], ['darstellung', 'Darstellung'], ['datenschutz', 'Datenschutz & Daten']]} />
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

function ChatGptPanel() {
  const s = useStore((x) => x.settings);
  const b = chatgptBridge();
  const [st, setSt] = useState<ChatGptStatus | null>(null);
  const [models, setModels] = useState<{ id: string; name: string }[]>([]);
  const [welcome, setWelcome] = useState(false);
  useEffect(() => {
    if (!b) return;
    void b.status().then(setSt);
    b.onChange((x) => { setSt(x); if (x.phase === 'signedIn' && !x.welcomeShown) setWelcome(true); });
  }, []);
  useEffect(() => { if (st?.phase === 'signedIn' && b) void b.accessToken().then((t) => listChatGptModels(t)).then(setModels).catch((e) => toast(e.message, 'error')); }, [st?.phase, st?.email]);
  if (!b) return <div className="notice info">„Mit ChatGPT anmelden“ gibt es in der <b>Android-App</b> und der <b>Windows-Anwendung</b> (die Anmeldung braucht einen Rückruf auf dem eigenen Gerät). Im Browser bitte einen API-Schlüssel oder den Server nutzen.</div>;
  return <div className="card" style={{ boxShadow: 'none' }}>
    <h3>ChatGPT-Abo</h3>
    {st?.phase === 'signedIn' ? <>
      <p>✔ Angemeldet als <b>{st.email}</b> · <span className="chip ok">Using ChatGPT plan</span></p>
      <div className="field"><label>Modell</label>
        <select value={s.aiModels.complex} onChange={(e) => setSettings({ aiModels: { simple: e.target.value, complex: e.target.value, vision: e.target.value } })}>
          <option value="">– bitte wählen –</option>{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <small>Liste der Modelle, die Ihr ChatGPT-Konto nutzen darf.</small></div>
      <div className="row"><a className="btn small" href={CHATGPT_USAGE_URL} target="_blank" rel="noopener noreferrer">Manage usage</a>
        <button className="btn small" onClick={async () => setSt(await b.signOut())}>Abmelden</button></div>
    </> : st?.phase === 'inProgress' ? <>
      <p>Anmeldung läuft im Browser … Danach kehren Sie automatisch zur App zurück.</p>
      <button className="btn" onClick={async () => setSt(await b.cancel())}>Abbrechen</button>
    </> : <>
      {st?.error && <div className="notice bad">{st.error}</div>}
      <button className="btn primary" onClick={async () => setSt(await b.signIn())}>Continue with ChatGPT</button>
      <p className="help">Mit ChatGPT anmelden: Sie melden sich direkt bei OpenAI an und erlauben KitchenPilot, Ihr ChatGPT-Abo (z. B. Plus oder Pro) zu nutzen. Kein API-Schlüssel nötig; es entstehen keine zusätzlichen API-Kosten, es gelten die Nutzungslimits Ihres Abos. <a href="https://help.openai.com" target="_blank" rel="noopener noreferrer">Learn more</a></p>
    </>}
    {welcome && <div className="proposal" role="dialog" aria-modal="true" style={{ marginTop: 10 }}>
      <b>You're using your ChatGPT plan</b>
      <p className="help" style={{ margin: '4px 0' }}>KitchenPilot nutzt jetzt Ihr ChatGPT-Abo. Ihre Nutzung sehen und verwalten Sie unter „Manage usage“.</p>
      <div className="row"><button className="btn small primary" onClick={async () => { await b.markWelcomeShown(); setWelcome(false); }}>Got it</button><a className="btn small" href={CHATGPT_USAGE_URL} target="_blank" rel="noopener noreferrer">Manage usage</a></div>
    </div>}
  </div>;
}

function AiSettings() {
  const s = useStore((x) => x.settings);
  const auth = useStore((x) => x.auth);
  const store = secretStore();
  const [key, setKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [usage, setUsage] = useState<UsageEntry[]>([]);
  const [serverStatus, setServerStatus] = useState<{ providers: { provider: string; userKey: boolean; serverKey: boolean }[]; monthSpendUsd: number; monthlyLimitUsd: number; keyStorage: boolean } | null>(null);
  const [testing, setTesting] = useState(false);
  useEffect(() => { void store.get(keyName(s.aiProvider)).then((k) => setHasKey(!!k)); void usageLog().then(setUsage); }, [s.aiProvider]);
  useEffect(() => { if (s.aiMode === 'server' && auth.token) void api('GET', '/api/ai/status').then((r) => setServerStatus(r as typeof serverStatus)).catch(() => setServerStatus(null)); }, [s.aiMode, auth.token]);
  const setProvider = (pr: ProviderId) => setSettings({ aiProvider: pr, aiModels: DEFAULT_MODELS[pr], ...(pr === 'chatgpt' ? { aiMode: 'device' as const } : {}) });
  return <div className="grid-2">
    <div>
      <div className="notice info">Zwei Wege: <b>Mit ChatGPT anmelden</b> (nutzt Ihr ChatGPT-Abo, kein Schlüssel – in der Android- und Windows-App) oder ein <b>API-Schlüssel</b> von Anthropic/OpenAI (Abrechnung nach Verbrauch). Die Anmeldung bei KitchenPilot selbst ist davon getrennt.</div>
      {s.aiProvider !== 'chatgpt' && <div className="field"><label>KI-Nutzung</label><select value={s.aiMode} onChange={(e) => setSettings({ aiMode: e.target.value as typeof s.aiMode })}>
        <option value="off">Aus (alle Funktionen außer KI nutzbar)</option><option value="server">Über den KitchenPilot-Server (empfohlen)</option><option value="device">Direkt von diesem Gerät mit eigenem Schlüssel</option></select></div>}
      <div className="field"><label>Anbieter</label><select value={s.aiProvider} onChange={(e) => setProvider(e.target.value as ProviderId)}>
        <option value="chatgpt">ChatGPT-Abo (Mit ChatGPT anmelden)</option><option value="anthropic">Anthropic Claude (API-Schlüssel)</option><option value="openai">OpenAI (API-Schlüssel)</option>{s.aiMode === 'device' && <option value="openai-compatible">OpenAI-kompatibel (lokales Modell, Gemini …)</option>}</select></div>
      {s.aiProvider === 'chatgpt' && <ChatGptPanel />}
      {s.aiProvider === 'openai-compatible' && <div className="field"><label>Basis-URL</label><input value={s.aiBaseUrl} onChange={(e) => setSettings({ aiBaseUrl: e.target.value })} placeholder="http://localhost:11434/v1" /></div>}
      {s.aiProvider !== 'chatgpt' && <div className="inline-fields">{(['simple', 'complex', 'vision'] as const).map((k) => <div key={k} className="field"><label>Modell {k === 'simple' ? 'einfache Aufgaben' : k === 'complex' ? 'Planung/Beratung' : 'Bildanalyse'}</label><input value={s.aiModels[k]} onChange={(e) => setSettings({ aiModels: { ...s.aiModels, [k]: e.target.value } })} /></div>)}</div>}
      {s.aiProvider !== 'chatgpt' && <div className="field"><label>Monatliches Ausgabenlimit (USD, 0 = ohne)</label><input type="number" min={0} step={1} value={s.aiMonthlyLimitUsd} onChange={(e) => setSettings({ aiMonthlyLimitUsd: Number(e.target.value) })} /></div>}
    </div>
    <div>
      <h3>{s.aiProvider === 'chatgpt' ? 'Zugang' : 'API-Schlüssel'}</h3>
      {s.aiProvider === 'chatgpt' && chatgptBridge() && <p className="help">Bei „Mit ChatGPT anmelden“ ist kein Schlüssel nötig. Die Zugangsdaten liegen verschlüsselt auf diesem Gerät ({store.label}).</p>}
      {s.aiMode === 'device' && s.aiProvider !== 'chatgpt' && <>
        <p className="help">Gespeichert in: <b>{store.label}</b>.{!store.secure && ' Im Browser gibt es keinen sicheren Speicher – der Schlüssel wird nur für diese Sitzung gehalten. Empfehlung: KI über den Server nutzen.'}</p>
        <p>{hasKey ? <span className="chip ok">Schlüssel hinterlegt</span> : <span className="chip">kein Schlüssel</span>}</p>
        <div className="row"><input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Schlüssel einfügen" style={{ maxWidth: 300 }} />
          <button className="btn" disabled={key.length < 10} onClick={async () => { await store.set(keyName(s.aiProvider), key.trim()); setKey(''); setHasKey(true); toast('Schlüssel gespeichert.', 'ok'); }}>Speichern</button>
          {hasKey && <button className="btn danger" onClick={async () => { await store.set(keyName(s.aiProvider), null); setHasKey(false); }}>Löschen</button>}</div>
      </>}
      {s.aiMode === 'server' && s.aiProvider !== 'chatgpt' && (!auth.token ? <p>Bitte zuerst anmelden.</p> : <>
        {serverStatus && <table><tbody>{serverStatus.providers.map((x) => <tr key={x.provider}><td>{x.provider}</td><td>{x.userKey ? <span className="chip ok">eigener Schlüssel</span> : x.serverKey ? <span className="chip info">Schlüssel des Betreibers</span> : <span className="chip">kein Schlüssel</span>}</td></tr>)}</tbody></table>}
        {serverStatus && <p>Verbrauch diesen Monat: <b>{serverStatus.monthSpendUsd.toFixed(2)} USD</b>{serverStatus.monthlyLimitUsd ? ` von ${serverStatus.monthlyLimitUsd} USD` : ''}</p>}
        <p className="help">Eigener Schlüssel: wird verschlüsselt auf dem Server gespeichert{serverStatus && !serverStatus.keyStorage ? ' (auf diesem Server nicht eingerichtet)' : ''} und nie an Geräte zurückgegeben.</p>
        <div className="row"><input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Schlüssel einfügen" style={{ maxWidth: 300 }} />
          <button className="btn" disabled={key.length < 20} onClick={async () => { try { await api('PUT', '/api/ai/key', { provider: s.aiProvider, apiKey: key }); setKey(''); toast('Schlüssel verschlüsselt gespeichert.', 'ok'); } catch (e) { toast((e as Error).message, 'error'); } }}>Auf Server speichern</button></div>
      </>)}
      <button className="btn" style={{ marginTop: 10 }} disabled={testing || s.aiMode === 'off'} onClick={async () => {
        setTesting(true);
        try { if (s.aiMode === 'device') { const r = await testConnection(await deviceConfig()); toast(r.message, r.ok ? 'ok' : 'error'); } else { await api('POST', '/api/ai/turn', { request: { system: 'Antworte nur mit OK.', messages: [{ role: 'user', content: 'Test' }], task: 'simple', maxTokens: 256 }, provider: s.aiProvider, models: s.aiModels, purpose: 'test' }); toast('Verbindung erfolgreich.', 'ok'); } }
        catch (e) { toast((e as Error).message, 'error'); }
        setTesting(false);
      }}>{testing ? 'Teste …' : 'Verbindung prüfen'}</button>
      {s.aiMode === 'device' && <><h3 style={{ marginTop: 16 }}>Verbrauch auf diesem Gerät</h3>
        <p>Diesen Monat: <b>{monthlySpend(usage).toFixed(3)} USD</b> ({usage.length} Aufrufe gesamt)</p>
        <div className="table-wrap" style={{ maxHeight: 200, overflowY: 'auto' }}><table><tbody>{usage.slice(-30).reverse().map((u, i) => <tr key={i}><td>{new Date(u.at).toLocaleString('de-DE')}</td><td>{u.purpose}</td><td>{u.model}</td><td className="num">{u.inputTokens}/{u.outputTokens}</td><td className="num">{u.costUsd === null ? '?' : `${u.costUsd.toFixed(4)} $`}</td></tr>)}</tbody></table></div>
        <p className="help">Kosten werden aus den Token-Zahlen und der Preisliste des Anbieters berechnet (Anthropic-Preise Stand 11/2026; OpenAI-Preise bitte prüfen).</p></>}
    </div>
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
