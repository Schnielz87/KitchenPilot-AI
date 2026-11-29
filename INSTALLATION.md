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

## Einmalig: Schlüssel einrichten (nur im Browser, ca. 5 Minuten)

Damit sich die Apps später selbst aktualisieren können, braucht KitchenPilot zwei Schlüssel. GitHub erzeugt sie selbst – Sie müssen nichts installieren und keine Datei aufbewahren.

**Schritt 1 – Zugangsschlüssel (Token) erstellen**
1. Öffnen Sie https://github.com/settings/personal-access-tokens/new
2. **Token name:** `KitchenPilot Einrichtung`
3. **Expiration:** 7 days
4. **Repository access:** „Only select repositories“ → `Schnielz87/KitchenPilot-AI` auswählen
5. **Permissions → Repository permissions:**
   - **Secrets:** Read and write
   - **Variables:** Read and write
6. Ganz unten **Generate token** klicken und den angezeigten Text (beginnt mit `github_pat_`) **kopieren**.

**Schritt 2 – Token im Projekt hinterlegen**
1. Öffnen Sie https://github.com/Schnielz87/KitchenPilot-AI/settings/secrets/actions
2. Klicken Sie **New repository secret**.
3. **Name:** `SETUP_TOKEN`
4. **Secret:** den kopierten Token einfügen.
5. **Add secret** klicken.

**Schritt 3 – Einrichtung starten**
1. Öffnen Sie https://github.com/Schnielz87/KitchenPilot-AI/actions/workflows/setup-keys.yml
2. Rechts auf **Run workflow** und dann auf den grünen Knopf **Run workflow** klicken.
3. Nach ca. 1 Minute erscheint ein grüner Haken. Fertig – GitHub baut danach automatisch eine neue App-Version (ca. 15 Minuten).

**Schritt 4 – Neue App installieren (einmalig)**
Die bisherige Test-App hat einen anderen Schlüssel. Deshalb einmalig:
1. In der alten App: **Export & Sicherung → Projektarchiv → Archiv speichern** (für jedes Projekt, das Sie behalten möchten).
2. Alte App deinstallieren.
3. Neue `KitchenPilot-AI.apk` aus den Releases installieren.
4. **Projekte → Projektarchiv importieren**.

Ab jetzt kommen Updates automatisch (Einstellungen → Updates), ohne Deinstallieren und ohne Datenverlust.

**Gut zu wissen**
- Die Schlüssel liegen verschlüsselt bei GitHub (Settings → Secrets). **Bitte dort nicht löschen** – sonst können installierte Apps keine Updates mehr erhalten.
- Ein zweiter Start der Einrichtung bricht ab und überschreibt nichts.
- Den Token `SETUP_TOKEN` können Sie danach löschen; er läuft ohnehin nach 7 Tagen ab.

## Weitere Einstellungen (optional)
| Art | Name | Zweck |
|---|---|---|
| Variable | `DEFAULT_SERVER_URL` | voreingestellte Serveradresse in den Apps |
| Environment | `release-stable` | erforderliche Prüfer für stabile Releases eintragen |
