# Änderungsprotokoll

Format: [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach SemVer.

## [Unveröffentlicht] – 0.1.x-alpha
### Hinzugefügt
- Monorepo mit Kern-Bibliothek, Web-App/PWA, Android-Projekt (Capacitor), Windows-Anwendung (Electron), Server.
- Datenmodell mit Maß-Vertrauensstufen, Raumgeometrie, regelbasierter Planer (einzeilig, L, U, zweizeilig, Insel).
- Kitchen Fit Check mit 16 Prüfgruppen; Freigabe „bestellbereit“ nur ohne kritische Fehler und mit bestätigten Maßen.
- Kosten-Engine (offen ≠ 0 €), Budget-Optimierer, Smart Savings, Betriebskosten.
- Produktimport (CSV/JSON), Anbieterauswahl, Angebotsklassifizierung, 100-Punkte-Bewertung, Top 3, Fingerprint, Angebotsanfrage, Angebotsprüfer.
- KI-Schnittstelle (Anthropic, OpenAI, OpenAI-kompatibel) mit 15 validierten Werkzeugen, Vorschlägen und Undo; Verbrauch, Limit, Cache.
- Verbesserungsvorschläge, Stauraumanalyse, Arbeitsablauf-Simulator, Vorher-Nachher, Variantenvergleich.
- Excel-Export (17 Blätter), PDF-Dokumentation, Projektarchiv, lokale Sicherungen, Excel-Import mit Bestätigung.
- Server: Konten, 2FA, Geräteverwaltung, Projekte mit Revisionen/Versionen, Familienmodus-Rollen, QR-Kopplung, Live-Kanal, KI-Proxy, DSGVO-Export/-Löschung.
- Android-Plugins: Keystore-Ablage, Update-Installer, ARCore-/Tiefensensor-Prüfung. Windows: DPAPI, Updates mit Ed25519-Prüfung.
- CI/CD: Tests, Builds, signierte Prüfsummen, Alpha-/Stabil-Releases.
- Dokumentation: Roadmap (74 Masterpunkte), Architektur, Sicherheit, Datenmodell, API, Handbuch, Tests, Kosten, Übergabe.

## [0.1.4-alpha] – 2026-11-29
Erste veröffentlichte Vorabversion (Alpha): APK (Debug-Signatur), Windows-Installer (unsigniert), Web- und Server-Paket, SHA256SUMS (unsigniert, bis `UPDATE_SIGNING_KEY` gesetzt ist).
### Behoben
- Release-Workflow: ungültiges YAML, Electron-Version für electron-builder fest.
### Geändert
- Excel-/PDF-Bibliotheken werden erst beim Export geladen (Start-Bundle 3,4 → 2,0 MB).
