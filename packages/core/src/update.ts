/**
 * Update-Prüfung über GitHub Releases (§38). Plattformneutral:
 *  - Versionen nach SemVer, Kanäle dev < alpha < beta < stable.
 *  - Jede Release enthält SHA256SUMS.txt und SHA256SUMS.txt.sig (Ed25519, Base64).
 *  - Eine Datei wird nur installiert, wenn Signatur UND Prüfsumme stimmen.
 */
import * as ed from '@noble/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import { sha512 } from '@noble/hashes/sha512';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';

// @noble/ed25519 v2 benötigt eine synchrone SHA-512-Implementierung
(ed.etc as { sha512Sync?: (...m: Uint8Array[]) => Uint8Array }).sha512Sync = (...m) => sha512(ed.etc.concatBytes(...m));

export const UPDATE_REPO = 'Schnielz87/KitchenPilot-AI';
export const ASSET_NAMES = {
  apk: 'KitchenPilot-AI.apk',
  windowsSetup: 'KitchenPilot-AI-Setup.exe',
  web: 'KitchenPilot-AI-Web.zip',
  sums: 'SHA256SUMS.txt',
  sig: 'SHA256SUMS.txt.sig',
} as const;

export type Channel = 'dev' | 'alpha' | 'beta' | 'stable';

export interface SemVer { major: number; minor: number; patch: number; pre: string[] }

export function parseVersion(v: string): SemVer | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/.exec(v.trim());
  if (!m) return null;
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.') : [] };
}

export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) throw new Error(`Ungültige Version: ${!x ? a : b}`);
  for (const k of ['major', 'minor', 'patch'] as const) if (x[k] !== y[k]) return x[k] - y[k];
  if (!x.pre.length || !y.pre.length) return (x.pre.length ? -1 : 0) - (y.pre.length ? -1 : 0);
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);
    if (pn && qn && +p !== +q) return +p - +q;
    if (pn !== qn) return pn ? -1 : 1;
    if (p !== q) return p < q ? -1 : 1;
  }
  return 0;
}

export function channelOf(version: string): Channel {
  const v = parseVersion(version);
  if (!v || !v.pre.length) return 'stable';
  const tag = v.pre[0];
  return tag === 'alpha' ? 'alpha' : tag === 'beta' ? 'beta' : 'dev';
}

const RANK: Record<Channel, number> = { dev: 0, alpha: 1, beta: 2, stable: 3 };

export interface ReleaseInfo {
  tag: string;
  version: string;
  name: string;
  publishedAt: string;
  notes: string;
  prerelease: boolean;
  assets: { name: string; url: string; size: number }[];
}

/** GitHub-API-Antwort → ReleaseInfo. */
export function parseGithubReleases(json: unknown): ReleaseInfo[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((r: Record<string, unknown>) => {
    const tag = String(r.tag_name ?? '');
    const version = tag.replace(/^kitchenpilot-v|^v/, '');
    if (!parseVersion(version) || r.draft) return [];
    return [{
      tag, version, name: String(r.name ?? tag), publishedAt: String(r.published_at ?? ''), notes: String(r.body ?? ''), prerelease: !!r.prerelease,
      assets: ((r.assets as Record<string, unknown>[]) ?? []).map((a) => ({ name: String(a.name), url: String(a.browser_download_url), size: Number(a.size ?? 0) })),
    }];
  });
}

/** Neueste Version, die für den gewählten Kanal freigegeben ist (stable-Nutzer sehen nur stable). */
export function latestFor(releases: ReleaseInfo[], channel: Channel): ReleaseInfo | null {
  const ok = releases.filter((r) => RANK[channelOf(r.version)] >= RANK[channel]);
  return ok.sort((a, b) => compareVersions(b.version, a.version))[0] ?? null;
}

export function isNewer(candidate: string, installed: string): boolean {
  return compareVersions(candidate, installed) > 0;
}

export function parseSums(text: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const r = /^([0-9a-f]{64})\s+\*?(.+)$/i.exec(line.trim());
    if (r) m.set(r[2].trim(), r[1].toLowerCase());
  }
  return m;
}

export function sha256Hex(data: Uint8Array): string {
  return bytesToHex(sha256(data));
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = typeof atob === 'function' ? atob(b64.trim()) : Buffer.from(b64.trim(), 'base64').toString('binary');
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export interface VerifyResult { ok: boolean; reason: string }

/**
 * Prüft eine heruntergeladene Datei: (1) Signatur der Prüfsummenliste mit dem in der App
 * hinterlegten öffentlichen Schlüssel, (2) SHA-256 der Datei gegen die Liste.
 */
export function verifyDownload(opts: { fileName: string; data: Uint8Array; sumsText: string; sigBase64: string | null; publicKeyHex: string | null }): VerifyResult {
  if (!opts.publicKeyHex) return { ok: false, reason: 'Kein Update-Signaturschlüssel in dieser App-Version hinterlegt – automatische Installation deaktiviert.' };
  if (!opts.sigBase64) return { ok: false, reason: 'Release ist nicht signiert.' };
  let sigOk = false;
  try { sigOk = ed.verify(b64ToBytes(opts.sigBase64), utf8ToBytes(opts.sumsText), opts.publicKeyHex); } catch { sigOk = false; }
  if (!sigOk) return { ok: false, reason: 'Signatur der Prüfsummen ungültig – Update abgelehnt.' };
  const expected = parseSums(opts.sumsText).get(opts.fileName);
  if (!expected) return { ok: false, reason: `Keine Prüfsumme für ${opts.fileName}.` };
  const actual = sha256Hex(opts.data);
  if (actual !== expected) return { ok: false, reason: 'Prüfsumme stimmt nicht – Datei beschädigt oder manipuliert. Update abgelehnt.' };
  return { ok: true, reason: 'Signatur und Prüfsumme gültig.' };
}

export { ed };

/** Nur Signaturprüfung der Prüfsummenliste (wenn der Hash nativ berechnet wurde, z. B. Android). */
export function verifySignedSums(sumsText: string, sigBase64: string | null, publicKeyHex: string | null): VerifyResult {
  if (!publicKeyHex) return { ok: false, reason: 'Kein Update-Signaturschlüssel in dieser App-Version hinterlegt – automatische Installation deaktiviert.' };
  if (!sigBase64) return { ok: false, reason: 'Release ist nicht signiert.' };
  try { return ed.verify(b64ToBytes(sigBase64), utf8ToBytes(sumsText), publicKeyHex) ? { ok: true, reason: 'Signatur gültig.' } : { ok: false, reason: 'Signatur der Prüfsummen ungültig – Update abgelehnt.' }; }
  catch { return { ok: false, reason: 'Signatur der Prüfsummen ungültig – Update abgelehnt.' }; }
}

export function verifyHash(sumsText: string, fileName: string, sha256HexValue: string): VerifyResult {
  const expected = parseSums(sumsText).get(fileName);
  if (!expected) return { ok: false, reason: `Keine Prüfsumme für ${fileName}.` };
  return expected === sha256HexValue.toLowerCase() ? { ok: true, reason: 'Prüfsumme gültig.' } : { ok: false, reason: 'Prüfsumme stimmt nicht – Datei beschädigt oder manipuliert. Update abgelehnt.' };
}
