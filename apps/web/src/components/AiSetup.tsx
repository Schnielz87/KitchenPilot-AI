/**
 * KI-Einrichtung – bewusst einfach, wie in der Mathe- und Englisch-App:
 * Anbieter antippen → bei ChatGPT „Continue with ChatGPT“ → im Browser bestätigen → zurück → Modell wählen → fertig.
 */
import { useEffect, useState } from 'react';
import { CHATGPT_USAGE_URL, listChatGptModels, listModels } from '@kitchenpilot/core';
import { keyName } from '../lib/ai';
import { chatgptBridge, nativeFetch, secretStore, type ChatGptStatus } from '../lib/platform';
import { setSettings, useStore } from '../lib/store';

type Choice = 'chatgpt' | 'anthropic' | 'openai' | 'none';

const CHOICES: { id: Choice; label: string; desc: string }[] = [
  { id: 'chatgpt', label: 'ChatGPT', desc: 'Mit Ihrem ChatGPT-Konto anmelden (Plus/Pro). Kein Schlüssel nötig.' },
  { id: 'anthropic', label: 'Claude (Anthropic)', desc: 'Eigener API-Schlüssel, Abrechnung nach Verbrauch.' },
  { id: 'openai', label: 'OpenAI API', desc: 'Eigener API-Schlüssel, Abrechnung nach Verbrauch.' },
  { id: 'none', label: 'Keine KI', desc: 'Alles außer Berater und Recherche funktioniert auch ohne KI.' },
];

const KEY_LINK: Record<string, string> = { anthropic: 'https://console.anthropic.com/settings/keys', openai: 'https://platform.openai.com/api-keys' };

export function AiSetupCard({ compact }: { compact?: boolean }) {
  const s = useStore((x) => x.settings);
  const choice: Choice = s.aiMode === 'off' ? 'none' : s.aiProvider === 'openai-compatible' ? 'openai' : (s.aiProvider as Choice);
  const bridge = chatgptBridge();
  const store = secretStore();
  const [auth, setAuth] = useState<ChatGptStatus | null>(null);
  const [hasKey, setHasKey] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [models, setModels] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { if (bridge) { void bridge.status().then(setAuth); bridge.onChange(setAuth); } }, []);
  useEffect(() => { setModels([]); setMsg(null); if (choice === 'anthropic' || choice === 'openai') void store.get(keyName(choice)).then((k) => setHasKey(!!k)); }, [choice]);

  const connected = choice === 'chatgpt' ? auth?.phase === 'signedIn' : choice === 'none' ? false : hasKey;
  const model = s.aiModels.complex;

  const loadModels = async () => {
    setLoading(true); setMsg(null);
    try {
      let list: { id: string; name: string }[] = [];
      if (choice === 'chatgpt' && bridge) list = await listChatGptModels(await bridge.accessToken(), nativeFetch());
      else if (choice === 'anthropic' || choice === 'openai') list = await listModels(choice, (await store.get(keyName(choice))) ?? '', nativeFetch());
      setModels(list);
      if (!list.length) setMsg('Keine passenden Modelle gefunden.');
      else if (!model || !list.some((m) => m.id === model)) setModel(list[0].id);
    } catch (e) { setMsg((e as Error).message); }
    setLoading(false);
  };
  useEffect(() => { if (connected && !models.length) void loadModels(); }, [choice, connected]);

  const setModel = (id: string) => setSettings({ aiModels: { simple: id, complex: id, vision: id } });
  const pick = (c: Choice) => {
    if (c === 'none') setSettings({ aiMode: 'off' });
    else setSettings({ aiProvider: c, aiMode: s.aiMode === 'server' && c !== 'chatgpt' ? 'server' : 'device', aiModels: { simple: '', complex: '', vision: '' } });
  };

  return <div className="card">
    <h2>KI-Anbieter</h2>
    {!compact && <p className="help">Die KI berät Sie, plant mit und sucht Produkte und Preise bei den Händlern. Ihre Eingaben werden dafür an den gewählten Anbieter gesendet.</p>}
    <div className="stack" role="radiogroup" aria-label="KI-Anbieter">
      {CHOICES.map((c) => <label key={c.id} className="check" style={{ alignItems: 'flex-start', cursor: 'pointer' }}>
        <input type="radio" name="ai-choice" checked={choice === c.id} onChange={() => pick(c.id)} style={{ marginTop: 4 }} />
        <span><b>{c.label}</b><br /><small className="muted">{c.desc}</small></span>
      </label>)}
    </div>

    {choice === 'chatgpt' && <div style={{ marginTop: 14 }}>
      {!bridge ? <div className="notice info">Die Anmeldung mit ChatGPT gibt es in der <b>Android-App</b> und der <b>Windows-Anwendung</b>. Im Browser wählen Sie bitte Claude oder OpenAI mit Schlüssel.</div>
      : auth?.phase === 'signedIn' ? <div className="row"><span>✔ Angemeldet als <b>{auth.email}</b></span>
          <button className="btn small" onClick={async () => { setAuth(await bridge.signOut()); setModels([]); }}>Abmelden</button>
          <a className="btn small ghost" href={CHATGPT_USAGE_URL} target="_blank" rel="noopener noreferrer">Nutzung in ChatGPT</a></div>
      : auth?.phase === 'inProgress' ? <div className="row"><span className="spinner" aria-hidden />Anmeldung im Browser läuft … <button className="btn small ghost" onClick={async () => setAuth(await bridge.cancel())}>Abbrechen</button></div>
      : <>
          {auth?.phase === 'error' && <p style={{ color: 'var(--bad)' }}>{auth.error}</p>}
          <button className="btn chatgpt" onClick={async () => setAuth(await bridge.signIn())}>Continue with ChatGPT</button>
          <p className="help">Erfordert ChatGPT Plus oder Pro. Die Nutzung zählt zu Ihrem Abo-Kontingent; Limits legen Sie in den ChatGPT-Einstellungen fest.</p>
        </>}
    </div>}

    {(choice === 'anthropic' || choice === 'openai') && <div style={{ marginTop: 14 }}>
      {hasKey ? <div className="row"><span>✔ Schlüssel gespeichert ({store.secure ? 'verschlüsselt' : 'nur für diese Sitzung'})</span>
          <button className="btn small ghost" onClick={async () => { await store.set(keyName(choice), null); setHasKey(false); setModels([]); }}>Entfernen</button></div>
        : <><input type="password" autoComplete="off" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} placeholder={choice === 'anthropic' ? 'Anthropic-API-Schlüssel (sk-ant-…)' : 'OpenAI-API-Schlüssel (sk-…)'} />
          <div className="row" style={{ marginTop: 8 }}><button className="btn primary" disabled={keyInput.length < 10} onClick={async () => { await store.set(keyName(choice), keyInput.trim()); setKeyInput(''); setHasKey(true); }}>Speichern</button>
            <a className="btn ghost" href={KEY_LINK[choice]} target="_blank" rel="noopener noreferrer">Schlüssel besorgen</a></div></>}
    </div>}

    {connected && <div style={{ marginTop: 14 }}>
      <label>Modell</label>
      <select value={model} onChange={(e) => setModel(e.target.value)}>
        {!models.length && <option value={model}>{model || '–'}</option>}
        {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <div className="row" style={{ marginTop: 6 }}><button className="btn small ghost" disabled={loading} onClick={loadModels}>{loading ? 'Lade …' : 'Modelle neu laden'}</button>
        {model && <span style={{ color: 'var(--ok)', fontWeight: 600 }}>✔ Bereit</span>}</div>
    </div>}
    {msg && <p style={{ color: 'var(--bad)' }}>{msg}</p>}
  </div>;
}
