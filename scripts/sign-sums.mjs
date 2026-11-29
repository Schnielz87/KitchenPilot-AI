// Erzeugt SHA256SUMS.txt für alle Dateien eines Ordners und signiert sie mit Ed25519.
// Schlüssel: Umgebungsvariable UPDATE_SIGNING_KEY (64 Hex-Zeichen, privater Schlüssel). Nie im Repository!
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha512';

ed.etc.sha512Sync = (...m) => sha512(ed.etc.concatBytes(...m));
const dir = process.argv[2];
if (!dir) { console.error('Aufruf: node scripts/sign-sums.mjs <ordner>'); process.exit(1); }
const files = readdirSync(dir).filter((f) => statSync(join(dir, f)).isFile() && !f.startsWith('SHA256SUMS')).sort();
const sums = files.map((f) => `${createHash('sha256').update(readFileSync(join(dir, f))).digest('hex')}  ${f}`).join('\n') + '\n';
writeFileSync(join(dir, 'SHA256SUMS.txt'), sums);
const key = process.env.UPDATE_SIGNING_KEY?.trim();
if (key && /^[0-9a-f]{64}$/i.test(key)) {
  writeFileSync(join(dir, 'SHA256SUMS.txt.sig'), Buffer.from(ed.sign(new TextEncoder().encode(sums), key)).toString('base64') + '\n');
  console.log(`Signiert (öffentlicher Schlüssel ${Buffer.from(ed.getPublicKey(key)).toString('hex')}).`);
} else {
  console.log('UPDATE_SIGNING_KEY nicht gesetzt – Prüfsummen unsigniert (automatische Updates in den Apps deaktiviert).');
}
console.log(sums);
