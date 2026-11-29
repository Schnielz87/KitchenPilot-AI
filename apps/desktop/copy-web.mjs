// Kopiert den Web-Build (apps/web/dist) in die Desktop-App.
import { cpSync, existsSync, rmSync } from 'node:fs';
const src = new URL('../web/dist/', import.meta.url);
const dst = new URL('./web/', import.meta.url);
if (!existsSync(src)) { console.error('Bitte zuerst den Web-Build erstellen: npm run build -w @kitchenpilot/web'); process.exit(1); }
rmSync(dst, { recursive: true, force: true });
cpSync(src, dst, { recursive: true });
console.log('Web-Build kopiert.');
