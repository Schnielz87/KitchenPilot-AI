// Setzt Version (und öffentlichen Update-Schlüssel) in den Paketdateien für den Build.
import { readFileSync, writeFileSync } from 'node:fs';
const [version] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/.test(version ?? '')) { console.error('Ungültige Version'); process.exit(1); }
const p = 'apps/desktop/package.json';
const d = JSON.parse(readFileSync(p, 'utf8'));
d.version = version;
d.kitchenpilot = { ...(d.kitchenpilot ?? {}), updatePublicKey: process.env.UPDATE_PUBLIC_KEY ?? '' };
writeFileSync(p, JSON.stringify(d, null, 2) + '\n');
console.log(`Version ${version}`);
