# MASTER-TODO – KitchenPilot AI

> Erzeugt aus `docs/roadmap.json`. Erledigt = „Erfolgreich getestet“ (Abnahme durch Auftraggeber steht aus).

## Blockiert (3)

- [ ] **#005 Google- und Apple-Anmeldung** – Wartet auf Zugangsdaten des Auftraggebers. Abnahme: Login mit beiden Anbietern
- [ ] **#045 Live-Händleranbindungen** – Ersetzt im Alltag durch Webrecherche (#076); offizielle APIs weiterhin nur mit Verträgen. Abnahme: Mind. 1 Händler live mit Quelle/Zeitstempel
- [ ] **#072 Windows-Code-Signierung** – Freigabe/Kosten nötig. Abnahme: Signierter Installer

## Offen (12)

- [ ] **#017 Server-Betrieb (Hosting, Domain, Backups)** – Freigabe des Auftraggebers nötig. Abnahme: Server öffentlich per HTTPS, Backups laufen
- [ ] **#020 Medien-Synchronisierung (Fotos/Videos)** – offen. Abnahme: Foto vom Handy erscheint am PC
- [ ] **#026 AR-gestützte Raumvermessung** – offen. Abnahme: Raum mit ≤ 2 % Abweichung auf unterstützten Geräten
- [ ] **#027 Grundriss-/Skizzenimport mit Auswertung** – Upload umgesetzt. Abnahme: Vorschlag aus Plan, Nutzer bestätigt
- [ ] **#046 Preisüberwachung (Hintergrunddienst)** – Manuell über erneute Recherche (#076) mit Preisverlauf; Hintergrunddienst offen. Abnahme: Preisänderung erzeugt Hinweis
- [ ] **#058 AR-Vorschau im Raum** – offen. Abnahme: Vorschau auf kompatiblem Gerät
- [ ] **#059 Fotorealistische & KI-Visualisierung** – offen. Abnahme: Drei Darstellungsarten getrennt
- [ ] **#064 Push-Benachrichtigungen** – offen. Abnahme: Push kommt an
- [ ] **#068 Sicherheitsprüfung** – offen. Abnahme: Bericht ohne kritische Befunde
- [ ] **#069 Tests auf realen Endgeräten** – offen. Abnahme: Testprotokoll
- [ ] **#070 Leistungsoptimierung** – offen. Abnahme: Start < 2 s auf Mittelklasse-Handy
- [ ] **#074 Stabile Version 1.0** – offen. Abnahme: Abnahme durch Auftraggeber

## Geplant (1)

- [ ] **#025 AR-Machbarkeitsprüfung (ARCore/Depth)** – geplant. Abnahme: Messabweichung dokumentiert

## Implementiert (21)

- [ ] **#002 Architekturentscheidung** – ARCHITECTURE.md. Abnahme: ADR dokumentiert, keine doppelte Geschäftslogik
- [ ] **#007 Sicherheitskonzept** – SECURITY.md. Abnahme: SECURITY.md; Tests 16/17 grün
- [ ] **#009 Prüfung ChatGPT-Kontoverknüpfung** – Bewertung korrigiert, Umsetzung #075. Abnahme: Entscheidung dokumentiert
- [ ] **#018 Fotos, Video, Qualitätsprüfung** – umgesetzt; Medien-Sync offen (#020). Abnahme: Unscharfe/dunkle Fotos werden gemeldet
- [ ] **#021 Referenzobjekt-Messung** – umgesetzt. Abnahme: Schätzung gelb, nicht bestellrelevant
- [ ] **#022 Intelligenter Scan-Assistent** – umgesetzt (ohne Live-Kamera-Overlay). Abnahme: Liste reagiert auf Projektstand
- [ ] **#023 KI-Bildanalyse** – umgesetzt, Live-Test offen. Abnahme: Analyse mit echtem Schlüssel
- [ ] **#024 Automatische Geräteprüfung** – umgesetzt. Abnahme: Anzeige auf Gerät korrekt
- [ ] **#032 Möbelbibliothek (generisch)** – catalog.ts. Abnahme: Alle Typen planbar
- [ ] **#041 Stilberatung & Kitchen DNA** – umgesetzt. Abnahme: Profil beeinflusst Planung
- [ ] **#044 Händleradapter-Architektur** – umgesetzt. Abnahme: Test 15 grün
- [ ] **#048 Strukturierte Angebotsanfrage** – umgesetzt. Abnahme: Anfrage vollständig
- [ ] **#049 Elektrogeräte-Konfigurator** – umgesetzt. Abnahme: Tausch aktualisiert Kosten/Prüfung
- [ ] **#052 Angebotsprüfer** – umgesetzt. Abnahme: Angebot mit Positionen übernommen
- [ ] **#054 Dashboard** – umgesetzt. Abnahme: Werte ändern sich mit Projekt
- [ ] **#055 Betriebskosten 5/10/15 Jahre** – umgesetzt. Abnahme: Berechnung nachvollziehbar
- [ ] **#056 Kontrollierter Excel-Import** – umgesetzt. Abnahme: Änderungen erscheinen erst nach Bestätigung
- [ ] **#057 LiveScan Companion** – umgesetzt. Abnahme: Ereignis erscheint < 2 s am PC
- [ ] **#060 Vorher-Nachher-Vorschau** – umgesetzt (Basis). Abnahme: Regler funktioniert
- [ ] **#067 Update-Funktion Android/Windows** – umgesetzt. Abnahme: Test 16 grün; Update Alpha n → n+1 auf Gerät
- [ ] **#071 Benutzerhandbuch & FAQ** – umgesetzt. Abnahme: Alle Pflichtthemen §46 enthalten

## Teilweise getestet (19)

- [ ] **#004 Benutzerverwaltung (E-Mail/Passwort)** – Server fertig; UI vorhanden, E2E offen. Abnahme: Server-Tests grün; UI-Ende-zu-Ende auf Gerät
- [ ] **#006 Projektverwaltung** – umgesetzt. Abnahme: Projekt anlegen/öffnen/löschen/importieren; Schritt wird gemerkt
- [ ] **#010 Webanwendung & PWA** – umgesetzt. Abnahme: Alle Bereiche ohne Konsolenfehler; mobil nutzbar
- [ ] **#011 Android-App (APK)** – APK wird in CI gebaut (v0.1.4-alpha, Debug-Signatur bis Keystore-Secret gesetzt); Gerätetest offen. Abnahme: Installierbare APK, startet, Kamera/QR funktionieren
- [ ] **#012 Windows-Anwendung (EXE)** – Setup.exe wird in CI gebaut (v0.1.4-alpha); Test auf Windows offen. Abnahme: Installer installiert, startet, Updates funktionieren
- [ ] **#014 Synchronisierung & Konflikterkennung** – umgesetzt. Abnahme: Test 11 grün; Gerätetest mit 2 Geräten
- [ ] **#015 Kitchen Sync – QR-Kopplung** – umgesetzt. Abnahme: Tests 9/10 grün; Ende-zu-Ende Handy↔PC
- [ ] **#016 Erste installierbare Testversionen** – Release v0.1.4-alpha veröffentlicht; Installation auf Geräten offen. Abnahme: Release mit allen Dateien vorhanden
- [ ] **#030 Interaktiver 2D-Grundriss** – umgesetzt. Abnahme: Verschieben ändert dieselben Daten wie 3D
- [ ] **#031 3D-Modell** – umgesetzt. Abnahme: Geometrie identisch zu 2D
- [ ] **#033 Raumeditor** – umgesetzt. Abnahme: Rechteck, L-Raum, Vorsprung erfassbar
- [ ] **#036 Modulare KI-Schnittstelle** – umgesetzt. Abnahme: Echter Aufruf je Anbieter
- [ ] **#037 KI-Küchenberater mit Funktionsaufrufen** – umgesetzt. Abnahme: Test 14 grün; Beispielanfragen aus §9 live
- [ ] **#042 KI-Verbrauch, Limits, Zwischenspeicher** – umgesetzt. Abnahme: Limit greift; Cache vermeidet Doppelaufruf
- [ ] **#063 Familienmodus** – Server fertig, UI teilweise. Abnahme: Zweites Konto bearbeitet Projekt
- [ ] **#075 Mit ChatGPT anmelden (ChatGPT-Abo)** – umgesetzt; Ablauf mit nachgebautem Server getestet. Abnahme: Anmeldung, Modellwahl, Berater-Antwort mit echtem Konto auf Android und Windows
- [ ] **#076 Automatische Händler-Webrecherche** – umgesetzt; mit Attrappen getestet. Abnahme: Für 3 Händler vollständige oder nachvollziehbar teilweise Angebote mit Links
- [ ] **#077 Planungsassistent (geführtes Beratungsgespräch)** – umgesetzt. Abnahme: Nutzer erhält ohne Hilfe eine Vorschau; Gerätetest
- [ ] **#078 Raumerfassung per Fotos im Planungsassistenten** – umgesetzt. Abnahme: Nutzer erhält aus 4 Fotos eine Vorschau; Gerätetest mit echter Küche

## Optional (5)

- [ ] **#028 Bluetooth-Laserentfernungsmesser** – optional. Abnahme: Messwert erscheint als 'sensor'
- [ ] **#029 Photogrammetrie / Video-Rekonstruktion** – optional. Abnahme: Machbarkeitsbericht
- [ ] **#065 Mehrsprachigkeit & weitere Länder** – optional. Abnahme: Englisch verfügbar
- [ ] **#066 iOS-Version (RoomPlan)** – optional. Abnahme: App im TestFlight
- [ ] **#073 Play-Store-Veröffentlichung** – optional. Abnahme: App im internen Test

## Erfolgreich getestet (17)

- [x] #001 Repository-Grundstruktur & Projektdokumentation
- [x] #003 Datenmodell
- [x] #008 CI/CD-Grundlage
- [x] #013 Server & gemeinsame Datenbasis
- [x] #019 Manuelle Bemaßung & Measure Confidence
- [x] #034 Kitchen Fit Check
- [x] #035 Kollisionsprüfung 3D
- [x] #038 Regelbasierter Planer (Varianten)
- [x] #039 Verbesserungsvorschläge
- [x] #040 Budget-Optimierer
- [x] #043 Produktdatenmodell & Import
- [x] #047 Angebotsvergleich, Top 3, Bewertung
- [x] #050 Excel-Export (17 Blätter)
- [x] #051 PDF-Dokumentation
- [x] #053 Projektarchiv & Backups
- [x] #061 Kitchen Simulator
- [x] #062 Smart Storage
