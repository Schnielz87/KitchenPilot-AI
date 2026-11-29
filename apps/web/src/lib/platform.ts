/**
 * Plattformschicht: Web/PWA, Android (Capacitor) und Windows (Electron) teilen die Oberfläche.
 * Gerätespezifisches (sichere Schlüsselablage, Updates, Dateien) läuft über diese Schnittstelle.
 */
import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';

declare const __APP_VERSION__: string;
declare const __UPDATE_PUBKEY__: string;
declare const __DEFAULT_SERVER__: string;

export const APP_VERSION = __APP_VERSION__;
export const UPDATE_PUBLIC_KEY = __UPDATE_PUBKEY__ || null;
export const DEFAULT_SERVER = __DEFAULT_SERVER__;

/** Von der Electron-Preload-Datei bereitgestellt (apps/desktop/preload.cjs). */
export interface DesktopBridge {
  platform: 'windows' | 'mac' | 'linux';
  secretGet(name: string): Promise<string | null>;
  secretSet(name: string, value: string | null): Promise<boolean>;
  secureAvailable(): Promise<boolean>;
  checkUpdate(channel: string): Promise<{ available: boolean; version?: string; notes?: string; error?: string }>;
  installUpdate(): Promise<{ ok: boolean; message: string }>;
  onUpdateProgress(cb: (pct: number) => void): void;
  saveFile(name: string, data: Uint8Array): Promise<string | null>;
  chatgpt: ChatGptBridge;
  netFetch(req: { url: string; method: string; headers: Record<string, string>; body?: string }): Promise<{ status: number; headers: Record<string, string>; body: string }>;
  toggleFullscreen(): void;
  openChatWindow(): void;
}

interface SecurePlugin {
  get(o: { key: string }): Promise<{ value: string | null }>;
  set(o: { key: string; value: string | null }): Promise<void>;
}
interface UpdaterPlugin {
  download(o: { url: string; fileName: string }): Promise<{ path: string; sha256: string; size: number }>;
  install(o: { path: string }): Promise<void>;
  canInstall(): Promise<{ allowed: boolean }>;
  openInstallSettings(): Promise<void>;
  addListener(event: 'progress', cb: (e: { percent: number }) => void): Promise<{ remove: () => void }>;
}
interface DevicePlugin {
  capabilities(): Promise<{ arcore: string; depth: boolean; camera: boolean; sdk: number; model: string }>;
}

export interface ChatGptStatus { phase: 'signedOut' | 'inProgress' | 'signedIn' | 'error'; error: string; email: string; welcomeShown: boolean }
export interface ChatGptBridge {
  status(): Promise<ChatGptStatus>;
  signIn(): Promise<ChatGptStatus>;
  cancel(): Promise<ChatGptStatus>;
  signOut(): Promise<ChatGptStatus>;
  markWelcomeShown(): Promise<void>;
  accessToken(): Promise<string>;
  onChange(cb: (s: ChatGptStatus) => void): void;
}
interface ChatGptPlugin {
  status(): Promise<ChatGptStatus>; signIn(): Promise<ChatGptStatus>; cancel(): Promise<ChatGptStatus>; signOut(): Promise<ChatGptStatus>;
  markWelcomeShown(): Promise<void>; accessToken(): Promise<{ accessToken: string }>;
  addListener(e: 'change', cb: (s: ChatGptStatus) => void): Promise<{ remove: () => void }>;
}
const KpChatGpt = registerPlugin<ChatGptPlugin>('KpChatGpt');

export const KpSecure = registerPlugin<SecurePlugin>('KpSecure');
export const KpUpdater = registerPlugin<UpdaterPlugin>('KpUpdater');
export const KpDevice = registerPlugin<DevicePlugin>('KpDevice');

export const desktop: DesktopBridge | undefined = (globalThis as { kitchenpilotDesktop?: DesktopBridge }).kitchenpilotDesktop;

export type PlatformKind = 'android' | 'windows' | 'web';

export function platform(): PlatformKind {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') return 'android';
  if (desktop) return 'windows';
  return 'web';
}

export const PLATFORM_LABEL: Record<PlatformKind, string> = { android: 'Android-App', windows: 'Windows-Anwendung', web: 'Web-App' };

// ------------------------------------------------------------ Mit ChatGPT anmelden (nur Android/Windows: Loopback-Rückruf nötig)

let chatgptListener: { remove: () => void } | null = null;
export function chatgptBridge(): ChatGptBridge | null {
  const p = platform();
  if (p === 'windows' && desktop?.chatgpt) return desktop.chatgpt;
  if (p === 'android') return {
    status: () => KpChatGpt.status(), signIn: () => KpChatGpt.signIn(), cancel: () => KpChatGpt.cancel(), signOut: () => KpChatGpt.signOut(),
    markWelcomeShown: () => KpChatGpt.markWelcomeShown(), accessToken: async () => (await KpChatGpt.accessToken()).accessToken,
    onChange: (cb) => { chatgptListener?.remove(); void KpChatGpt.addListener('change', cb).then((l) => { chatgptListener = l; }); },
  };
  return null;
}

// ------------------------------------------------------------ Geheimnisse (API-Schlüssel)

export interface SecretStore { secure: boolean; label: string; get(k: string): Promise<string | null>; set(k: string, v: string | null): Promise<void> }

export function secretStore(): SecretStore {
  const p = platform();
  if (p === 'android') return { secure: true, label: 'Android Keystore', get: async (key) => (await KpSecure.get({ key })).value, set: async (key, value) => { await KpSecure.set({ key, value }); } };
  if (p === 'windows' && desktop) return { secure: true, label: 'Windows-Datenschutz-API (DPAPI)', get: (k) => desktop.secretGet(k), set: async (k, v) => { await desktop.secretSet(k, v); } };
  // Browser: kein sicherer Speicher. Schlüssel nur für die laufende Sitzung (Tab).
  return {
    secure: false, label: 'Nur diese Browsersitzung (wird beim Schließen gelöscht)',
    get: async (k) => { try { return sessionStorage.getItem(`kp-secret:${k}`); } catch { return null; } },
    set: async (k, v) => { try { v === null ? sessionStorage.removeItem(`kp-secret:${k}`) : sessionStorage.setItem(`kp-secret:${k}`, v); } catch { /* privat */ } },
  };
}

// ------------------------------------------------------------ Gerätefähigkeiten (§6.1)

export interface Capability { id: string; label: string; available: boolean | 'unknown'; note: string }

export async function detectCapabilities(): Promise<Capability[]> {
  const p = platform();
  const caps: Capability[] = [];
  const md = navigator.mediaDevices;
  let cams = 0;
  try { cams = md?.enumerateDevices ? (await md.enumerateDevices()).filter((d) => d.kind === 'videoinput').length : 0; } catch { /* */ }
  caps.push({ id: 'camera', label: 'Kamera (Fotos, Video, QR-Code)', available: p === 'android' ? true : cams > 0 ? true : md ? 'unknown' : false, note: cams ? `${cams} Kamera(s) gefunden` : 'Foto-Upload aus Datei immer möglich' });
  caps.push({ id: 'photo-reference', label: 'Foto mit Referenzobjekt (A4, Karte, Marker)', available: true, note: 'Schätzung (gelb), ersetzt keine Messung' });
  caps.push({ id: 'manual', label: 'Manuelle Bemaßung (Maßband/Laser)', available: true, note: 'Einzige Methode für bestätigte Maße (grün)' });
  let xr: boolean | 'unknown' = false;
  try { xr = (navigator as { xr?: { isSessionSupported(m: string): Promise<boolean> } }).xr ? await (navigator as unknown as { xr: { isSessionSupported(m: string): Promise<boolean> } }).xr.isSessionSupported('immersive-ar') : false; } catch { xr = 'unknown'; }
  if (p === 'android') {
    try {
      const c = await KpDevice.capabilities();
      caps.push({ id: 'arcore', label: 'Google ARCore', available: c.arcore === 'supported' ? true : c.arcore === 'unknown' ? 'unknown' : false, note: `Status: ${c.arcore}. AR-Vermessung ist in Vorbereitung (Master #031).` });
      caps.push({ id: 'depth', label: 'Tiefensensor / Depth API', available: c.depth, note: c.depth ? 'Tiefenkamera erkannt' : 'Kein Tiefensensor gemeldet' });
    } catch { caps.push({ id: 'arcore', label: 'Google ARCore', available: 'unknown', note: 'Geräteprüfung nicht verfügbar' }); }
  } else {
    caps.push({ id: 'webxr', label: 'WebXR-AR im Browser', available: xr, note: 'Nur Vorschau; Vermessung über die Android-App' });
  }
  caps.push({ id: 'lidar', label: 'LiDAR', available: false, note: 'Auf Android-Geräten praktisch nicht verfügbar; iOS (RoomPlan) später' });
  const bt = !!(navigator as { bluetooth?: unknown }).bluetooth;
  caps.push({ id: 'laser', label: 'Bluetooth-Laserentfernungsmesser', available: bt ? 'unknown' : false, note: 'Anbindung kompatibler Geräte geplant (Master #034); Werte bis dahin manuell eintragen' });
  return caps;
}

// ------------------------------------------------------------ Dateien

export async function saveBytes(name: string, data: Uint8Array, mime: string): Promise<string> {
  if (desktop) {
    const path = await desktop.saveFile(name, data);
    return path ? `Gespeichert: ${path}` : 'Speichern abgebrochen.';
  }
  const blob = new Blob([data as BlobPart], { type: mime });
  if (platform() === 'android' && (navigator as { canShare?: (d: unknown) => boolean }).canShare?.({ files: [new File([blob], name, { type: mime })] })) {
    try { await navigator.share({ files: [new File([blob], name, { type: mime })], title: name }); return 'Datei geteilt.'; } catch { /* abgebrochen → Download */ }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return `Download gestartet: ${name}`;
}

export function deviceName(): string {
  const p = platform();
  const ua = navigator.userAgent;
  if (p === 'android') return /Android [\d.]+; ([^;)]+)/.exec(ua)?.[1]?.trim() ?? 'Android-Gerät';
  if (p === 'windows') return 'Windows-PC';
  return /Mobile/.test(ua) ? 'Mobiler Browser' : 'Browser';
}

// ------------------------------------------------------------ Native HTTP-Anfragen (KI-Anbieter)

function headersOf(h?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!h) return out;
  new Headers(h).forEach((v, k) => { out[k] = v; });
  return out;
}

function toResponse(status: number, headers: Record<string, string>, body: string): Response {
  const noBody = status === 204 || status === 304;
  return new Response(noBody ? null : body, { status, headers });
}

/**
 * fetch für KI-Anfragen: Android über die native HTTP-Schicht (CapacitorHttp), Windows über den Hauptprozess.
 * So gibt es keine Browser-CORS-Sperren (wie in der Mathe-/Englisch-App, die nativ anfragen).
 */
export function nativeFetch(): typeof fetch {
  const p = platform();
  if (p === 'android') return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const headers = headersOf(init?.headers);
    const raw = typeof init?.body === 'string' ? init.body : undefined;
    let data: unknown = raw;
    if (raw && /json/i.test(headers['content-type'] ?? '')) { try { data = JSON.parse(raw); } catch { data = raw; } }
    const r = await CapacitorHttp.request({ url, method: init?.method ?? 'GET', headers, data, responseType: 'text', connectTimeout: 30000, readTimeout: 300000 });
    const body = typeof r.data === 'string' ? r.data : JSON.stringify(r.data ?? '');
    return toResponse(r.status, Object.fromEntries(Object.entries(r.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)])), body);
  }) as typeof fetch;
  if (p === 'windows' && desktop?.netFetch) return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const r = await desktop!.netFetch({ url, method: init?.method ?? 'GET', headers: headersOf(init?.headers), body: typeof init?.body === 'string' ? init.body : undefined });
    return toResponse(r.status, r.headers, r.body);
  }) as typeof fetch;
  return fetch.bind(globalThis);
}
