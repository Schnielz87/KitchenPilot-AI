# Entwicklung

## Voraussetzungen
Node.js ≥ 22.13, npm 10. Für Android: JDK 21 + Android SDK 36. Für Windows-Installer: Windows (oder CI).

## Befehle
| Zweck | Befehl |
|---|---|
| Abhängigkeiten | `npm ci` (ohne Electron-Download: `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci`) |
| Typprüfung | `npm run typecheck` |
| Tests | `npm test` (Vitest: `packages/core`, `server`) |
| Web-Entwicklung | `npm run dev:web` |
| Server-Entwicklung | `npm run dev:server` (SQLite unter `server/data/`) |
| Web-Build | `npm run build:web` → `apps/web/dist` |
| Android | `cd apps/web && npx cap sync android && cd android && ./gradlew assembleDebug` |
| Windows | `cd apps/desktop && npm run dist:win` |
| Server-Bundle | `npm run build -w @kitchenpilot/server` → `server/dist/server.mjs` |
| Roadmap neu erzeugen | `npm run docs:roadmap` (Quelle: `docs/roadmap.json`) |
| Icons | `node scripts/make-icons.cjs` (Playwright) |

## Regeln
- Fachlogik nur in `packages/core`, ohne DOM-/Android-Abhängigkeiten. Oberfläche ruft sie auf, nie umgekehrt.
- Geometrie, Prüfung, Kosten sind deterministisch und getestet; die KI darf nur über `ai/tools.ts` Vorschläge machen.
- Keine erfundenen Preise/Produkte/Maße; Demodaten immer mit `isDemo`/`demo` kennzeichnen.
- Unbekannte Kosten: `unitCents: null`, `status: 'open'`.
- Datenmodell ändern → `SCHEMA_VERSION` erhöhen + Migration in `archive.ts/migrateProject`; Server-Migrationen nur anhängen (`server/src/db.ts`).
- Nach Funktionsänderungen: `USER-GUIDE.md`, `docs/roadmap.json` (+ `npm run docs:roadmap`), `CHANGELOG.md`, `CURRENT-STATUS.md`, `HANDOVER.md`.

## Branches & Releases
- `develop`: Entwicklung → jeder Push erzeugt eine **Alpha-Vorabversion** `0.1.<Lauf>-alpha`.
- `main`: stabile Versionen `0.1.<Lauf>` – Veröffentlichung nach Freigabe im Environment `release-stable`.
- Feature-Branches → Pull Request nach `develop` (CI: `ci.yml`).
- `.github/workflows/release.yml` nicht umbenennen (Laufnummer = Versionsnummer).
