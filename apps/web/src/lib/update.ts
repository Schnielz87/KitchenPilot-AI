/** Update-Prüfung (GitHub Releases des öffentlichen Repos) und Installation je Plattform. */
import { ASSET_NAMES, isNewer, latestFor, parseGithubReleases, UPDATE_REPO, verifyHash, verifySignedSums, type Channel, type ReleaseInfo } from '@kitchenpilot/core';
import { CapacitorHttp } from '@capacitor/core';
import { APP_VERSION, desktop, KpUpdater, platform, UPDATE_PUBLIC_KEY } from './platform';
import { getState, setSettings } from './store';

export interface UpdateStatus { installed: string; latest: ReleaseInfo | null; available: boolean; checkedAt: string; error?: string }

/** Release-Datei byte-genau laden (Android: als Binärdaten über die native HTTP-Schicht, dann UTF-8). */
async function getFileText(url: string): Promise<string> {
  if (platform() === 'android') {
    const r = await CapacitorHttp.get({ url, responseType: 'arraybuffer', headers: { Accept: 'application/octet-stream' } });
    if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
    if (typeof r.data !== 'string') throw new Error('Unerwartetes Download-Format.');
    const bin = atob(r.data.replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }
  const r = await fetch(url, { headers: { Accept: 'application/octet-stream' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return new TextDecoder('utf-8').decode(new Uint8Array(await r.arrayBuffer()));
}

async function getText(url: string): Promise<string> {
  if (platform() === 'android') {
    const r = await CapacitorHttp.get({ url, responseType: 'text', headers: { Accept: 'application/vnd.github+json' } });
    if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
    return typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
  }
  const r = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

export async function checkForUpdate(channel: Channel = getState().settings.updateChannel): Promise<UpdateStatus> {
  const checkedAt = new Date().toISOString();
  setSettings({ lastUpdateCheck: checkedAt });
  try {
    const releases = parseGithubReleases(JSON.parse(await getText(`https://api.github.com/repos/${UPDATE_REPO}/releases?per_page=30`)));
    const latest = latestFor(releases, channel);
    return { installed: APP_VERSION, latest, available: !!latest && isNewer(latest.version, APP_VERSION.replace(/-dev$/, '-dev.0')), checkedAt };
  } catch (e) {
    return { installed: APP_VERSION, latest: null, available: false, checkedAt, error: `Update-Prüfung fehlgeschlagen: ${(e as Error).message}` };
  }
}

/** Android: Download nativ, Prüfsumme nativ, Signatur in JS; Installation über Paketinstaller (Nutzer bestätigt). */
export async function installAndroid(rel: ReleaseInfo, onProgress: (p: number) => void): Promise<string> {
  const apk = rel.assets.find((a) => a.name === ASSET_NAMES.apk);
  const sums = rel.assets.find((a) => a.name === ASSET_NAMES.sums);
  const sig = rel.assets.find((a) => a.name === ASSET_NAMES.sig);
  if (!apk || !sums) throw new Error('Release enthält keine APK oder Prüfsummen.');
  const sumsText = await getFileText(sums.url);
  const sigText = sig ? (await getFileText(sig.url)).trim() : null;
  const allowed = await KpUpdater.canInstall();
  if (!allowed.allowed) { await KpUpdater.openInstallSettings(); return 'Bitte erlauben Sie KitchenPilot AI die Installation von Updates und starten Sie das Update erneut.'; }
  const l = await KpUpdater.addListener('progress', (e) => onProgress(e.percent));
  try {
    const dl = await KpUpdater.download({ url: apk.url, fileName: ASSET_NAMES.apk });
    // Prüfsumme wurde nativ berechnet: Signatur der Liste prüfen, dann Hash vergleichen.
    const sigOk = verifySignedSums(sumsText, sigText, UPDATE_PUBLIC_KEY);
    if (!sigOk.ok) throw new Error(sigOk.reason);
    const hashOk = verifyHash(sumsText, ASSET_NAMES.apk, dl.sha256);
    if (!hashOk.ok) throw new Error(hashOk.reason);
    await KpUpdater.install({ path: dl.path });
    return 'Installation gestartet – bitte im Android-Dialog bestätigen. Ihre Projekte bleiben erhalten.';
  } finally { l.remove(); }
}

export async function installWindows(onProgress: (p: number) => void): Promise<string> {
  if (!desktop) throw new Error('Nur in der Windows-Anwendung verfügbar.');
  desktop.onUpdateProgress(onProgress);
  const r = await desktop.installUpdate();
  if (!r.ok) throw new Error(r.message);
  return r.message;
}
