import { useState } from 'react';
import { importArchive } from '@kitchenpilot/core';
import { go } from '../router';
import { deleteProject, importProject, newProject, openProject, toast, useStore } from '../lib/store';
import { downloadProject, pullRemoteList } from '../lib/api';
import { createDemoProject } from '../lib/demo';
import { MobileMore } from '../App';

export function Projects({ hint }: { hint?: string }) {
  const projects = useStore((s) => s.projects);
  const current = useStore((s) => s.current);
  const auth = useStore((s) => s.auth);
  const [name, setName] = useState('');
  const [remote, setRemote] = useState<{ id: string; name: string; revision: number; updatedAt: string; role: string }[] | null>(null);
  return <>
    <div className="topbar"><h1>Projekte</h1></div>
    {hint && <div className="notice info">{hint}</div>}
    <div className="card">
      <h2>Neues Küchenprojekt</h2>
      <div className="row"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Küche Erdgeschoss" style={{ maxWidth: 360 }} />
        <button className="btn primary" onClick={async () => { await newProject(name.trim()); setName(''); go('/raum'); }}>Anlegen</button>
        <label className="btn" style={{ margin: 0 }}>Projektarchiv importieren<input type="file" accept=".json,.kitchenpilot,application/json" hidden onChange={async (e) => {
          const f = e.target.files?.[0]; if (!f) return;
          const r = importArchive(await f.text());
          if (!r.ok) { toast(r.error, 'error'); return; }
          const exists = projects.some((p) => p.id === r.archive.project.id);
          await importProject(r.archive.project, { asCopy: exists });
          toast(exists ? 'Archiv als Kopie importiert (Projekt existierte bereits).' : 'Projekt importiert.', 'ok');
          e.target.value = '';
        }} /></label>
        <button className="btn" onClick={async () => { await importProject(createDemoProject()); toast('Demoprojekt angelegt – alle Daten sind als DEMO gekennzeichnet.'); go('/'); }}>Demoprojekt ansehen</button>
      </div>
    </div>
    <div className="card">
      <h2>Auf diesem Gerät</h2>
      {!projects.length ? <p className="muted">Noch keine Projekte.</p> : <div className="table-wrap"><table><thead><tr><th>Projekt</th><th>Zuletzt geändert</th><th /></tr></thead><tbody>
        {projects.map((p) => <tr key={p.id} className={current?.id === p.id ? 'sel' : ''}>
          <td><b>{p.name}</b> {p.demo && <span className="chip warn">DEMO</span>}</td>
          <td>{new Date(p.updatedAt).toLocaleString('de-DE')}</td>
          <td className="num"><button className="btn small primary" onClick={async () => { await openProject(p.id); go('/'); }}>Öffnen</button>{' '}
            <button className="btn small danger" onClick={async () => { if (confirm(`Projekt „${p.name}“ auf diesem Gerät löschen? Eine Kopie auf dem Server bleibt erhalten.`)) await deleteProject(p.id); }}>Löschen</button></td>
        </tr>)}
      </tbody></table></div>}
    </div>
    {auth.token && <div className="card">
      <h2>Auf dem Server ({auth.email ?? 'gekoppeltes Gerät'})</h2>
      <button className="btn" onClick={async () => { try { setRemote(await pullRemoteList()); } catch (e) { toast((e as Error).message, 'error'); } }}>Liste laden</button>
      {remote && <table style={{ marginTop: 10 }}><tbody>{remote.map((r) => <tr key={r.id}><td>{r.name}</td><td>{r.role}</td><td>Rev. {r.revision}</td><td className="num"><button className="btn small" onClick={async () => { try { await downloadProject(r.id); toast('Projekt geladen.', 'ok'); go('/'); } catch (e) { toast((e as Error).message, 'error'); } }}>Laden</button></td></tr>)}</tbody></table>}
    </div>}
    <div className="card mobile-only"><h2>Alle Bereiche</h2><MobileMore /></div>
  </>;
}
