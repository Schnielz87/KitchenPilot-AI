# KitchenPilot AI – Hinweise für Claude

- Projektkontext: MASTER-ROADMAP.md (aus `docs/roadmap.json`), HANDOVER.md, CURRENT-STATUS.md. Entwicklung auf `develop`; `main` nur nach Freigabe.
- Fachlogik ausschließlich in `packages/core` (plattformneutral, getestet). Oberfläche `apps/web` dient Web, Android (Capacitor, `apps/web/android`) und Windows (Electron, `apps/desktop`).
- Vertrag (§47): nichts erfinden – keine Preise, Produkte, Maße, Tests, API-Verbindungen. Demodaten kennzeichnen. Unbekannte Kosten = `null`/„offen“. KI ändert Daten nur über `ai/tools.ts` als bestätigte Vorschläge.
- Datenmodell ändern → `SCHEMA_VERSION` + Migration; Server-Migrationen nur anhängen. Updates dürfen nie Daten löschen.
- Keine Geheimnisse in Code/Repo/Logs. Android-Paketname `de.kitchenpilot.app`, NSIS-GUID und Release-Dateinamen (`KitchenPilot-AI.apk`, `KitchenPilot-AI-Setup.exe`, `SHA256SUMS.txt[.sig]`) nie ändern. `.github/workflows/release.yml` nicht umbenennen.
- Nach jeder Funktionsänderung: USER-GUIDE.md (in der App unter Hilfe), `docs/roadmap.json` + `npm run docs:roadmap`, CHANGELOG.md, CURRENT-STATUS.md, PROJECT-STATE.json, HANDOVER.md.
- Prüfen: `npm run typecheck && npm test && npm run build:web`. Android lokal: `cd apps/web && npx cap sync android && cd android && ./gradlew assembleDebug` (ANDROID_HOME nötig).
- Sprache der App und Doku: Deutsch, Sie-Form.
