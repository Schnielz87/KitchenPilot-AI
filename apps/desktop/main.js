/**
 * KitchenPilot AI – Windows-Anwendung (Electron).
 * - Oberfläche = Web-Build, ausgeliefert über das eigene Schema app://kitchenpilot (stabile Herkunft für IndexedDB/CORS)
 * - Geheimnisse (API-Schlüssel) mit safeStorage (Windows: DPAPI) in %APPDATA%
 * - Updates über GitHub Releases (electron-updater, SHA-512) + zusätzliche Ed25519-Signaturprüfung der Prüfsummen
 * - Nutzerdaten liegen ausschließlich in %APPDATA% und bleiben bei Updates erhalten
 */
import { app, BrowserWindow, dialog, ipcMain, net, protocol, safeStorage, session, shell } from 'electron';
import electronUpdater from 'electron-updater';
import * as ed from '@noble/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import { sha512 } from '@noble/hashes/sha512';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';
import { createChatGptAuth } from './chatgpt.js';
import { pathToFileURL } from 'node:url';

const { autoUpdater } = electronUpdater;
ed.etc.sha512Sync = (...m) => sha512(ed.etc.concatBytes(...m));
// Gebündelt als CommonJS (dist/main.cjs): __dirname = dist/
const here = join(__dirname, '..');
const WEB = join(here, 'web');
const pkg = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'));
const UPDATE_PUBLIC_KEY = pkg.kitchenpilot?.updatePublicKey || '';
const REPO = 'Schnielz87/KitchenPilot-AI';

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();

let main = null;

function createWindow(hash = '') {
  const win = new BrowserWindow({
    width: 1600, height: 1000, minWidth: 1024, minHeight: 680, title: 'KitchenPilot AI', backgroundColor: '#0f1b2a', show: false,
    icon: join(here, 'web', 'icon-512.png'),
    webPreferences: { preload: join(here, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true },
  });
  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());
  win.loadURL(`app://kitchenpilot/index.html${hash}`);
  // Externe Links im Standardbrowser öffnen, Navigation weg von der App verhindern
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url) || url.startsWith('mailto:')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://kitchenpilot/')) { e.preventDefault(); if (/^https?:\/\//.test(url) || url.startsWith('mailto:')) shell.openExternal(url); } });
  return win;
}

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const url = new URL(req.url);
    let p = decodeURIComponent(url.pathname);
    if (p === '/' || p === '') p = '/index.html';
    const file = normalize(join(WEB, p));
    if (!file.startsWith(WEB + sep)) return new Response('Forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  session.defaultSession.webRequest.onHeadersReceived((d, cb) => {
    if (!d.url.startsWith('app://')) return cb({ responseHeaders: d.responseHeaders });
    cb({ responseHeaders: { ...d.responseHeaders, 'Content-Security-Policy': ["default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https: http://localhost:* http://127.0.0.1:*; worker-src 'self' blob:"] } });
  });
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(['media', 'clipboard-sanitized-write', 'fullscreen'].includes(permission)));
  main = createWindow();
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
});

app.on('second-instance', () => { if (main) { if (main.isMinimized()) main.restore(); main.focus(); } });
app.on('window-all-closed', () => app.quit());

// ------------------------------------------------------------------ Geheimnisse (DPAPI)
const secretsFile = () => join(app.getPath('userData'), 'secrets.json');
async function readSecrets() { try { return JSON.parse(await readFile(secretsFile(), 'utf8')); } catch { return {}; } }
async function secretGet(name) {
  const s = await readSecrets();
  if (!s[name] || !safeStorage.isEncryptionAvailable()) return null;
  try { return safeStorage.decryptString(Buffer.from(s[name], 'base64')); } catch { return null; }
}
async function secretSet(name, value) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows-Verschlüsselung (DPAPI) nicht verfügbar.');
  const s = await readSecrets();
  if (value === null) delete s[name]; else s[name] = safeStorage.encryptString(value).toString('base64');
  await mkdir(app.getPath('userData'), { recursive: true });
  await writeFile(secretsFile(), JSON.stringify(s), { mode: 0o600 });
}
ipcMain.handle('secret:available', () => safeStorage.isEncryptionAvailable());
ipcMain.handle('secret:get', async (_e, name) => {
  const s = await readSecrets();
  if (!s[name] || !safeStorage.isEncryptionAvailable()) return null;
  try { return safeStorage.decryptString(Buffer.from(s[name], 'base64')); } catch { return null; }
});
ipcMain.handle('secret:set', async (_e, name, value) => {
  if (!safeStorage.isEncryptionAvailable()) return false;
  const s = await readSecrets();
  if (value === null) delete s[name]; else s[name] = safeStorage.encryptString(value).toString('base64');
  await mkdir(app.getPath('userData'), { recursive: true });
  await writeFile(secretsFile(), JSON.stringify(s), { mode: 0o600 });
  return true;
});

// ------------------------------------------------------------------ Mit ChatGPT anmelden
const plainFile = () => join(app.getPath('userData'), 'chatgpt.json');
const plainStore = {
  get: async (k) => { try { return JSON.parse(await readFile(plainFile(), 'utf8'))[k] ?? null; } catch { return null; } },
  set: async (k, v) => { let o = {}; try { o = JSON.parse(await readFile(plainFile(), 'utf8')); } catch { /* neu */ } o[k] = v; await mkdir(app.getPath('userData'), { recursive: true }); await writeFile(plainFile(), JSON.stringify(o)); },
};
const chatgpt = createChatGptAuth({
  store: { get: secretGet, set: secretSet }, plain: plainStore,
  openExternal: (url) => shell.openExternal(url), fetchFn: (u, o) => net.fetch(u, o),
  onChange: (st) => { for (const w of BrowserWindow.getAllWindows()) w.webContents.send('chatgpt:change', st); },
});
app.whenReady().then(() => chatgpt.init());
ipcMain.handle('chatgpt:status', () => chatgpt.status());
ipcMain.handle('chatgpt:signIn', async () => { chatgpt.signIn(); return chatgpt.status(); });
ipcMain.handle('chatgpt:cancel', async () => { await chatgpt.cancel(); return chatgpt.status(); });
ipcMain.handle('chatgpt:signOut', () => chatgpt.signOut());
ipcMain.handle('chatgpt:welcome', () => chatgpt.markWelcomeShown());
ipcMain.handle('chatgpt:token', async () => { try { return { ok: true, token: await chatgpt.accessToken() }; } catch (e) { return { ok: false, error: e.message }; } });

// ------------------------------------------------------------------ KI-Anfragen über den Hauptprozess (keine CORS-Sperren)
const NET_HOSTS = new Set(['api.openai.com', 'api.anthropic.com', 'generativelanguage.googleapis.com']);
ipcMain.handle('net:fetch', async (_e, req) => {
  const u = new URL(String(req?.url ?? ''));
  if (u.protocol !== 'https:' || !NET_HOSTS.has(u.hostname)) throw new Error('Ziel nicht erlaubt.');
  const r = await net.fetch(u.toString(), { method: String(req.method ?? 'GET'), headers: req.headers ?? {}, body: req.body ?? undefined });
  return { status: r.status, headers: Object.fromEntries(r.headers.entries()), body: await r.text() };
});

// ------------------------------------------------------------------ Dateien, Fenster
ipcMain.handle('file:save', async (e, name, data) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showSaveDialog(win, { defaultPath: join(app.getPath('documents'), name) });
  if (r.canceled || !r.filePath) return null;
  await writeFile(r.filePath, Buffer.from(data));
  return r.filePath;
});
ipcMain.on('window:fullscreen', (e) => { const w = BrowserWindow.fromWebContents(e.sender); if (w) w.setFullScreen(!w.isFullScreen()); });
ipcMain.on('window:chat', () => { const w = createWindow('#/berater'); w.setSize(720, 900); });

// ------------------------------------------------------------------ Updates
let pending = null;
ipcMain.handle('update:check', async (_e, channel) => {
  try {
    autoUpdater.allowPrerelease = channel !== 'stable';
    autoUpdater.allowDowngrade = false;
    const r = await autoUpdater.checkForUpdates();
    const v = r?.updateInfo?.version;
    pending = r?.updateInfo ?? null;
    return { available: !!v && r.isUpdateAvailable !== false && v !== app.getVersion(), version: v, notes: typeof r?.updateInfo?.releaseNotes === 'string' ? r.updateInfo.releaseNotes : '' };
  } catch (err) { return { available: false, error: String(err?.message ?? err) }; }
});

async function fetchText(url) {
  const r = await net.fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

ipcMain.handle('update:install', async (e) => {
  try {
    if (!UPDATE_PUBLIC_KEY) return { ok: false, message: 'Diese Version enthält keinen Update-Signaturschlüssel. Bitte die neue Version manuell von GitHub installieren.' };
    autoUpdater.allowPrerelease = true;
    const r = await autoUpdater.checkForUpdates();
    if (!r?.isUpdateAvailable) return { ok: false, message: 'Kein Update verfügbar.' };
    autoUpdater.on('download-progress', (p) => e.sender.send('update:progress', Math.round(p.percent)));
    const files = await autoUpdater.downloadUpdate();
    const file = files?.find((f) => f.endsWith('.exe'));
    if (!file) return { ok: false, message: 'Installationsdatei nicht gefunden.' };
    // Zusätzliche Prüfung: Ed25519-signierte Prüfsummenliste der Release
    const tag = `v${r.updateInfo.version}`;
    const base = `https://github.com/${REPO}/releases/download/${tag}`;
    const sums = await fetchText(`${base}/SHA256SUMS.txt`);
    const sig = (await fetchText(`${base}/SHA256SUMS.txt.sig`)).trim();
    const sigOk = ed.verify(Buffer.from(sig, 'base64'), utf8ToBytes(sums), UPDATE_PUBLIC_KEY);
    if (!sigOk) return { ok: false, message: 'Signatur der Prüfsummen ungültig – Update abgelehnt.' };
    const expected = sums.split(/\r?\n/).map((l) => l.trim().split(/\s+\*?/)).find(([, n]) => n === 'KitchenPilot-AI-Setup.exe')?.[0];
    const actual = bytesToHex(sha256(await readFile(file)));
    if (!expected || expected.toLowerCase() !== actual) return { ok: false, message: 'Prüfsumme stimmt nicht – Update abgelehnt.' };
    setTimeout(() => autoUpdater.quitAndInstall(false, true), 800);
    return { ok: true, message: 'Update geprüft – die Anwendung wird neu gestartet. Ihre Projekte bleiben erhalten.' };
  } catch (err) {
    return { ok: false, message: `Update fehlgeschlagen: ${err?.message ?? err}. Die bisherige Version bleibt unverändert installiert.` };
  }
});

void existsSync;
