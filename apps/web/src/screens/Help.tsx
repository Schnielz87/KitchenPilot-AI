import { useMemo, useState } from 'react';
import guide from '../../../../USER-GUIDE.md?raw';

interface Section { title: string; level: number; body: string }

function sections(md: string): Section[] {
  const out: Section[] = [];
  let cur: Section | null = null;
  for (const line of md.split('\n')) {
    const m = /^(#{2,3}) (.+)$/.exec(line);
    if (m) { if (cur) out.push(cur); cur = { title: m[2], level: m[1].length, body: '' }; }
    else if (cur) cur.body += line + '\n';
  }
  if (cur) out.push(cur);
  return out;
}

function render(body: string) {
  return body.split('\n\n').map((para, i) => {
    const lines = para.trim().split('\n');
    if (lines.every((l) => /^(\d+\.|-) /.test(l))) {
      const ordered = /^\d+\./.test(lines[0]);
      const items = lines.map((l, j) => <li key={j}>{inline(l.replace(/^(\d+\.|-) /, ''))}</li>);
      return ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
    }
    return para.trim() ? <p key={i}>{inline(para)}</p> : null;
  });
}
function inline(t: string) {
  return t.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((x, i) => x.startsWith('**') ? <b key={i}>{x.slice(2, -2)}</b> : x.startsWith('`') ? <code key={i}>{x.slice(1, -1)}</code> : x);
}

export function HelpScreen() {
  const all = useMemo(() => sections(guide), []);
  const [q, setQ] = useState('');
  const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const hits = words.length ? all.map((s) => ({ s, score: words.reduce((n, w) => n + (s.title.toLowerCase().includes(w) ? 5 : 0) + (s.body.toLowerCase().split(w).length - 1), 0) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).map((x) => x.s) : all;
  return <>
    <div className="topbar"><h1>Hilfe & Handbuch</h1></div>
    <div className="card"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Suchen, z. B. „Smartphone mit PC verbinden“ oder „Budget“" aria-label="Handbuch durchsuchen" /></div>
    <div className="card handbook">{hits.length ? hits.map((s, i) => <section key={i}>{s.level === 2 ? <h2>{s.title}</h2> : <h3>{s.title}</h3>}{render(s.body)}</section>) : <p>Keine Treffer. Fragen Sie den KI-Berater oder formulieren Sie die Suche anders.</p>}</div>
  </>;
}
