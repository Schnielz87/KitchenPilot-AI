/** Bildhilfen: Verkleinern, Qualitätsprüfung (Schärfe, Helligkeit), Base64 für die KI. */
export interface PhotoQuality { brightness: number; sharpness: number; ok: boolean; hints: string[] }

export async function loadBitmap(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob);
}

export async function resizeJpeg(blob: Blob, maxSide = 1600, quality = 0.85): Promise<Blob> {
  const bmp = await loadBitmap(blob);
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b ?? blob), 'image/jpeg', quality));
}

/** Helligkeit (0–255) und Schärfe (Varianz des Laplace-Filters) auf verkleinertem Graubild. */
export async function photoQuality(blob: Blob): Promise<PhotoQuality> {
  const bmp = await loadBitmap(blob);
  const w = 320; const h = Math.max(1, Math.round((bmp.height / bmp.width) * w));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  let sum = 0;
  for (let i = 0; i < w * h; i++) { const v = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; g[i] = v; sum += v; }
  const brightness = sum / (w * h);
  let s = 0, s2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const lap = g[i - w] + g[i + w] + g[i - 1] + g[i + 1] - 4 * g[i];
    s += lap; s2 += lap * lap; n++;
  }
  const sharpness = n ? s2 / n - (s / n) ** 2 : 0;
  const hints: string[] = [];
  if (brightness < 60) hints.push('Das Foto ist sehr dunkel – bitte Licht einschalten.');
  if (brightness > 225) hints.push('Das Foto ist überbelichtet – Gegenlicht vermeiden.');
  if (sharpness < 60) hints.push('Das Foto wirkt unscharf – Kamera ruhig halten und erneut aufnehmen.');
  return { brightness: Math.round(brightness), sharpness: Math.round(sharpness), ok: hints.length === 0, hints };
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

export function speak(text: string) {
  try { const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* nicht verfügbar */ }
}
