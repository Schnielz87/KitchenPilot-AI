# Architektur – KitchenPilot AI

Stand: 2026-11-28 · Version 0.1 (Alpha)

## 1. Überblick

```
┌──────────────────────────── Geräte ─────────────────────────────┐
│  Web/PWA (Browser)   Android-App (Capacitor)   Windows (Electron) │
│        └──────────── gemeinsame Oberfläche apps/web ───────────┘ │
│                 React + TypeScript + Three.js                    │
│        ┌──────────── packages/core (reines TypeScript) ────────┐ │
│        │ Datenmodell · Geometrie · Planer · Fit Check · Kosten │ │
│        │ Budget · Angebote · KI-Werkzeuge · Excel/PDF · Update │ │
│        └───────────────────────────────────────────────────────┘ │
│  Lokaler Speicher: IndexedDB (Projekte, Fotos), Keystore/DPAPI   │
└───────────────┬───────────────────────────────┬──────────────────┘
                │ HTTPS (REST + SSE)             │ HTTPS (direkt, optional)
        ┌───────▼────────┐                ┌──────▼─────────────┐
        │ server/ Fastify │──── HTTPS ────▶│ KI-Anbieter        │
        │ SQLite → (PG)   │                │ Anthropic / OpenAI │
        └────────────────┘                └────────────────────┘
```

**Grundsatz:** Eine Geschäftslogik (`packages/core`), eine Oberfläche (`apps/web`), drei Auslieferungswege.
Geometrie, technische Prüfung, Preise und Budget sind **deterministisch und KI-unabhängig**; die KI schlägt nur vor.

## 2. Architekturentscheidungen (ADR)

### ADR-01 Kern in TypeScript, plattformneutral
- **Entscheidung:** Gesamte Fachlogik in `packages/core` ohne DOM-/Node-Abhängigkeiten (außer Exporte, die in beiden laufen).
- **Gründe:** Läuft identisch in Browser, Android-WebView, Electron und Server; testbar mit Vitest; keine doppelte Logik.
- **Alternativen:** Python-Backend für Planung (verworfen: Offline-Planung auf dem Gerät wäre unmöglich).

### ADR-02 Android mit Capacitor + eigenen nativen Plugins
- **Bewertet:** nativ Kotlin, Flutter, React Native, Capacitor.
- **Entscheidung:** Capacitor 8. Die Oberfläche wird geteilt; gerätespezifische Funktionen als native Plugins (Java): `KpSecure` (Android Keystore, AES-GCM), `KpUpdater` (Download, SHA-256, Paketinstaller), `KpDevice` (ARCore-Verfügbarkeit, Tiefenkamera).
- **Gründe:** Eine Codebasis für 3 Plattformen; native Erweiterungen sind möglich, wo nötig (AR-Vermessung kommt als natives ARCore-Modul, Master #026).
- **Risiko:** 3D-Leistung im WebView auf schwachen Geräten → Optimierung Master #070.

### ADR-03 Windows mit Electron (statt Tauri)
- **Bewertet:** Tauri (kleiner, Rust), Electron (größer, ausgereift).
- **Entscheidung:** Electron 45 + electron-builder (NSIS) + electron-updater.
- **Gründe:** Gleiche Chromium-Engine wie Android-WebView → identische Darstellung (WebGL, IndexedDB); bewährter Update-Mechanismus mit SHA-512; DPAPI über `safeStorage`; keine Rust-Toolchain in CI nötig.
- **Sicherheit:** contextIsolation, sandbox, kein Node im Renderer, eigenes Schema `app://kitchenpilot`, CSP, externe Links im Browser.

### ADR-04 Server: Fastify + SQLite (PostgreSQL vorbereitet)
- **Bewertet:** Supabase (gehostetes Postgres, Auth, Realtime), FastAPI (Python), Node/Fastify.
- **Entscheidung:** Eigener schlanker Node-Server mit `node:sqlite` für den Start.
- **Gründe:** Kein Fremdanbieter mit Zugriff auf Wohnraumdaten nötig; 1 Container, 5–10 €/Monat; gleiche Sprache/Validierung wie Kern (`validateProject`); Migrationen versioniert.
- **Skalierung:** Beim Mehrbenutzerbetrieb > ~1.000 aktive Nutzer Umstieg auf PostgreSQL (gleiche Tabellen; Abstraktion in `db.ts`).
- **Echtzeit:** Server-Sent Events (SSE) über `fetch` (Token im Header, nicht in der URL).

### ADR-05 KI: offizielle SDKs, Werkzeuge nur als Vorschläge
- Anbieter: Anthropic (`@anthropic-ai/sdk`), OpenAI (`openai`), OpenAI-kompatibel (lokale Modelle, Gemini-Kompatibilitätsendpunkt).
- Modelle je Aufgabe konfigurierbar (einfach / Planung / Bild). Voreinstellung Anthropic: `claude-haiku-5-5` (einfach), `claude-opus-5-5` (Planung, Bild); OpenAI: `gpt-5-mini` / `gpt-5`.
- **Mit ChatGPT anmelden (Korrektur der früheren Bewertung):** OpenAI bietet „Sign in with ChatGPT“ für Open-Source- und lokal laufende Apps an (developers.openai.com/siwc/token-sharing-open-source). Umsetzung wie in der Mathe- und Englisch-App: OAuth 2.0 Authorization Code + PKCE, dynamische Client-Registrierung (`client_id=dynamic_agent_client`, `agent_name_hint`, persistente `ext_agent_host_id`), Rückruf über `http://127.0.0.1:<Port>/auth/callback`, ID-Token-Prüfung (RS256 gegen JWKS, iss/aud/exp/nonce), Scope `chatgpt.tokens.use.direct` Pflicht, Refresh-Token (30 Tage, rotierend). Android: Plugin `KpChatGpt` (Keystore); Windows: `apps/desktop/chatgpt.js` (DPAPI). Inferenz direkt vom Gerät über die Responses-API mit `store: false, stream: true`; Fehlercodes `subscription_sharing_*` werden übersetzt. Im Browser nicht möglich (kein Loopback-Rückruf). **Hinweis Vermarktung:** Der Ablauf ist für Open-Source-/lokale Apps freigegeben; für kostenpflichtige oder gehostete Angebote verlangt OpenAI eine Anmeldung über das Interessenformular.
- Daneben API-Schlüssel (Betreiber oder Nutzer). App-Login und KI-Zugang sind getrennt.
- **Schlüssel:** nie im Code/APK/EXE. Wege: (a) Server-Proxy mit Betreiberschlüssel (Umgebungsvariable) oder AES-256-GCM-verschlüsseltem Nutzerschlüssel, (b) Gerät: Android Keystore bzw. Windows DPAPI; im Browser nur für die Sitzung.
- **Werkzeugschleife:** manuell (anbieterneutral). Jeder Aufruf → Zod-Validierung → lesend: Ergebnis; ändernd: `Proposal` mit Vorschau → Nutzer bestätigt → Undo möglich.
- Bei Anthropic-Modellen der Opus/Sonnet-Reihe ist das serverseitige Ausweichmodell bei Ablehnungen aktiviert (`fallbacks: "default"`).

### ADR-06 Händler: automatische Webrecherche mit Belegpflicht
- Standard-Adapter `web-research` (`packages/core/src/research.ts`): Die KI nutzt die Websuche ihres Anbieters (OpenAI `web_search` mit `allowed_domains`, Anthropic `web_search_20260209` mit `allowed_domains`), beschränkt auf die Domain des Händlers.
- Übernahme nur bei Link auf die Händler-Domain **und** – sofern der Anbieter Quellen meldet – Link unter den tatsächlich gefundenen Suchergebnissen; sonst verworfen. Fehlende Positionen bleiben offen. Preise „laut Händlerseite, Stand …“ (geschätzt) bis zur Prüfung durch den Nutzer (`confirmOfferPrices`).
- Kein eigenes Scraping, keine Umgehung von Schutzmaßnahmen; die App ruft Händlerseiten nicht selbst ab.
- Ergänzend: Dateiimport, Angebotsprüfer, Angebotsanfrage. Offizielle Händler-APIs (`live-api`) erst mit Vertrag (Master #045).

### ADR-07 Updates & Versionen
- SemVer: `0.1.<Laufnummer>` (stabil, main) und `0.1.<Laufnummer>-alpha` (develop). Kanäle dev < alpha < beta < stable.
- Jede Release: `SHA256SUMS.txt` + Ed25519-Signatur `SHA256SUMS.txt.sig` (privater Schlüssel nur als CI-Secret, öffentlicher Schlüssel wird beim Build eingebettet).
- Android: Download nativ, SHA-256 nativ, Signatur in JS, Installation über Systemdialog; versionCode = Laufnummer × 10.
- Windows: electron-updater (SHA-512 aus latest.yml) **und** Ed25519-Prüfung; Daten in `%APPDATA%` bleiben erhalten.

## 3. Module

| Pfad | Inhalt |
|---|---|
| `packages/core/src/measure.ts` | Maße mit Vertrauensstufen, Referenzmessung |
| `geometry.ts` | Raumpolygon, Wandrahmen, OBB-Kollision |
| `planner.ts` | Regelbasierter Planer (einzeilig, L, U, zweizeilig, Insel) |
| `fitcheck.ts` | Kitchen Fit Check (16 Prüfgruppen) |
| `costs.ts`, `budget.ts` | Kosten (offen ≠ 0 €), Budget, Optimierer |
| `providers.ts`, `offers.ts` | Händler, Import, Angebote, Bewertung, Fingerprint |
| `analysis.ts` | Verbesserungen, Stauraum, Simulator |
| `ai/*` | KI-Schnittstelle, Werkzeuge, Berater |
| `export/*` | Excel (exceljs), PDF (pdf-lib) |
| `archive.ts`, `sync.ts`, `update.ts`, `history.ts` | Archiv/Migration, Konflikte, Updates, Undo |
| `apps/web` | Oberfläche, lokale Datenhaltung, Plattformschicht, Capacitor-Android-Projekt |
| `apps/desktop` | Electron-Hauptprozess, Preload, Installer |
| `server` | API, Datenbank, Kopplung, KI-Proxy |

## 4. Datenfluss Kitchen Sync

1. PC: `POST /api/pair/request` → ID, 8-stelliger Code, Poll-Geheimnis (nur PC kennt es). QR = `…/#/koppeln?i=<ID>&c=<Code>`.
2. Handy (angemeldet): scannt, synchronisiert das Projekt, `POST /api/pair/approve`.
3. PC: `POST /api/pair/poll` → einmalig ein **projektgebundenes** Gerätetoken (180 Tage, widerrufbar).
4. Beide Geräte abonnieren `/api/projects/:id/events`; Änderungen → Revision → automatischer Abgleich; LiveScan-Ereignisse über `/live`.

## 5. Änderungen der Entwicklungsreihenfolge

- Phase 5 (Planer, Fit Check, Budget) wurde vor Phase 3 (AR) vorgezogen: Sie ist Voraussetzung für jeden Nutzen und ohne Hardware testbar. AR-Machbarkeit (#025) bleibt als frühes Risiko geplant.
- Live-Händleranbindung (#045) ist blockiert (Verträge); stattdessen Import/Angebotsprüfer, damit Vergleich und Top 3 trotzdem mit echten Daten funktionieren.
