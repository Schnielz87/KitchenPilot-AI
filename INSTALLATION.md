# Installation & Betrieb

## Endnutzer
Siehe [USER-GUIDE.md](USER-GUIDE.md) → „Installation“. Downloads: GitHub → Releases (`KitchenPilot-AI.apk`, `KitchenPilot-AI-Setup.exe`, `KitchenPilot-AI-Web.zip`, `SHA256SUMS.txt`).

## Server betreiben (Docker)
1. Release-Datei `KitchenPilot-AI-Server.zip` entpacken (enthält `dist/` und `Dockerfile`).
2. `docker build -t kitchenpilot-server .`
3. `docker run -d --name kp -p 8787:8787 -v kp-data:/data --env-file .env kitchenpilot-server`
4. Vor den Container einen TLS-Reverse-Proxy (z. B. Caddy: `kitchenpilot.example.de { reverse_proxy localhost:8787 }`).
5. `.env` nach `server/.env.example` füllen: `PUBLIC_URL`, `CORS_ORIGINS` (Web-Adresse, `https://localhost` für Android, `app://kitchenpilot` für Windows), `SERVER_KEK` (`openssl rand -base64 32`), optional `ANTHROPIC_API_KEY`/`OPENAI_API_KEY`, `SMTP_URL`.
6. Datensicherung: Volume `/data` (SQLite-Datei) täglich sichern, z. B. `sqlite3 /data/kitchenpilot.db ".backup /backup/kp-$(date +%F).db"`.

## Web-App veröffentlichen
- Automatisch: GitHub → Settings → Pages → Source „GitHub Actions“ aktivieren; jeder Release auf `main` veröffentlicht die Web-App.
- Manuell: `KitchenPilot-AI-Web.zip` auf einen beliebigen statischen Webserver (HTTPS) entpacken.

## Einmalige Einrichtung im GitHub-Repository (Auftraggeber)
| Art | Name | Zweck |
|---|---|---|
| Secret | `UPDATE_SIGNING_KEY` | privater Ed25519-Schlüssel für signierte Updates (`node scripts/generate-keys.mjs`) |
| Variable | `UPDATE_PUBLIC_KEY` | zugehöriger öffentlicher Schlüssel (wird in die Apps eingebaut) |
| Secret | `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | dauerhafte Android-Signatur |
| Variable | `DEFAULT_SERVER_URL` | voreingestellte Serveradresse in den Apps (optional) |
| Environment | `release-stable` | erforderliche Prüfer für stabile Releases eintragen |

Ohne diese Secrets entstehen Testversionen: Android-APK mit Debug-Signatur, unsignierte Prüfsummen → automatische Updates in den Apps sind dann deaktiviert (manuelle Installation funktioniert).
**Wichtig:** Den Android-Keystore nie verlieren oder ändern – sonst sind Updates bestehender Installationen unmöglich.
