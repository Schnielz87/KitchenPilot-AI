# KitchenPilot AI

Herstellerunabhängige, KI-gestützte Küchenplanung für Privatpersonen – **Android-App, Windows-Anwendung, Web-App/PWA**,
mit Excel- und PDF-Auswertung. Status: **Alpha (Phase 1–2, große Teile von 3–7 umgesetzt)** – siehe [CURRENT-STATUS.md](CURRENT-STATUS.md).

## Was die Software heute kann
- Raum erfassen: Wände, Fenster, Türen, Anschlüsse, Hindernisse – jedes Maß mit Vertrauensstufe (grün/blau/gelb/rot)
- Fotos mit Qualitätsprüfung, Scan-Assistent, Referenzobjekt-Messung, KI-Bildanalyse (nur Schätzungen)
- Drei automatisch geplante Varianten (Preis-Leistung, Stauraum, Design) als interaktiver 2D-Grundriss und 3D-Modell
- Unabhängige technische Prüfung (Kitchen Fit Check) – kritische Fehler verhindern „bestellbereit“
- Kosten mit Trennung bestätigt/geschätzt/offen (unbekannt ≠ 0 €), Budget-Optimierer mit Sperren und Pflichtmarken
- Automatische Händler-Recherche (IKEA, XXXLutz, Höffner, mömax, ROLLER, OBI, Möbel Martin) per KI-Websuche – nur mit belegten Links
- Angebotsvergleich (Top 3, 100-Punkte-Bewertung), Angebotsprüfer für Fremdangebote, Angebotsanfrage
- KI-Berater – **Mit ChatGPT anmelden** (ChatGPT-Abo, Android/Windows) oder Claude / OpenAI / lokale Modelle – Änderungen nur als bestätigte Vorschläge, mit Undo
- Excel (17 Blätter mit Formeln), PDF-Dokumentation, Projektarchiv, Sicherungen
- Konten, Synchronisierung mit Konfliktschutz, QR-Kopplung Smartphone ↔ PC, LiveScan, signierte Updates

**Ehrliche Grenzen:** keine offizielle Händler-API (Preise per Webrecherche, vom Nutzer zu prüfen), AR-Vermessung noch nicht umgesetzt,
Server muss gehostet werden. Details: [KNOWN-ISSUES.md](KNOWN-ISSUES.md).

## Schnellstart (Entwicklung)
```bash
npm ci
npm test               # Kern + Server
npm run dev:server     # API auf :8787
npm run dev:web        # Oberfläche auf :5173
```
Weitere Dokumente: [ARCHITECTURE](ARCHITECTURE.md) · [DEVELOPMENT](DEVELOPMENT.md) · [INSTALLATION](INSTALLATION.md) ·
[USER-GUIDE](USER-GUIDE.md) · [SECURITY](SECURITY.md) · [DATA-MODEL](DATA-MODEL.md) · [API](API-DOCUMENTATION.md) ·
[MASTER-ROADMAP](MASTER-ROADMAP.md) · [MASTER-TODO](MASTER-TODO.md) · [TEST-REPORT](TEST-REPORT.md) ·
[COST-OVERVIEW](COST-OVERVIEW.md) · [HANDOVER](HANDOVER.md) · [Prozesslandschaft](docs/PROZESSLANDSCHAFT.md) · [Ressourcen](docs/RESSOURCEN.md)

## Struktur
```
packages/core   Fachlogik (TypeScript, plattformneutral) + Tests
apps/web        Oberfläche (React/Vite) – Web/PWA; android/ = Capacitor-Projekt
apps/desktop    Windows-Anwendung (Electron)
server          API-Server (Fastify, SQLite)
docs            Roadmap-Daten, Prozesslandschaft, Ressourcen, Annahmen
scripts         Icons, Roadmap, Signatur, Versionen
```
