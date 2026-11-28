import { useEffect, useState } from 'react';
import { QrCode, QrScanner } from '../components/Qr';
import { api, downloadProject, sendLive, syncProject } from '../lib/api';
import { deviceName, platform } from '../lib/platform';
import { getState, setAuth, toast, useStore } from '../lib/store';
import { useInterval } from '../components/ui';
import { go } from '../router';
import { useLiveLog } from '../lib/live';

export function ConnectScreen({ params }: { params: URLSearchParams }) {
  const p = useStore((s) => s.current);
  const auth = useStore((s) => s.auth);
  const server = useStore((s) => s.settings.serverUrl);
  const isPhone = platform() === 'android' || /Mobile/.test(navigator.userAgent);
  const deepId = params.get('i'); const deepCode = params.get('c'); const offerCode = params.get('code');
  return <>
    <div className="topbar"><h1>Geräte verbinden (Kitchen Sync)</h1></div>
    {!server && <div className="notice warn">Für die Geräteverbindung wird ein KitchenPilot-Server benötigt. <button className="btn small" onClick={() => go('/einstellungen')}>Server eintragen</button></div>}
    <div className="notice info">Der QR-Code enthält nur eine einmalige, 5 Minuten gültige Kennung – keine Zugangsdaten und keine Projektdaten. Gekoppelte Geräte erhalten nur Zugriff auf das freigegebene Projekt und können jederzeit unter Einstellungen → Geräte getrennt werden.</div>
    {(deepId && deepCode) ? <Approve pairingId={deepId} code={deepCode} /> : null}
    <div className="grid-2">
      <div className="card"><h2>{isPhone ? 'An diesem Gerät freigeben' : 'Dieses Gerät ist der PC'}</h2>
        {isPhone ? <PhoneSide /> : <PcSide initialCode={offerCode} />}
      </div>
      <div className="card"><h2>{isPhone ? 'Oder: dieses Gerät mit einem Code verbinden' : 'Oder: Smartphone zeigt den Code'}</h2>
        {isPhone ? <PcSide initialCode={offerCode} compact /> : <PhoneSide compact />}
      </div>
    </div>
    {p && auth.token && <LiveScan />}
  </>;
}

function PcSide({ initialCode, compact }: { initialCode?: string | null; compact?: boolean }) {
  const [req, setReq] = useState<{ pairingId: string; code: string; pollSecret: string; expiresAt: string; qr: string } | null>(null);
  const [code, setCode] = useState(initialCode ?? '');
  const finish = async (token: string, projectId: string) => {
    await setAuth({ token, email: null, kind: 'device', projectId });
    await downloadProject(projectId);
    toast('Verbunden – das Projekt wurde vollständig geladen.', 'ok');
    go('/');
  };
  useInterval(async () => {
    if (!req) return;
    try {
      const r = await api<{ status: string; token?: string; projectId?: string }>('POST', '/api/pair/poll', { pairingId: req.pairingId, pollSecret: req.pollSecret }, { token: null });
      if (r.status === 'approved' && r.token && r.projectId) { setReq(null); await finish(r.token, r.projectId); }
    } catch (e) { setReq(null); toast((e as Error).message, 'error'); }
  }, req ? 2000 : null);
  return <div>
    {!compact && <>
      <p>1. QR-Code erzeugen · 2. Mit der KitchenPilot-App auf dem Smartphone scannen · 3. Projekt freigeben – fertig. Der PC braucht keine Kamera.</p>
      {!req ? <button className="btn primary" onClick={async () => { try { setReq(await api('POST', '/api/pair/request', { deviceName: deviceName() }, { token: null })); } catch (e) { toast((e as Error).message, 'error'); } }}>QR-Code anzeigen</button>
        : <div className="stack" style={{ alignItems: 'flex-start' }}><QrCode text={req.qr} /><div>Code: <b style={{ letterSpacing: '.15em', fontSize: '1.2rem' }}>{req.code}</b></div><small>Gültig bis {new Date(req.expiresAt).toLocaleTimeString('de-DE')} · warte auf Freigabe …</small><button className="btn small" onClick={() => setReq(null)}>Abbrechen</button></div>}
    </>}
    <h3 style={{ marginTop: compact ? 0 : 16 }}>Kopplungscode eingeben</h3>
    <div className="row"><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="z. B. K7QX3M9P" style={{ maxWidth: 200, letterSpacing: '.1em' }} />
      <button className="btn" disabled={code.length < 6} onClick={async () => { try { const r = await api<{ token: string; projectId: string }>('POST', '/api/pair/redeem', { code, deviceName: deviceName() }, { token: null }); await finish(r.token, r.projectId); } catch (e) { toast((e as Error).message, 'error'); } }}>Verbinden</button></div>
  </div>;
}

function PhoneSide({ compact }: { compact?: boolean }) {
  const p = useStore((s) => s.current);
  const auth = useStore((s) => s.auth);
  const [scan, setScan] = useState(false);
  const [offer, setOffer] = useState<{ code: string; expiresAt: string; link: string } | null>(null);
  if (!auth.token || auth.kind !== 'login') return <p>Bitte melden Sie sich zuerst an (Einstellungen → Konto), damit das Projekt sicher übertragen werden kann.</p>;
  if (!p) return <p>Bitte öffnen Sie das Projekt, das Sie am PC weiterplanen möchten.</p>;
  const ensureSynced = async () => { await syncProject(getState().current!); };
  return <div>
    <p>Projekt <b>{p.name}</b> {compact ? 'per Code übergeben' : 'für den PC freigeben'}.</p>
    {!compact && (!scan ? <button className="btn primary" onClick={async () => { try { await ensureSynced(); setScan(true); } catch (e) { toast((e as Error).message, 'error'); } }}>QR-Code am PC scannen</button>
      : <QrScanner onClose={() => setScan(false)} onResult={async (text) => {
        setScan(false);
        try {
          const u = new URL(text.replace('#/', ''));
          const i = u.searchParams.get('i'); const c = u.searchParams.get('c');
          if (!i || !c) throw new Error('Kein KitchenPilot-Kopplungscode.');
          const r = await api<{ deviceName: string }>('POST', '/api/pair/approve', { pairingId: i, code: c, projectId: getState().current!.id });
          toast(`Projekt für „${r.deviceName}“ freigegeben.`, 'ok');
        } catch (e) { toast((e as Error).message, 'error'); }
      }} />)}
    {compact && <>{!offer ? <button className="btn" onClick={async () => { try { await ensureSynced(); setOffer(await api('POST', '/api/pair/offer', { projectId: getState().current!.id })); } catch (e) { toast((e as Error).message, 'error'); } }}>Kopplungscode erzeugen</button>
      : <div><div style={{ fontSize: '1.6rem', letterSpacing: '.2em', fontWeight: 700 }}>{offer.code}</div><small>Am PC eingeben · gültig bis {new Date(offer.expiresAt).toLocaleTimeString('de-DE')} · einmalig nutzbar</small>
        <div className="row" style={{ marginTop: 6 }}><button className="btn small" onClick={() => { void navigator.clipboard.writeText(offer.link); toast('Übergabelink kopiert.', 'ok'); }}>Übergabelink kopieren</button></div></div>}</>}
  </div>;
}

function Approve({ pairingId, code }: { pairingId: string; code: string }) {
  const p = useStore((s) => s.current);
  const auth = useStore((s) => s.auth);
  const [done, setDone] = useState(false);
  if (done) return <div className="notice ok">Freigegeben. Sie können am PC weiterplanen.</div>;
  return <div className="card" style={{ marginBottom: 16 }}><h2>Kopplungsanfrage</h2>
    {!auth.token ? <p>Bitte zuerst anmelden.</p> : !p ? <p>Bitte zuerst das Projekt öffnen.</p> :
      <button className="btn primary" onClick={async () => { try { await syncProject(p); await api('POST', '/api/pair/approve', { pairingId, code, projectId: p.id }); setDone(true); } catch (e) { toast((e as Error).message, 'error'); } }}>Projekt „{p.name}“ für den PC freigeben</button>}
  </div>;
}

/** LiveScan Companion: Erfassungsereignisse des Smartphones erscheinen in Echtzeit, Rückmeldungen gehen zurück. */
function LiveScan() {
  const p = useStore((s) => s.current)!;
  const log = useLiveLog();
  const [msg, setMsg] = useState('');
  useEffect(() => { /* Abo läuft global in lib/live */ }, []);
  return <div className="card" style={{ marginTop: 16 }}>
    <h2>LiveScan Companion</h2>
    <p className="help">Während Sie mit dem Smartphone erfassen, erscheinen neue Maße und Fotos hier in Echtzeit; der Projektstand wird nach jeder Speicherung automatisch abgeglichen. Es werden nur echte Erfassungsdaten übertragen.</p>
    <div style={{ maxHeight: 240, overflowY: 'auto', fontSize: '.88rem' }}>{log.length ? log.map((e, i) => <div key={i}>{new Date(e.at).toLocaleTimeString('de-DE')} · <b>{e.from}</b>: {describe(e)}</div>) : <span className="muted">Noch keine Live-Ereignisse.</span>}</div>
    <div className="row" style={{ marginTop: 8 }}><input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Rückmeldung an das andere Gerät, z. B. „Bitte die rechte Ecke neben dem Fenster erneut erfassen.“" />
      <button className="btn" disabled={!msg.trim()} onClick={async () => { try { await sendLive(p.id, 'feedback', { text: msg }); setMsg(''); } catch (e) { toast((e as Error).message, 'error'); } }}>Senden</button></div>
  </div>;
}

function describe(e: { type: string; payload: unknown }): string {
  const x = e.payload as Record<string, unknown>;
  if (e.type === 'measure') return `${x.what}: ${x.mm ?? '?'} mm (${x.status})`;
  if (e.type === 'photo') return `Foto ${x.name}${x.quality && x.quality !== 'ok' ? ` – ${x.quality}` : ''}`;
  if (e.type === 'feedback') return `„${x.text}“`;
  if (e.type === 'revision') return 'Projektstand aktualisiert';
  return e.type;
}
