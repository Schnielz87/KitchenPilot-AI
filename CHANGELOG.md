# Änderungsprotokoll

Format: [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach SemVer.

## [Unveröffentlicht] – 0.1.x-alpha
### Hinzugefügt
- Raumerfassung per Fotos im Planungsassistenten: geführte Aufnahme Wand A–D (Fotos automatisch der Wand zugeordnet, umsortierbar), optional ein gemessenes Referenzmaß, gemeinsame KI-Auswertung aller Fotos, Ergebnis als gelbe Schätzungen in Skizze und Fragen, Prüfseite; nur Fehlendes wird danach noch gefragt.
- Planungsassistent: maßstabsgetreue, antippbare Raumskizze mit Live-Vorschau von Tür, Fenstern und Anschlüssen; alle vier Wandlängen auf einer Seite; bis zu zwei Fenster. Untere Texte auf dem Handy nicht mehr von der Menüleiste verdeckt.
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

## [Unveröffentlicht] – Mit ChatGPT anmelden & automatische Händler-Recherche
### Hinzugefügt
- Planungsassistent: Markenwünsche – „egal“, eine Marke für alle Geräte oder je Gerät einzeln, jeweils „unbedingt“ oder „wäre schön“.
- **Planungsassistent** als neue Startseite: eine Frage pro Bildschirm wie im Beratungsgespräch (Raum → Bedarf → Gestaltung inkl. Farbe, Griffe, Öffnungsart, Schubladen, Hängeschränke, Arbeitsplatte), Raumskizze mit Messecke, Eingaben in cm, Zurück/Überspringen/Ändern, automatische Küchenvorschau. Navigation vereinfacht (Assistent, Küche, Angebote, KI-Berater, Mehr).
- „Mit ChatGPT anmelden“ (ChatGPT-Abo statt API-Schlüssel) in Android- und Windows-App – gleicher Ablauf wie Mathe-/Englisch-App (OAuth+PKCE, Loopback, ID-Token-Prüfung, Erneuerung, Widerruf), Modellauswahl, „Manage usage“.
- KI-Schnittstelle: OpenAI Responses-API (API-Schlüssel und ChatGPT-Abo), Websuche mit Quellen für OpenAI und Anthropic.
- Automatische Händler-Recherche: KI-Websuche je Händler-Domain (IKEA, XXXLutz, Höffner, mömax, ROLLER, OBI, Möbel Martin) für Schränke, Geräte, Arbeitsplatte, Leistungen; nur belegte Links, offene Positionen statt 0 €, Prüfung durch Nutzer, Preisverlauf.
### Behoben
- Android-Update meldete „Signatur der Prüfsummen ungültig“, obwohl die Signatur korrekt war: Prüfdateien wurden beim Herunterladen als Text umkodiert. Jetzt byte-genaues Laden.
- Nach der ChatGPT-Anmeldung schlug „Modelle laden“ mit „Failed to fetch“ fehl (Browser-Sperre in der Android-WebView). KI-Anfragen laufen jetzt nativ (Android: native HTTP-Schicht, Windows: Hauptprozess) – wie in der Mathe-/Englisch-App.
- Nach Neuinstallation waren Raum, Küchenplanung, Kosten und KI-Berater ohne Funktion (kein Projekt vorhanden). Jetzt wird beim ersten Start automatisch „Meine Küche“ angelegt; Navigationsknöpfe öffnen immer ihren Bereich.
- Startseite zeigte „ChatGPT“ ohne Verbindung. Jetzt: „KI nicht verbunden“ und die Verbindungskarte („Continue with ChatGPT“) direkt auf der Startseite.

### Geändert
- KI-Einrichtung stark vereinfacht wie in Mathe-/Englisch-App: eine Karte mit Anbieterwahl, „Continue with ChatGPT“, Anmeldestatus, automatische Modellwahl; Technisches unter „Erweitert“. Einrichtungskarte erscheint auch direkt im KI-Berater und in der Recherche.
- Frühere Aussage „ChatGPT-Kontoverknüpfung nicht möglich“ korrigiert.

## [0.1.4-alpha] – 2026-11-29
Erste veröffentlichte Vorabversion (Alpha): APK (Debug-Signatur), Windows-Installer (unsigniert), Web- und Server-Paket, SHA256SUMS (unsigniert, bis `UPDATE_SIGNING_KEY` gesetzt ist).
### Behoben
- Release-Workflow: ungültiges YAML, Electron-Version für electron-builder fest.
### Geändert
- Excel-/PDF-Bibliotheken werden erst beim Export geladen (Start-Bundle 3,4 → 2,0 MB).
