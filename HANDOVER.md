# Übergabe / Wiedereinstieg

- **Aktuelle Version:** 0.1.4-alpha (https://github.com/Schnielz87/KitchenPilot-AI/releases/tag/v0.1.4-alpha)
- **GitHub-Branch:** `develop` (Repository `Schnielz87/KitchenPilot-AI`); `main` = stabil, nur nach Freigabe
- **Letzter relevanter Commit:** siehe `git log -1 develop` (Commit „Dokumentation, CI/CD, Android, Windows …“)
- **Letzter abgeschlossener Masterpunkt:** #053 Projektarchiv & Backups (alle „Erfolgreich getestet“ in MASTER-TODO.md)
- **Aktuell in Bearbeitung:** #069 Gerätetests, #017 Hosting (wartet auf Freigabe). CI/CD (#008) erfolgreich getestet.

## Offene Aufgaben (Priorität)
0. Fotoerfassung (#078) mit echter Küche und ChatGPT testen (Genauigkeit der Schätzungen).
0. „Mit ChatGPT anmelden“ (#075) und Händler-Recherche (#076) mit echtem ChatGPT-Konto auf Android und Windows testen.
1. Entwürfe v0.1.2-alpha und v0.1.3-alpha (aus abgebrochenen Läufen) können gelöscht werden.
2. Auftraggeber: Schlüssel per Workflow „Einmalig: Schlüssel einrichten“ (INSTALLATION.md, 3 Schritte im Browser), Server-Hosting entscheiden.
3. #025 AR-Machbarkeit (ARCore) auf echten Geräten, danach #026.
4. #020 Medien-Synchronisierung (Fotos zum Server).
5. #070 Code-Splitting, #063 Familienmodus-Oberfläche, #046 Preisüberwachung (nach #045).

## Bekannte Fehler
Siehe KNOWN-ISSUES.md.

## Technische Blockaden
Keine Händler-APIs, kein Server-Hosting, keine Signatur-Secrets, keine KI-Schlüssel in der Entwicklungsumgebung (KI nur mit Attrappen getestet).

## Letzte Testergebnisse
Kern 35/35, Server 14/14, Desktop-ChatGPT 4/4, Typprüfung fehlerfrei, Web-Build ok, Browser-Smoke ohne Konsolenfehler, Android-Release-Build lokal ok (TEST-REPORT.md).

## Nächste konkrete Schritte für eine neue Sitzung
```bash
git clone https://github.com/Schnielz87/KitchenPilot-AI && cd KitchenPilot-AI && git checkout develop
ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci && npm run typecheck && npm test
```
Dann CLAUDE.md lesen, MASTER-TODO.md abarbeiten, nach jedem Abschnitt `docs/roadmap.json` + `npm run docs:roadmap`, CHANGELOG, CURRENT-STATUS, PROJECT-STATE.json und diese Datei aktualisieren.

## Benötigte Zugangsdaten (nur Namen – niemals Werte im Repo)
`UPDATE_SIGNING_KEY`, `UPDATE_PUBLIC_KEY` (öffentlich), `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`,
Server: `SERVER_KEK`, `ANTHROPIC_API_KEY`/`OPENAI_API_KEY` (optional), `SMTP_URL`.

## Hinweis Sichtbarkeit
Das Repository ist derzeit **öffentlich**. Der Masterprompt sieht privaten Code vor. Wird es privat gestellt, funktioniert die Update-Prüfung der Apps (öffentliche GitHub-API) nicht mehr → dann Releases in ein separates öffentliches Download-Repo veröffentlichen (`UPDATE_REPO` in `packages/core/src/update.ts` anpassen).
