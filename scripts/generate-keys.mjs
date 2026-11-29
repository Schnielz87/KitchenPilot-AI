// Alternative für Entwickler. Empfohlen ist der Workflow „Einmalig: Schlüssel einrichten“ (INSTALLATION.md).
// Einmalig lokal ausführen (NICHT in der CI): erzeugt das Ed25519-Schlüsselpaar für signierte Updates.
// Den privaten Schlüssel als GitHub-Secret UPDATE_SIGNING_KEY speichern, den öffentlichen als Variable UPDATE_PUBLIC_KEY.
import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha512';
ed.etc.sha512Sync = (...m) => sha512(ed.etc.concatBytes(...m));
const priv = ed.utils.randomPrivateKey();
console.log('Secret  UPDATE_SIGNING_KEY =', Buffer.from(priv).toString('hex'));
console.log('Variable UPDATE_PUBLIC_KEY =', Buffer.from(ed.getPublicKey(priv)).toString('hex'));
console.log('\nAndroid-Signaturschlüssel (einmalig, gut aufbewahren!):');
console.log('  keytool -genkeypair -v -keystore kitchenpilot.jks -alias kitchenpilot -keyalg RSA -keysize 4096 -validity 36500');
console.log('  base64 -w0 kitchenpilot.jks   # → Secret ANDROID_KEYSTORE_BASE64');
console.log('  Secrets ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS (kitchenpilot), ANDROID_KEY_PASSWORD setzen.');
