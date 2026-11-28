import { useRef, useState } from 'react';
import { newId, runAdvisorTurn, type NeutralMessage, type Proposal } from '@kitchenpilot/core';
import { aiAvailableHint, aiTurn } from '../lib/ai';
import { toast, update, useStore, getState } from '../lib/store';
import { go } from '../router';
import { desktop } from '../lib/platform';

const EXAMPLES = [
  'Ich möchte eine moderne Küche in Anthrazit mit einer Holzarbeitsplatte. Mein Budget beträgt maximal 10.000 Euro inklusive Montage. Der Backofen soll von Miele sein.',
  'Plane die Küche so um, dass wir mehr Stauraum erhalten und unsere vorhandenen Wasseranschlüsse weiterverwenden können.',
  'Welche Informationen fehlen noch für eine bestellbereite Planung?',
  'Prüfe die aktuelle Variante und erkläre mir die Warnungen.',
];

export function AdvisorScreen() {
  const p = useStore((s) => s.current)!;
  const aiMode = useStore((s) => s.settings.aiMode);
  const [history, setHistory] = useState<NeutralMessage[]>(() => p.chat.filter((m) => m.role === 'user' || m.role === 'assistant').map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })));
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [proposals, setProposals] = useState<{ id: string; tool: string; proposal: Proposal }[]>([]);
  const [listening, setListening] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const send = async (msg: string) => {
    if (!msg.trim() || busy) return;
    setBusy(true); setText('');
    const at = new Date().toISOString();
    update('Chat', (q) => ({ ...q, chat: [...q.chat, { id: newId('ch'), role: 'user', content: msg, at }] }), { history: false });
    try {
      const r = await runAdvisorTurn(getState().current!, history, msg, (req) => aiTurn(req, 'advisor'));
      setHistory(r.messages);
      setProposals((x) => [...x, ...r.proposals.map((pp) => ({ id: newId('pr'), ...pp }))]);
      update('Chat', (q) => ({ ...q, chat: [...q.chat, { id: newId('ch'), role: 'assistant', content: r.reply || '(Vorschläge erstellt)', at: new Date().toISOString(), toolCalls: r.turns.flatMap((t) => t.toolCalls.map((c) => ({ name: c.name, arguments: c.args }))) }] }), { history: false });
    } catch (e) {
      toast((e as Error).message, 'error');
      update('Chat', (q) => ({ ...q, chat: [...q.chat, { id: newId('ch'), role: 'assistant', content: `⚠ ${(e as Error).message}\nIhre Projektdaten wurden nicht verändert.`, at: new Date().toISOString() }] }), { history: false });
    }
    setBusy(false);
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  const listen = () => {
    const SR = (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;
    if (!SR) { toast('Spracheingabe wird von diesem Browser nicht unterstützt. Nutzen Sie die Diktierfunktion Ihrer Tastatur.', 'error'); return; }
    const r = new SR(); r.lang = 'de-DE'; r.interimResults = false;
    r.onresult = (e) => setText((t) => `${t} ${e.results[0][0].transcript}`.trim());
    r.onend = () => setListening(false);
    setListening(true); r.start();
  };

  return <>
    <div className="topbar"><h1>KI-Küchenberater</h1><span className="chip">{aiAvailableHint()}</span>{desktop && <button className="btn small" onClick={() => desktop?.openChatWindow()}>In eigenem Fenster</button>}</div>
    {aiMode === 'off' && <div className="notice warn">Die KI ist ausgeschaltet. <button className="btn small" onClick={() => go('/einstellungen')}>KI-Verbindung einrichten</button> – alle anderen Funktionen funktionieren auch ohne KI.</div>}
    <div className="grid-2 wide-left">
      <div className="card">
        <div className="chat" aria-live="polite">
          {!p.chat.length && <div className="empty">Beschreiben Sie Ihre Wünsche. Der Berater nutzt nur Ihre Projektdaten, erfindet keine Maße oder Preise und schlägt Änderungen vor, die Sie bestätigen.</div>}
          {p.chat.map((m) => <div key={m.id} className={`msg ${m.role}`}>{m.content}{m.toolCalls?.length ? <div className="help" style={{ marginTop: 4 }}>Werkzeuge: {m.toolCalls.map((t) => t.name).join(', ')}</div> : null}</div>)}
          {busy && <div className="msg assistant">Denke nach …</div>}
          <div ref={endRef} />
        </div>
        <div className="row" style={{ marginTop: 10, flexWrap: 'nowrap' }}>
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Ihre Frage oder Ihr Wunsch …" style={{ minHeight: 60 }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(text); } }} />
          <div className="stack"><button className="btn primary" disabled={busy || !text.trim()} onClick={() => send(text)}>Senden</button><button className="btn" onClick={listen} disabled={listening} aria-label="Spracheingabe">{listening ? '…' : '🎤'}</button></div>
        </div>
        <div className="row" style={{ marginTop: 8 }}>{EXAMPLES.map((e) => <button key={e} className="btn small" onClick={() => setText(e)}>{e.slice(0, 48)}…</button>)}</div>
        {p.chat.length > 0 && <button className="btn small danger" style={{ marginTop: 8 }} onClick={() => { if (confirm('Chatverlauf dieses Projekts löschen?')) { update('Chat löschen', (q) => ({ ...q, chat: [] })); setHistory([]); } }}>Chatverlauf löschen</button>}
      </div>
      <div className="card">
        <h2>Vorschläge ({proposals.length})</h2>
        <p className="help">Änderungen werden erst nach Ihrer Bestätigung übernommen und lassen sich rückgängig machen (Strg+Z).</p>
        <div className="stack">{proposals.map((x) => <div key={x.id} className="proposal">
          <b>{x.proposal.summary}</b>
          {x.proposal.details.length > 0 && <ul className="help" style={{ margin: '4px 0', paddingLeft: 16 }}>{x.proposal.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
          <div className="row"><button className="btn small primary" onClick={() => { update(`KI: ${x.proposal.summary}`, x.proposal.apply); setProposals((l) => l.filter((y) => y.id !== x.id)); toast('Übernommen.', 'ok'); }}>Übernehmen</button>
            <button className="btn small" onClick={() => setProposals((l) => l.filter((y) => y.id !== x.id))}>Verwerfen</button></div>
        </div>)}</div>
        <p className="help" style={{ marginTop: 12 }}>Datenschutz: An den KI-Anbieter gehen nur die Projektdaten, die für die Antwort nötig sind (Maße, Wünsche, Varianten). Fotos nur, wenn Sie eine Bildanalyse starten.</p>
      </div>
    </div>
  </>;
}

interface SpeechRecognitionLike { lang: string; interimResults: boolean; start(): void; onresult: (e: { results: { 0: { 0: { transcript: string } } } }) => void; onend: () => void }
