# Prozesslandschaft

Legende Komponenten: **C** = packages/core, **W** = Oberfläche (apps/web), **A** = Android-Plugins, **D** = Desktop, **S** = Server, **KI** = KI-Schnittstelle.

| # | Prozessschritt | Aufgabe | Benötigte Daten | Komponente | KI | Externe Dienste | Abhängigkeiten | Risiken | Manuelle Tätigkeit | Kosten | Ergebnis |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Konto/Anmeldung | Konto anlegen, Gerät anmelden | E-Mail, Passwort | W, S | – | SMTP | Server gehostet | Kontoübernahme → 2FA, Rate-Limit | Registrierung | Hosting | Sitzung |
| 2 | Projekt anlegen | Projekt lokal erstellen | Name | W, C | – | – | – | Speicherquote | Name | 0 | Projekt |
| 3 | Raum erfassen | Wände, Höhe, Öffnungen, Anschlüsse | Messwerte, Fotos | W, C, A | optional Vision | KI-Anbieter | – | Messfehler | Messen, fotografieren | KI je Foto | Raumdaten mit Vertrauensstufen |
| 4 | Maße prüfen | Unsichere Maße bestätigen | Maße + Status | W, C | – | – | 3 | unbestätigte Maße | Nachmessen | 0 | bestellrelevante Maße |
| 5 | Raumzwilling | Polygon, Schluss, 2D/3D | Wände | C, W | – | – | 3 | widersprüchliche Maße | – | 0 | Geometrie |
| 6 | Wünsche/Budget | Profil, Budget, Marken | Eingaben, Stilbilder | W, C | optional | KI | – | unklare Wünsche | Angaben | gering | Kitchen DNA, Budget |
| 7 | Varianten | 3 Konzepte planen | Raum, Wünsche | C (Planer) | optional Berater | KI | 5, 6 | Sonderformen | Auswahl | 0 | Varianten |
| 8 | Technische Prüfung | Kollisionen, Abstände, Anschlüsse | Variante, Produkte | C (Fit Check) | – | – | 7 | fehlende Herstellerdaten | Befunde beheben | 0 | Prüfbericht, Freigabe |
| 9 | Gestaltung | Module, Farben, Geräte ändern | Variante, Produkte | W, C | Vorschläge | KI | 7 | – | Bearbeiten | 0 | angepasste Variante |
| 10 | Produktdaten | Händlerdaten importieren/erfassen | Dateien, Links | W, C | – | Händler (Dateien) | – | keine Live-Daten | Import | 0 | Produkte mit Quelle |
| 11 | Angebote | Zusammenstellen, bewerten, Top 3 | Varianten, Produkte | C | – | – | 8, 10 | unvollständige Daten | – | 0 | Angebote + Bewertung |
| 12 | Angebotsprüfer | Fremdangebot extrahieren | PDF/Foto | W, KI | Vision | KI | – | Extraktionsfehler | Prüfen jeder Position | KI | geprüftes Angebot |
| 13 | Budget-Optimierung | Einsparungen anwenden | Kosten, Alternativen | C | – | – | 11 | wenige Alternativen | Übernehmen | 0 | optimierte Variante |
| 14 | Anfrage | Angebotsanfrage erstellen | Variante | W | – | E-Mail (Nutzer) | 8 | – | Senden durch Nutzer | 0 | Anfrage |
| 15 | Export | Excel/PDF/Archiv | Projekt | C, W, D, A | – | – | – | – | Speichern | 0 | Dateien |
| 16 | Kitchen Sync | Handy ↔ PC koppeln | Projekt-ID | W, S | – | – | 1 | Kamera-Rechte | Scannen | Hosting | gekoppeltes Gerät |
| 17 | Synchronisierung | Abgleich, Konflikte | Projekt, Revision | W, S, C | – | – | 1 | parallele Änderungen | Konflikt sichten | Hosting | gleicher Stand |
| 18 | KI-Beratung | Fragen, Vorschläge | Projektzusammenfassung | W, C, KI | Chat + Werkzeuge | KI | – | Fehlinterpretation | Vorschläge bestätigen | KI | Vorschläge |
| 19 | Updates | Prüfen, laden, verifizieren, installieren | Releases | W, A, D | – | GitHub | CI, Secrets | Manipulation | Bestätigen | 0 | neue Version |
| 20 | Release | Bauen, signieren, veröffentlichen | Quellcode | CI | – | GitHub Actions | Tests grün | fehlende Secrets | Freigabe stabil | 0 | Release |
