import { useState } from 'react';
import { api } from '../lib/api';
import { toast } from '../lib/store';
import { go } from '../router';

export function PasswordReset({ token }: { token: string }) {
  const [pw, setPw] = useState('');
  return <div className="card" style={{ maxWidth: 480 }}>
    <h1>Neues Passwort festlegen</h1>
    <div className="field"><label>Neues Passwort (mind. 10 Zeichen)</label><input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
    <button className="btn primary" disabled={pw.length < 10 || !token} onClick={async () => { try { await api('POST', '/api/auth/password/reset', { token, password: pw }, { token: null }); toast('Passwort geändert. Bitte neu anmelden.', 'ok'); go('/einstellungen'); } catch (e) { toast((e as Error).message, 'error'); } }}>Speichern</button>
  </div>;
}
