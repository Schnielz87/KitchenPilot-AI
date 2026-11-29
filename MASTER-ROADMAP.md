# MASTER-ROADMAP – KitchenPilot AI

> Erzeugt aus `docs/roadmap.json` (`npm run docs:roadmap`). Statuskategorien: Offen, Geplant, In Bearbeitung, Implementiert, Teilweise getestet, Erfolgreich getestet, Abgenommen, Blockiert, Optional.
> „Abgenommen“ vergibt ausschließlich der Auftraggeber.

**Stand:** Erfolgreich getestet: 17 · Implementiert: 21 · Teilweise getestet: 19 · Blockiert: 3 · Offen: 12 · Geplant: 1 · Optional: 5 (gesamt 78)

## Übersicht

| Nr. | Titel | Phase | Status |
|---|---|---|---|
| #001 | Repository-Grundstruktur & Projektdokumentation | 1 Fundament | Erfolgreich getestet |
| #002 | Architekturentscheidung | 1 Fundament | Implementiert |
| #003 | Datenmodell | 1 Fundament | Erfolgreich getestet |
| #004 | Benutzerverwaltung (E-Mail/Passwort) | 1 Fundament | Teilweise getestet |
| #005 | Google- und Apple-Anmeldung | 1 Fundament | Blockiert |
| #006 | Projektverwaltung | 1 Fundament | Teilweise getestet |
| #007 | Sicherheitskonzept | 1 Fundament | Implementiert |
| #008 | CI/CD-Grundlage | 1 Fundament | Erfolgreich getestet |
| #009 | Prüfung ChatGPT-Kontoverknüpfung | 1 Fundament | Implementiert |
| #010 | Webanwendung & PWA | 2 Plattformübergreifende Basis | Teilweise getestet |
| #011 | Android-App (APK) | 2 Plattformübergreifende Basis | Teilweise getestet |
| #012 | Windows-Anwendung (EXE) | 2 Plattformübergreifende Basis | Teilweise getestet |
| #013 | Server & gemeinsame Datenbasis | 2 Plattformübergreifende Basis | Erfolgreich getestet |
| #014 | Synchronisierung & Konflikterkennung | 2 Plattformübergreifende Basis | Teilweise getestet |
| #015 | Kitchen Sync – QR-Kopplung | 2 Plattformübergreifende Basis | Teilweise getestet |
| #016 | Erste installierbare Testversionen | 2 Plattformübergreifende Basis | Teilweise getestet |
| #017 | Server-Betrieb (Hosting, Domain, Backups) | 2 Plattformübergreifende Basis | Offen |
| #018 | Fotos, Video, Qualitätsprüfung | 3 Raumerfassung | Implementiert |
| #019 | Manuelle Bemaßung & Measure Confidence | 3 Raumerfassung | Erfolgreich getestet |
| #020 | Medien-Synchronisierung (Fotos/Videos) | 3 Raumerfassung | Offen |
| #021 | Referenzobjekt-Messung | 3 Raumerfassung | Implementiert |
| #022 | Intelligenter Scan-Assistent | 3 Raumerfassung | Implementiert |
| #023 | KI-Bildanalyse | 3 Raumerfassung | Implementiert |
| #024 | Automatische Geräteprüfung | 3 Raumerfassung | Implementiert |
| #025 | AR-Machbarkeitsprüfung (ARCore/Depth) | 3 Raumerfassung | Geplant |
| #026 | AR-gestützte Raumvermessung | 3 Raumerfassung | Offen |
| #027 | Grundriss-/Skizzenimport mit Auswertung | 3 Raumerfassung | Offen |
| #028 | Bluetooth-Laserentfernungsmesser | 3 Raumerfassung | Optional |
| #029 | Photogrammetrie / Video-Rekonstruktion | 3 Raumerfassung | Optional |
| #030 | Interaktiver 2D-Grundriss | 4 Küchenplanung | Teilweise getestet |
| #031 | 3D-Modell | 4 Küchenplanung | Teilweise getestet |
| #032 | Möbelbibliothek (generisch) | 4 Küchenplanung | Implementiert |
| #033 | Raumeditor | 4 Küchenplanung | Teilweise getestet |
| #034 | Kitchen Fit Check | 4 Küchenplanung | Erfolgreich getestet |
| #035 | Kollisionsprüfung 3D | 4 Küchenplanung | Erfolgreich getestet |
| #036 | Modulare KI-Schnittstelle | 5 KI-Küchendesigner | Teilweise getestet |
| #037 | KI-Küchenberater mit Funktionsaufrufen | 5 KI-Küchendesigner | Teilweise getestet |
| #038 | Regelbasierter Planer (Varianten) | 5 KI-Küchendesigner | Erfolgreich getestet |
| #039 | Verbesserungsvorschläge | 5 KI-Küchendesigner | Erfolgreich getestet |
| #040 | Budget-Optimierer | 5 KI-Küchendesigner | Erfolgreich getestet |
| #041 | Stilberatung & Kitchen DNA | 5 KI-Küchendesigner | Implementiert |
| #042 | KI-Verbrauch, Limits, Zwischenspeicher | 5 KI-Küchendesigner | Teilweise getestet |
| #043 | Produktdatenmodell & Import | 6 Anbieter und Produkte | Erfolgreich getestet |
| #044 | Händleradapter-Architektur | 6 Anbieter und Produkte | Implementiert |
| #045 | Live-Händleranbindungen | 6 Anbieter und Produkte | Blockiert |
| #046 | Preisüberwachung (Hintergrunddienst) | 6 Anbieter und Produkte | Offen |
| #047 | Angebotsvergleich, Top 3, Bewertung | 6 Anbieter und Produkte | Erfolgreich getestet |
| #048 | Strukturierte Angebotsanfrage | 6 Anbieter und Produkte | Implementiert |
| #049 | Elektrogeräte-Konfigurator | 6 Anbieter und Produkte | Implementiert |
| #050 | Excel-Export (17 Blätter) | 7 Auswertung | Erfolgreich getestet |
| #051 | PDF-Dokumentation | 7 Auswertung | Erfolgreich getestet |
| #052 | Angebotsprüfer | 7 Auswertung | Implementiert |
| #053 | Projektarchiv & Backups | 7 Auswertung | Erfolgreich getestet |
| #054 | Dashboard | 7 Auswertung | Implementiert |
| #055 | Betriebskosten 5/10/15 Jahre | 7 Auswertung | Implementiert |
| #056 | Kontrollierter Excel-Import | 7 Auswertung | Implementiert |
| #057 | LiveScan Companion | 8 Erweiterte Funktionen | Implementiert |
| #058 | AR-Vorschau im Raum | 8 Erweiterte Funktionen | Offen |
| #059 | Fotorealistische & KI-Visualisierung | 8 Erweiterte Funktionen | Offen |
| #060 | Vorher-Nachher-Vorschau | 8 Erweiterte Funktionen | Implementiert |
| #061 | Kitchen Simulator | 8 Erweiterte Funktionen | Erfolgreich getestet |
| #062 | Smart Storage | 8 Erweiterte Funktionen | Erfolgreich getestet |
| #063 | Familienmodus | 8 Erweiterte Funktionen | Teilweise getestet |
| #064 | Push-Benachrichtigungen | 8 Erweiterte Funktionen | Offen |
| #065 | Mehrsprachigkeit & weitere Länder | 8 Erweiterte Funktionen | Optional |
| #066 | iOS-Version (RoomPlan) | 8 Erweiterte Funktionen | Optional |
| #067 | Update-Funktion Android/Windows | 9 Produktionsreife | Implementiert |
| #068 | Sicherheitsprüfung | 9 Produktionsreife | Offen |
| #069 | Tests auf realen Endgeräten | 9 Produktionsreife | Offen |
| #070 | Leistungsoptimierung | 9 Produktionsreife | Offen |
| #071 | Benutzerhandbuch & FAQ | 9 Produktionsreife | Implementiert |
| #072 | Windows-Code-Signierung | 9 Produktionsreife | Blockiert |
| #073 | Play-Store-Veröffentlichung | 9 Produktionsreife | Optional |
| #074 | Stabile Version 1.0 | 9 Produktionsreife | Offen |
| #075 | Mit ChatGPT anmelden (ChatGPT-Abo) | 5 KI-Küchendesigner | Teilweise getestet |
| #076 | Automatische Händler-Webrecherche | 6 Anbieter und Produkte | Teilweise getestet |
| #077 | Planungsassistent (geführtes Beratungsgespräch) | 4 Küchenplanung | Teilweise getestet |
| #078 | Raumerfassung per Fotos im Planungsassistenten | 4 Küchenplanung | Teilweise getestet |

## Phase 1: Fundament

### Master #001: Repository-Grundstruktur & Projektdokumentation

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Einheitliche, fortsetzbare Projektbasis
- **Beschreibung:** Monorepo (npm workspaces): packages/core, apps/web, apps/desktop, server, docs; Pflichtdokumente laut §37/§48.
- **Abhängigkeiten:** –
- **Benötigte Ressourcen:** GitHub-Repo
- **Externe Schnittstellen:** GitHub
- **Technische Risiken:** Keine
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Alle Pflichtdateien vorhanden; Build/Tests laufen aus dem Repo
- **Testanforderungen:** CI: npm ci, typecheck, test
- **Aktueller Stand:** Struktur und Dokumente angelegt

### Master #002: Architekturentscheidung

- **Status:** Implementiert
- **Zielsetzung:** Tragfähige, kostenarme Architektur
- **Beschreibung:** TypeScript-Kern + React/Vite-Oberfläche für Web/PWA, Capacitor (Android) mit nativen Plugins, Electron (Windows), Fastify-Server mit SQLite (PostgreSQL vorbereitet). Begründung in ARCHITECTURE.md.
- **Abhängigkeiten:** #001
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Capacitor-WebView-Leistung bei 3D; ARCore nur nativ
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** ADR dokumentiert, keine doppelte Geschäftslogik
- **Testanforderungen:** Review
- **Aktueller Stand:** ARCHITECTURE.md

### Master #003: Datenmodell

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Eine Datenbasis für alle Plattformen
- **Beschreibung:** Projekt, Raum (Wände/Öffnungen/Anschlüsse/Hindernisse), Maße mit Vertrauensstufen, Varianten/Module, Produkte, Kosten, Angebote; Schema-Version + Migration.
- **Abhängigkeiten:** #002
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Spätere Schemaänderungen → Migrationen nötig
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** DATA-MODEL.md; Archiv-Roundtrip verlustfrei
- **Testanforderungen:** Unit (Test 12)
- **Aktueller Stand:** packages/core/src/model.ts

### Master #004: Benutzerverwaltung (E-Mail/Passwort)

- **Status:** Teilweise getestet
- **Zielsetzung:** Sichere Konten
- **Beschreibung:** Registrierung, Login (scrypt), Passwort-Wiederherstellung per E-Mail-Link, Sitzungen/Geräteverwaltung, optionale TOTP-2FA, Rate-Limits, Audit-Log.
- **Abhängigkeiten:** #003
- **Benötigte Ressourcen:** SMTP-Zugang für E-Mails
- **Externe Schnittstellen:** SMTP
- **Technische Risiken:** Passwortangriffe → Rate-Limit, 2FA
- **Kostenauswirkungen:** SMTP ggf. 0–10 €/Monat
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Server-Tests grün; UI-Ende-zu-Ende auf Gerät
- **Testanforderungen:** API-Tests (inject)
- **Aktueller Stand:** Server fertig; UI vorhanden, E2E offen

### Master #005: Google- und Apple-Anmeldung

- **Status:** Blockiert
- **Zielsetzung:** Komfort-Login
- **Beschreibung:** OAuth/OIDC-Anbindung. Benötigt eigene OAuth-Client-IDs (Google Cloud, Apple Developer).
- **Abhängigkeiten:** #004
- **Benötigte Ressourcen:** OAuth-Clients
- **Externe Schnittstellen:** Google, Apple
- **Technische Risiken:** Apple Developer kostenpflichtig
- **Kostenauswirkungen:** Apple: 99 USD/Jahr
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Login mit beiden Anbietern
- **Testanforderungen:** E2E
- **Aktueller Stand:** Wartet auf Zugangsdaten des Auftraggebers

### Master #006: Projektverwaltung

- **Status:** Teilweise getestet
- **Zielsetzung:** Mehrere Projekte je Nutzer, offline
- **Beschreibung:** Lokale Projekte (IndexedDB), Autospeichern, Undo/Redo, Wiedereinstieg am letzten Schritt, Server-Projekte mit Revisionen.
- **Abhängigkeiten:** #003, #004
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Speicherquoten im Browser
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Projekt anlegen/öffnen/löschen/importieren; Schritt wird gemerkt
- **Testanforderungen:** Browser-Smoke-Test
- **Aktueller Stand:** umgesetzt

### Master #007: Sicherheitskonzept

- **Status:** Implementiert
- **Zielsetzung:** DSGVO, Schutz von Wohnraumdaten
- **Beschreibung:** Verschlüsselte Übertragung, Zugriffskontrolle je Projekt, Schlüsselablage (Keystore/DPAPI/Server-AES-GCM), Prompt-Injection-Regeln, Upload-Prüfung, Update-Signaturen.
- **Abhängigkeiten:** #002
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Fehlkonfiguration beim Hosting
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** SECURITY.md; Tests 16/17 grün
- **Testanforderungen:** Unit/API
- **Aktueller Stand:** SECURITY.md

### Master #008: CI/CD-Grundlage

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Reproduzierbare Builds & Releases
- **Beschreibung:** GitHub Actions: Tests, Typprüfung, Audit; Builds Web/Android/Windows; signierte Prüfsummen; Releases (develop=Alpha, main=stabil nach Freigabe).
- **Abhängigkeiten:** #001
- **Benötigte Ressourcen:** Secrets (Signatur)
- **Externe Schnittstellen:** GitHub Actions
- **Technische Risiken:** Windows-Build nur in CI prüfbar
- **Kostenauswirkungen:** GitHub Actions frei (öffentliches Repo)
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Erster grüner Lauf mit allen Release-Dateien
- **Testanforderungen:** CI-Lauf
- **Aktueller Stand:** Lauf 46232805109: Tests, Web, Android, Windows, Veröffentlichung grün

### Master #009: Prüfung ChatGPT-Kontoverknüpfung

- **Status:** Implementiert
- **Zielsetzung:** Rechtssichere KI-Anbindung
- **Beschreibung:** Korrigiert: OpenAI „Sign in with ChatGPT“ für Open-Source-/lokale Apps ist verfügbar und wird genutzt (siehe #075). Zusätzlich API-Schlüssel. Vermarktung: Freigabe über OpenAI-Interessenformular nötig.
- **Abhängigkeiten:** –
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** OpenAI
- **Technische Risiken:** Angebot kann sich ändern → regelmäßig prüfen
- **Kostenauswirkungen:** –
- **Geschätzter Aufwand:** 0,5 PT
- **Abnahmekriterien:** Entscheidung dokumentiert
- **Testanforderungen:** Review
- **Aktueller Stand:** Bewertung korrigiert, Umsetzung #075

## Phase 2: Plattformübergreifende Basis

### Master #010: Webanwendung & PWA

- **Status:** Teilweise getestet
- **Zielsetzung:** Nutzung ohne Installation
- **Beschreibung:** React/Vite, responsive (16-px-Rand, keine horizontale Scrollleiste), PWA-Manifest + Service Worker, hell/dunkel.
- **Abhängigkeiten:** #002, #003
- **Benötigte Ressourcen:** Webhosting (GitHub Pages)
- **Externe Schnittstellen:** GitHub Pages
- **Technische Risiken:** Pages muss im Repo aktiviert werden
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 5 PT
- **Abnahmekriterien:** Alle Bereiche ohne Konsolenfehler; mobil nutzbar
- **Testanforderungen:** Playwright-Smoke (Desktop+Mobil)
- **Aktueller Stand:** umgesetzt

### Master #011: Android-App (APK)

- **Status:** Teilweise getestet
- **Zielsetzung:** Native Android-App
- **Beschreibung:** Capacitor 8 mit eigenen Plugins: Keystore-Ablage, Update-Installer (SHA-256), ARCore/Tiefensensor-Prüfung; Kamera/QR über WebView.
- **Abhängigkeiten:** #010
- **Benötigte Ressourcen:** Android-Signaturschlüssel
- **Externe Schnittstellen:** Google Maven
- **Technische Risiken:** Lokal Maven-429; Signatur-Secrets fehlen
- **Kostenauswirkungen:** 0 € (Play Store einmalig 25 USD optional)
- **Geschätzter Aufwand:** 4 PT
- **Abnahmekriterien:** Installierbare APK, startet, Kamera/QR funktionieren
- **Testanforderungen:** CI-Build, Gerätetest
- **Aktueller Stand:** APK wird in CI gebaut (v0.1.4-alpha, Debug-Signatur bis Keystore-Secret gesetzt); Gerätetest offen

### Master #012: Windows-Anwendung (EXE)

- **Status:** Teilweise getestet
- **Zielsetzung:** Desktop für große Monitore
- **Beschreibung:** Electron 45 + NSIS-Installer, eigenes app://-Schema, CSP, DPAPI-Schlüsselablage, Vollbild, Tastenkürzel, separates Chatfenster, Speichern-Dialog.
- **Abhängigkeiten:** #010
- **Benötigte Ressourcen:** Windows-Runner
- **Externe Schnittstellen:** GitHub Actions
- **Technische Risiken:** Ohne Code-Signatur SmartScreen-Warnung
- **Kostenauswirkungen:** Zertifikat 200–600 €/Jahr optional
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Installer installiert, startet, Updates funktionieren
- **Testanforderungen:** CI-Build, manueller Test
- **Aktueller Stand:** Setup.exe wird in CI gebaut (v0.1.4-alpha); Test auf Windows offen

### Master #013: Server & gemeinsame Datenbasis

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Eine Quelle für alle Geräte
- **Beschreibung:** Fastify + SQLite (node:sqlite), Migrationen, Projekte mit Revisionen & Versionshistorie, Mitglieder/Rollen, Audit, DSGVO-Export/-Löschung.
- **Abhängigkeiten:** #003, #004
- **Benötigte Ressourcen:** Server/VPS
- **Externe Schnittstellen:** –
- **Technische Risiken:** Hosting fehlt noch
- **Kostenauswirkungen:** 5–10 €/Monat (VPS)
- **Geschätzter Aufwand:** 4 PT
- **Abnahmekriterien:** 14 API-Tests grün
- **Testanforderungen:** API-Tests
- **Aktueller Stand:** server/

### Master #014: Synchronisierung & Konflikterkennung

- **Status:** Teilweise getestet
- **Zielsetzung:** Kein unbemerkter Datenverlust
- **Beschreibung:** Revisionen + 409 bei parallelen Änderungen; Konfliktkopie lokal; Auto-Sync bei Änderung und bei Wiederverbindung; Live-Benachrichtigung (SSE).
- **Abhängigkeiten:** #013
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Echtzeit-Merge auf Feldebene noch nicht
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Test 11 grün; Gerätetest mit 2 Geräten
- **Testanforderungen:** Unit+API, Gerätetest offen
- **Aktueller Stand:** umgesetzt

### Master #015: Kitchen Sync – QR-Kopplung

- **Status:** Teilweise getestet
- **Zielsetzung:** Smartphone → PC ohne Neueingabe
- **Beschreibung:** PC zeigt QR (einmalig, 5 min, nur ID+Code), Handy gibt Projekt frei, PC erhält projektgebundenes Gerätetoken; alternativ Code/Link vom Handy; Widerruf.
- **Abhängigkeiten:** #013
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Kamera-Rechte in WebView
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Tests 9/10 grün; Ende-zu-Ende Handy↔PC
- **Testanforderungen:** API-Tests; Gerätetest offen
- **Aktueller Stand:** umgesetzt

### Master #016: Erste installierbare Testversionen

- **Status:** Teilweise getestet
- **Zielsetzung:** Frühe, prüfbare Versionen
- **Beschreibung:** Alpha-Releases mit APK, Setup.exe, Web-ZIP, Server-ZIP, SHA256SUMS.
- **Abhängigkeiten:** #008, #011, #012
- **Benötigte Ressourcen:** Signatur-Secrets für Update-Fähigkeit
- **Externe Schnittstellen:** GitHub Releases
- **Technische Risiken:** Ohne Secrets nur Debug-Signatur
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Release mit allen Dateien vorhanden
- **Testanforderungen:** CI
- **Aktueller Stand:** Release v0.1.4-alpha veröffentlicht; Installation auf Geräten offen

### Master #017: Server-Betrieb (Hosting, Domain, Backups)

- **Status:** Offen
- **Zielsetzung:** Produktiver Server
- **Beschreibung:** Docker-Image vorhanden. Entscheidung über Hoster (z. B. Hetzner/IONOS/Netcup), Domain, TLS, tägliche Backups der SQLite-Datei.
- **Abhängigkeiten:** #013
- **Benötigte Ressourcen:** VPS, Domain
- **Externe Schnittstellen:** Hoster
- **Technische Risiken:** Kosten/Datenschutz (Serverstandort DE)
- **Kostenauswirkungen:** ca. 5–15 €/Monat
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Server öffentlich per HTTPS, Backups laufen
- **Testanforderungen:** Health-Check
- **Aktueller Stand:** Freigabe des Auftraggebers nötig

## Phase 3: Raumerfassung

### Master #018: Fotos, Video, Qualitätsprüfung

- **Status:** Implementiert
- **Zielsetzung:** Gute Aufnahmen
- **Beschreibung:** Aufnahme je Wand, Video, Grundriss-/Skizzen-Upload; Verkleinerung; Schärfe/Helligkeit-Prüfung; Speicherung lokal.
- **Abhängigkeiten:** #010
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Fotos noch nicht zum Server synchronisiert
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Unscharfe/dunkle Fotos werden gemeldet
- **Testanforderungen:** manuell
- **Aktueller Stand:** umgesetzt; Medien-Sync offen (#020)

### Master #019: Manuelle Bemaßung & Measure Confidence

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Nachvollziehbare Maße
- **Beschreibung:** Grün/Blau/Gelb/Rot, Methode, Datum, Quelle, Unsicherheit, Bestätigung; bestellrelevante Maße müssen bestätigt sein; unsichere Bereiche im Grundriss markiert.
- **Abhängigkeiten:** #003
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Tests 1/2 grün
- **Testanforderungen:** Unit
- **Aktueller Stand:** umgesetzt

### Master #020: Medien-Synchronisierung (Fotos/Videos)

- **Status:** Offen
- **Zielsetzung:** Fotos auf allen Geräten
- **Beschreibung:** Objektspeicher (Server-Dateien/S3-kompatibel) mit Größen-/Typprüfung, verschlüsselte Übertragung, Löschfristen.
- **Abhängigkeiten:** #013, #018
- **Benötigte Ressourcen:** Speicherplatz
- **Externe Schnittstellen:** ggf. S3
- **Technische Risiken:** Datenvolumen/Kosten
- **Kostenauswirkungen:** 0–5 €/Monat
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Foto vom Handy erscheint am PC
- **Testanforderungen:** API/E2E
- **Aktueller Stand:** offen

### Master #021: Referenzobjekt-Messung

- **Status:** Implementiert
- **Zielsetzung:** Weniger manuelle Messungen
- **Beschreibung:** A4/Karte/Marker: Schätzung nur in derselben Ebene, Unsicherheit wächst mit Hebel; Ergebnis immer gelb.
- **Abhängigkeiten:** #019
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Perspektivfehler
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Schätzung gelb, nicht bestellrelevant
- **Testanforderungen:** Unit
- **Aktueller Stand:** umgesetzt

### Master #022: Intelligenter Scan-Assistent

- **Status:** Implementiert
- **Zielsetzung:** Gezielt fehlende Aufnahmen anfordern
- **Beschreibung:** Deterministische Aufgabenliste (fehlende Wände/Anschlüsse/Maße), optional vorgelesen; KI-Hinweise zu fehlenden Perspektiven.
- **Abhängigkeiten:** #018, #019
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Live-Kameraführung (AR) erst mit #026
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Liste reagiert auf Projektstand
- **Testanforderungen:** manuell
- **Aktueller Stand:** umgesetzt (ohne Live-Kamera-Overlay)

### Master #023: KI-Bildanalyse

- **Status:** Implementiert
- **Zielsetzung:** Objekte/Anschlüsse erkennen
- **Beschreibung:** Bild an Vision-Modell, Ausgabe als Hinweise und Schätzungen (nie bestätigt), Zwischenspeicher gegen Doppelaufrufe.
- **Abhängigkeiten:** #036
- **Benötigte Ressourcen:** API-Schlüssel
- **Externe Schnittstellen:** OpenAI/Anthropic
- **Technische Risiken:** Halluzinationen → nur Hinweise
- **Kostenauswirkungen:** nutzungsabhängig
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Analyse mit echtem Schlüssel
- **Testanforderungen:** manuell mit Schlüssel
- **Aktueller Stand:** umgesetzt, Live-Test offen

### Master #024: Automatische Geräteprüfung

- **Status:** Implementiert
- **Zielsetzung:** Verfügbare Erfassungsverfahren
- **Beschreibung:** Kamera, WebXR, ARCore-Verfügbarkeit, Tiefenkamera (Camera2), Bluetooth.
- **Abhängigkeiten:** #011
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Anzeige auf Gerät korrekt
- **Testanforderungen:** Gerätetest
- **Aktueller Stand:** umgesetzt

### Master #025: AR-Machbarkeitsprüfung (ARCore/Depth)

- **Status:** Geplant
- **Zielsetzung:** Risiko AR früh klären
- **Beschreibung:** Prototyp: ARCore-Session, Ebenenerkennung, Punkt-zu-Punkt-Messung, Genauigkeitsvergleich mit Maßband auf 3 Geräten.
- **Abhängigkeiten:** #011, #024
- **Benötigte Ressourcen:** 3 Testgeräte
- **Externe Schnittstellen:** ARCore
- **Technische Risiken:** Genauigkeit gerätespezifisch
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Messabweichung dokumentiert
- **Testanforderungen:** Gerätetests
- **Aktueller Stand:** geplant

### Master #026: AR-gestützte Raumvermessung

- **Status:** Offen
- **Zielsetzung:** Maße mit Sensoren (blau)
- **Beschreibung:** Natives ARCore-Modul (Kotlin), Wände/Ecken erfassen, Maße als 'sensor' mit Unsicherheit übernehmen; LiveScan-Übertragung.
- **Abhängigkeiten:** #025
- **Benötigte Ressourcen:** Testgeräte
- **Externe Schnittstellen:** ARCore
- **Technische Risiken:** hoher Aufwand
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 10 PT
- **Abnahmekriterien:** Raum mit ≤ 2 % Abweichung auf unterstützten Geräten
- **Testanforderungen:** Gerätetests
- **Aktueller Stand:** offen

### Master #027: Grundriss-/Skizzenimport mit Auswertung

- **Status:** Offen
- **Zielsetzung:** Raum aus Plan
- **Beschreibung:** Upload vorhanden; KI-Auswertung zu Wandvorschlägen (geschätzt) mit Bestätigung.
- **Abhängigkeiten:** #023
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** KI
- **Technische Risiken:** Maßstab unklar
- **Kostenauswirkungen:** nutzungsabhängig
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Vorschlag aus Plan, Nutzer bestätigt
- **Testanforderungen:** manuell
- **Aktueller Stand:** Upload umgesetzt

### Master #028: Bluetooth-Laserentfernungsmesser

- **Status:** Optional
- **Zielsetzung:** Messwerte direkt übernehmen
- **Beschreibung:** Web-Bluetooth/natives BLE für kompatible Geräte (Herstellerprotokolle prüfen).
- **Abhängigkeiten:** #019
- **Benötigte Ressourcen:** Testgerät
- **Externe Schnittstellen:** Hersteller
- **Technische Risiken:** Proprietäre Protokolle
- **Kostenauswirkungen:** Gerät 50–150 €
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Messwert erscheint als 'sensor'
- **Testanforderungen:** Gerätetest
- **Aktueller Stand:** optional

### Master #029: Photogrammetrie / Video-Rekonstruktion

- **Status:** Optional
- **Zielsetzung:** Raum aus Video
- **Beschreibung:** Prüfung serverseitiger Rekonstruktion (z. B. COLMAP) – hoher Rechenbedarf.
- **Abhängigkeiten:** #020
- **Benötigte Ressourcen:** GPU-Server
- **Externe Schnittstellen:** –
- **Technische Risiken:** Kosten/Genauigkeit
- **Kostenauswirkungen:** variabel
- **Geschätzter Aufwand:** 10+ PT
- **Abnahmekriterien:** Machbarkeitsbericht
- **Testanforderungen:** –
- **Aktueller Stand:** optional

## Phase 4: Küchenplanung

### Master #030: Interaktiver 2D-Grundriss

- **Status:** Teilweise getestet
- **Zielsetzung:** Planen per Ziehen
- **Beschreibung:** SVG auf gemeinsamer Geometrie, Ziehen entlang der Wand (10-mm-Raster), Öffnungsbereiche, Anschlüsse, Befunde farbig.
- **Abhängigkeiten:** #003
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Touch-Feinbedienung
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Verschieben ändert dieselben Daten wie 3D
- **Testanforderungen:** Browser-Smoke
- **Aktueller Stand:** umgesetzt

### Master #031: 3D-Modell

- **Status:** Teilweise getestet
- **Zielsetzung:** Räumliche Vorstellung
- **Beschreibung:** Three.js, maßstabsgetreu, Puppenhaus-Ansicht, Perspektiven, Tages-/Abendlicht, Auswahl per Klick.
- **Abhängigkeiten:** #030
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Leistung auf schwachen Geräten
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Geometrie identisch zu 2D
- **Testanforderungen:** Browser-Smoke
- **Aktueller Stand:** umgesetzt

### Master #032: Möbelbibliothek (generisch)

- **Status:** Implementiert
- **Zielsetzung:** Planbare Elemente
- **Beschreibung:** Rastermaße für Unter-/Hänge-/Hochschränke, Geräte-Nischen, Passleisten (Normwerte, keine Produktangaben).
- **Abhängigkeiten:** #003
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Herstellersysteme abweichend
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Alle Typen planbar
- **Testanforderungen:** Unit
- **Aktueller Stand:** catalog.ts

### Master #033: Raumeditor

- **Status:** Teilweise getestet
- **Zielsetzung:** Raum ohne Fachwissen erfassen
- **Beschreibung:** Wände (Winkel), Fenster/Türen (Anschlag), Anschlüsse (sichtbar/vermutet), Hindernisse, Bestand/Weiterverwendung.
- **Abhängigkeiten:** #019
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Komplexe Grundrisse
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Rechteck, L-Raum, Vorsprung erfassbar
- **Testanforderungen:** manuell
- **Aktueller Stand:** umgesetzt

### Master #034: Kitchen Fit Check

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Unabhängige technische Prüfung
- **Beschreibung:** 16 Prüfgruppen: Raumschluss, Maße bestätigt, Wandlänge, Überlappung, Fenster, Türen/Schwenkbereich, Heizkörper, Fronten öffnen, Bewegungsflächen, Passleisten, Anschlüsse, Nischen, Ergonomie, Raumhöhe, Montage. Kritisch → nicht bestellbereit.
- **Abhängigkeiten:** #030
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Herstellerdaten nötig für Nischenprüfung
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 4 PT
- **Abnahmekriterien:** Tests 3/4 grün; 180+ Raumvarianten ohne kritische Fehler
- **Testanforderungen:** Unit + Sweep
- **Aktueller Stand:** umgesetzt

### Master #035: Kollisionsprüfung 3D

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Keine Überschneidungen
- **Beschreibung:** OBB-SAT im Grundriss + Höhenüberlappung, Schwenkbereiche gegen Korpusse/Wände.
- **Abhängigkeiten:** #034
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Test 4 grün
- **Testanforderungen:** Unit
- **Aktueller Stand:** umgesetzt

### Master #077: Planungsassistent (geführtes Beratungsgespräch)

- **Status:** Teilweise getestet
- **Zielsetzung:** Laien ohne Fachwissen Schritt für Schritt zur Küchenvorschau führen
- **Beschreibung:** 27 Fragen in drei Phasen (Ist-Zustand, Bedarf, Gestaltung), eine Frage pro Bildschirm, Raumskizze, cm-Eingabe, Zurück/Überspringen/Ändern, Gestaltungswünsche fließen in die Planung (Schubladen, Regale, Kochfeldabzug, Backofen-Hochschrank, Farbe, Griffe, Arbeitsplatte), automatische Vorschau.
- **Abhängigkeiten:** #038, #034
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Sonderformen (L-Raum, Schrägen) nur über Raum-Editor
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Nutzer erhält ohne Hilfe eine Vorschau; Gerätetest
- **Testanforderungen:** Unit (Ablauf, Zurück, bedingte Fragen, Vorschau ohne kritische Fehler); Browser-Durchlauf
- **Aktueller Stand:** umgesetzt

### Master #078: Raumerfassung per Fotos im Planungsassistenten

- **Status:** Teilweise getestet
- **Zielsetzung:** Raum mit wenigen Fotos statt vieler Messfragen erfassen
- **Beschreibung:** Wahl Fotos/Selbst eintragen; geführte Aufnahme je Wand (A–D) mit Zuordnung per Buchstabe; optionales Referenzmaß; gemeinsame Vision-Auswertung (JSON), robuste Prüfung; Übernahme über die Assistentenfragen als KI-Schätzung (gelb, nie bestätigt), gemessene Referenz bleibt bestätigt; Prüfseite; nur Fehlendes wird nachgefragt.
- **Abhängigkeiten:** #077, #075
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** ChatGPT-Konto oder KI-Schlüssel
- **Technische Risiken:** Schätzgenauigkeit hängt von Fotos und Referenzmaß ab; vor Bestellung nachmessen
- **Kostenauswirkungen:** KI-Nutzung
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Nutzer erhält aus 4 Fotos eine Vorschau; Gerätetest mit echter Küche
- **Testanforderungen:** Unit (Parser, Übernahme als Schätzung, Referenz bestätigt, Nachfragen, Abbruch); Browser-Durchlauf mit KI-Attrappe
- **Aktueller Stand:** umgesetzt

## Phase 5: KI-Küchendesigner

### Master #036: Modulare KI-Schnittstelle

- **Status:** Teilweise getestet
- **Zielsetzung:** Anbieterunabhängig
- **Beschreibung:** Offizielle SDKs (Anthropic, OpenAI), OpenAI-kompatibel für lokale Modelle/Gemini; Modell je Aufgabe; Kosten, Limit, Cache, Fehlerabbildung, Verbindungstest; Ausweichmodell bei Ablehnung (Anthropic).
- **Abhängigkeiten:** #002
- **Benötigte Ressourcen:** API-Schlüssel
- **Externe Schnittstellen:** OpenAI, Anthropic
- **Technische Risiken:** Preisänderungen; Modellwechsel
- **Kostenauswirkungen:** nutzungsabhängig
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Echter Aufruf je Anbieter
- **Testanforderungen:** Mock-Tests; Live-Test offen
- **Aktueller Stand:** umgesetzt

### Master #037: KI-Küchenberater mit Funktionsaufrufen

- **Status:** Teilweise getestet
- **Zielsetzung:** Wünsche → Planung
- **Beschreibung:** 15 validierte Werkzeuge; ändernde nur als Vorschlag mit Vorschau; Undo; Prompt-Injection-Regeln; Spracheingabe.
- **Abhängigkeiten:** #036, #038
- **Benötigte Ressourcen:** API-Schlüssel
- **Externe Schnittstellen:** KI-Anbieter
- **Technische Risiken:** Fehlinterpretationen → Vorschau/Bestätigung
- **Kostenauswirkungen:** nutzungsabhängig
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Test 14 grün; Beispielanfragen aus §9 live
- **Testanforderungen:** Unit; Live offen
- **Aktueller Stand:** umgesetzt

### Master #038: Regelbasierter Planer (Varianten)

- **Status:** Erfolgreich getestet
- **Zielsetzung:** 3 technisch plausible Varianten
- **Beschreibung:** Einzeilig, L, U, zweizeilig, Insel; Spüle am Wasseranschluss, Geschirrspüler daneben, Kochfeld mit Abstand, Hochschränke an Zeilenenden, Türschwenkbereiche frei.
- **Abhängigkeiten:** #034
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Sonderformen (G-Küche, Halbinsel, Schrägen) noch nicht
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 4 PT
- **Abnahmekriterien:** Sweep-Test grün
- **Testanforderungen:** Unit
- **Aktueller Stand:** umgesetzt

### Master #039: Verbesserungsvorschläge

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Automatische Optimierung
- **Beschreibung:** Auszüge statt Türen, höhere Hängeschränke, Backofen auf Augenhöhe, Passleisten, günstigere Geräte – mit Preis- und Prüfauswirkung, Übernehmen/Undo.
- **Abhängigkeiten:** #038
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Kein Vorschlag verschlechtert die Prüfung
- **Testanforderungen:** Unit
- **Aktueller Stand:** umgesetzt

### Master #040: Budget-Optimierer

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Beste Küche im Budget
- **Beschreibung:** Sperren, Pflichtmarken, Reserve, Regler mit Mehr-/Minderbudget, Greedy-Optimierung; 'im Budget' nur bei vollständigen Kosten.
- **Abhängigkeiten:** #043
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Optimierung nur mit vorhandenen Alternativen
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Tests 5/6/7 grün
- **Testanforderungen:** Unit
- **Aktueller Stand:** umgesetzt

### Master #041: Stilberatung & Kitchen DNA

- **Status:** Implementiert
- **Zielsetzung:** Persönliche Präferenzen
- **Beschreibung:** Stile, Farben, Materialien, Bild-Stilanalyse (KI), Daumen hoch/runter je Variante, Profil einsehen/ändern/löschen.
- **Abhängigkeiten:** #036
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** KI
- **Technische Risiken:** –
- **Kostenauswirkungen:** nutzungsabhängig
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Profil beeinflusst Planung
- **Testanforderungen:** manuell
- **Aktueller Stand:** umgesetzt

### Master #042: KI-Verbrauch, Limits, Zwischenspeicher

- **Status:** Teilweise getestet
- **Zielsetzung:** Kostenkontrolle
- **Beschreibung:** Verbrauch je Aufruf, Monatslimit (Gerät/Server), Cache für Analysen, Anzeige in Einstellungen.
- **Abhängigkeiten:** #036
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Limit greift; Cache vermeidet Doppelaufruf
- **Testanforderungen:** API-Test
- **Aktueller Stand:** umgesetzt

### Master #075: Mit ChatGPT anmelden (ChatGPT-Abo)

- **Status:** Teilweise getestet
- **Zielsetzung:** KI ohne API-Schlüssel über das ChatGPT-Abo
- **Beschreibung:** Wie Mathe-/Englisch-App: OAuth+PKCE, Loopback-Rückruf, ID-Token-Prüfung, Refresh, Widerruf; Android-Plugin KpChatGpt, Windows chatgpt.js; Responses-API store=false/stream=true; Modellliste; UX laut OpenAI (Continue with ChatGPT, Welcome-Hinweis, Manage usage, Using ChatGPT plan).
- **Abhängigkeiten:** #036
- **Benötigte Ressourcen:** ChatGPT-Konto mit Plus/Pro
- **Externe Schnittstellen:** auth.openai.com, api.openai.com
- **Technische Risiken:** Freigabe nur für Open-Source/lokale Apps; Websuche kontoabhängig
- **Kostenauswirkungen:** 0 € (Abo des Nutzers)
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Anmeldung, Modellwahl, Berater-Antwort mit echtem Konto auf Android und Windows
- **Testanforderungen:** Node-Test gegen nachgebauten Autorisierungsserver (4/4); Gerätetest offen
- **Aktueller Stand:** umgesetzt; Ablauf mit nachgebautem Server getestet

## Phase 6: Anbieter und Produkte

### Master #043: Produktdatenmodell & Import

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Belegbare Produkte
- **Beschreibung:** Alle Felder laut §17, Quelle + Zeitpunkt, CSV/JSON-Import mit Validierung, Gleichwertigkeit (identisch/gleichwertig/ähnlich), Systemkompatibilität.
- **Abhängigkeiten:** #003
- **Benötigte Ressourcen:** Händlerdateien
- **Externe Schnittstellen:** Händler
- **Technische Risiken:** Keine offenen Feeds
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Test 8 grün
- **Testanforderungen:** Unit
- **Aktueller Stand:** umgesetzt

### Master #044: Händleradapter-Architektur

- **Status:** Implementiert
- **Zielsetzung:** Erweiterbar je Anbieter
- **Beschreibung:** Adapterstatus ehrlich (Anfrage/Import/manuell/live), Auswahl der 7 passendsten Anbieter, Ausschluss/Bevorzugung, keine Provision im Ranking.
- **Abhängigkeiten:** #043
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Test 15 grün
- **Testanforderungen:** Unit
- **Aktueller Stand:** umgesetzt

### Master #045: Live-Händleranbindungen

- **Status:** Blockiert
- **Zielsetzung:** Echte Preise/Verfügbarkeiten
- **Beschreibung:** Nur über offizielle APIs/Feeds/Partnerverträge (Affiliate-Netzwerke prüfen: z. B. Produktfeeds über Partnerprogramme). Keine Umgehung von Schutzmaßnahmen.
- **Abhängigkeiten:** #044
- **Benötigte Ressourcen:** Partnerverträge
- **Externe Schnittstellen:** Händler, Affiliate-Netzwerke
- **Technische Risiken:** Nutzungsbedingungen, Verfügbarkeit
- **Kostenauswirkungen:** ggf. Gebühren
- **Geschätzter Aufwand:** je Händler 2–5 PT
- **Abnahmekriterien:** Mind. 1 Händler live mit Quelle/Zeitstempel
- **Testanforderungen:** Integrationstest
- **Aktueller Stand:** Ersetzt im Alltag durch Webrecherche (#076); offizielle APIs weiterhin nur mit Verträgen

### Master #046: Preisüberwachung (Hintergrunddienst)

- **Status:** Offen
- **Zielsetzung:** Benachrichtigung bei Preisänderung
- **Beschreibung:** Server-Job je überwachtem Produkt, Preisverlauf, Wunschpreis, Push/E-Mail. Benötigt #45 als Datenquelle.
- **Abhängigkeiten:** #045, #064
- **Benötigte Ressourcen:** Datenquelle
- **Externe Schnittstellen:** Händler
- **Technische Risiken:** ohne Datenquelle nicht sinnvoll
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Preisänderung erzeugt Hinweis
- **Testanforderungen:** Integrationstest
- **Aktueller Stand:** Manuell über erneute Recherche (#076) mit Preisverlauf; Hintergrunddienst offen

### Master #047: Angebotsvergleich, Top 3, Bewertung

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Nachvollziehbare Empfehlung
- **Beschreibung:** Klassifizierung (6 Stufen), 100-Punkte-Bewertung mit änderbarer Gewichtung, Ausschlusskriterien, Datenvollständigkeit, Fingerprint/Vergleichbarkeit, weniger als 3 wenn nötig.
- **Abhängigkeiten:** #043, #034
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Tests 15 grün
- **Testanforderungen:** Unit
- **Aktueller Stand:** umgesetzt

### Master #048: Strukturierte Angebotsanfrage

- **Status:** Implementiert
- **Zielsetzung:** Angebote einholen
- **Beschreibung:** Text mit Planungs-ID, Elementen, Leistungen; Kopieren/E-Mail – nie automatischer Versand.
- **Abhängigkeiten:** #047
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 0,5 PT
- **Abnahmekriterien:** Anfrage vollständig
- **Testanforderungen:** manuell
- **Aktueller Stand:** umgesetzt

### Master #049: Elektrogeräte-Konfigurator

- **Status:** Implementiert
- **Zielsetzung:** Geräte austauschen
- **Beschreibung:** Alternativen (günstigste, Preis-Leistung, hochwertigste, effizienteste), Pflichtmarke/Sperre, Neuprüfung von Maß/Preis.
- **Abhängigkeiten:** #043, #034
- **Benötigte Ressourcen:** Produktdaten
- **Externe Schnittstellen:** –
- **Technische Risiken:** nur mit importierten Daten
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Tausch aktualisiert Kosten/Prüfung
- **Testanforderungen:** manuell
- **Aktueller Stand:** umgesetzt

### Master #076: Automatische Händler-Webrecherche

- **Status:** Teilweise getestet
- **Zielsetzung:** Passende Produkte und Preise bei IKEA, XXXLutz & Co. automatisch finden
- **Beschreibung:** KI-Websuche je Händler-Domain, strukturierte Ergebnisse (Module, Geräte, Arbeitsplatte, Leistungen), Belegpflicht (Domain + Suchquelle), offene Positionen statt 0 €, Prüfung durch Nutzer, Preisverlauf.
- **Abhängigkeiten:** #036, #044
- **Benötigte Ressourcen:** KI mit Websuche
- **Externe Schnittstellen:** Websuche des KI-Anbieters, Händler-Websites (lesend über Suche)
- **Technische Risiken:** Suchqualität, Kombinationsartikel, Seitenänderungen
- **Kostenauswirkungen:** API: Websuche nutzungsabhängig; ChatGPT-Abo: Limits
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Für 3 Händler vollständige oder nachvollziehbar teilweise Angebote mit Links
- **Testanforderungen:** Unit (Belegpflicht, offene Positionen, Domainbeschränkung); Live-Test offen
- **Aktueller Stand:** umgesetzt; mit Attrappen getestet

## Phase 7: Auswertung

### Master #050: Excel-Export (17 Blätter)

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Auswertung in Excel
- **Beschreibung:** Formeln, Filter, Budgetampel, Hyperlinks, Kennzeichnung Schätzungen, Zeitplan, Betriebskosten.
- **Abhängigkeiten:** #040
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Diagramme (exceljs unterstützt keine) → Daten für Diagramme vorhanden
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Test 13 grün
- **Testanforderungen:** Unit + Browser-Download
- **Aktueller Stand:** umgesetzt (ohne native Diagramme)

### Master #051: PDF-Dokumentation

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Weitergabe an Küchenstudios
- **Beschreibung:** Deckblatt, Maße mit Status, bemaßter Grundriss, Stückliste, Kosten, Prüfbericht, offene Punkte.
- **Abhängigkeiten:** #034
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** 3D-Bilder/Fotos noch nicht im PDF
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Gültiges PDF
- **Testanforderungen:** Unit + Browser-Download
- **Aktueller Stand:** umgesetzt

### Master #052: Angebotsprüfer

- **Status:** Implementiert
- **Zielsetzung:** Fremdangebote prüfen
- **Beschreibung:** PDF/Foto → KI-Extraktion → Nutzer prüft jede Position → mit Original verknüpft; fehlende/unklare Leistungen.
- **Abhängigkeiten:** #036, #047
- **Benötigte Ressourcen:** API-Schlüssel
- **Externe Schnittstellen:** KI
- **Technische Risiken:** PDF-Text nur einfache PDFs; sonst Foto
- **Kostenauswirkungen:** nutzungsabhängig
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Angebot mit Positionen übernommen
- **Testanforderungen:** manuell mit Schlüssel
- **Aktueller Stand:** umgesetzt

### Master #053: Projektarchiv & Backups

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Datenhoheit
- **Beschreibung:** Archiv (inkl. Medien) exportieren/importieren, tägliche lokale Sicherung, Server-Versionen wiederherstellen.
- **Abhängigkeiten:** #003
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Archivgröße mit Videos
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Test 12 grün
- **Testanforderungen:** Unit
- **Aktueller Stand:** umgesetzt

### Master #054: Dashboard

- **Status:** Implementiert
- **Zielsetzung:** Überblick
- **Beschreibung:** Alle Kennzahlen aus echten Projektdaten, nächste Schritte, Wiedereinstieg.
- **Abhängigkeiten:** #006
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Werte ändern sich mit Projekt
- **Testanforderungen:** Browser-Smoke
- **Aktueller Stand:** umgesetzt

### Master #055: Betriebskosten 5/10/15 Jahre

- **Status:** Implementiert
- **Zielsetzung:** Gesamtkosten
- **Beschreibung:** Aus Herstellerverbrauch, eigene Strom-/Wasserpreise, Annahmen offen.
- **Abhängigkeiten:** #043
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 0,5 PT
- **Abnahmekriterien:** Berechnung nachvollziehbar
- **Testanforderungen:** manuell
- **Aktueller Stand:** umgesetzt

### Master #056: Kontrollierter Excel-Import

- **Status:** Implementiert
- **Zielsetzung:** Änderungen zurückführen
- **Beschreibung:** Budget und Gerätepreise aus der exportierten Datei, jede Änderung einzeln bestätigen.
- **Abhängigkeiten:** #050
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Änderungen erscheinen erst nach Bestätigung
- **Testanforderungen:** manuell
- **Aktueller Stand:** umgesetzt

## Phase 8: Erweiterte Funktionen

### Master #057: LiveScan Companion

- **Status:** Implementiert
- **Zielsetzung:** Handy scannt, PC zeigt
- **Beschreibung:** Live-Kanal (SSE): Maße/Fotos-Ereignisse in Echtzeit, Rückmeldungen an das Handy, automatischer Abgleich.
- **Abhängigkeiten:** #015
- **Benötigte Ressourcen:** Server
- **Externe Schnittstellen:** –
- **Technische Risiken:** AR-Daten erst mit #026
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Ereignis erscheint < 2 s am PC
- **Testanforderungen:** Gerätetest
- **Aktueller Stand:** umgesetzt

### Master #058: AR-Vorschau im Raum

- **Status:** Offen
- **Zielsetzung:** Küche im echten Raum
- **Beschreibung:** ARCore/WebXR: geplante Module im Raum platzieren.
- **Abhängigkeiten:** #026
- **Benötigte Ressourcen:** Testgeräte
- **Externe Schnittstellen:** ARCore
- **Technische Risiken:** Tracking-Genauigkeit
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 5 PT
- **Abnahmekriterien:** Vorschau auf kompatiblem Gerät
- **Testanforderungen:** Gerätetest
- **Aktueller Stand:** offen

### Master #059: Fotorealistische & KI-Visualisierung

- **Status:** Offen
- **Zielsetzung:** Realistische Darstellung
- **Beschreibung:** PBR-Materialien/HDRI (geometriegebunden) und optional KI-Bilder (klar als kreativ gekennzeichnet).
- **Abhängigkeiten:** #031
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** Bild-KI
- **Technische Risiken:** Kosten je Bild
- **Kostenauswirkungen:** nutzungsabhängig
- **Geschätzter Aufwand:** 5 PT
- **Abnahmekriterien:** Drei Darstellungsarten getrennt
- **Testanforderungen:** manuell
- **Aktueller Stand:** offen

### Master #060: Vorher-Nachher-Vorschau

- **Status:** Implementiert
- **Zielsetzung:** Vergleich mit Bestand
- **Beschreibung:** Schieberegler Foto ↔ geplante Ansicht, Farbtausch live; perspektivgleicher Abgleich offen.
- **Abhängigkeiten:** #031
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Kamerakalibrierung fehlt
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Regler funktioniert
- **Testanforderungen:** Browser
- **Aktueller Stand:** umgesetzt (Basis)

### Master #061: Kitchen Simulator

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Arbeitswege prüfen
- **Beschreibung:** Typischer Ablauf, Gesamtweg, Konflikte bei 2 Personen.
- **Abhängigkeiten:** #034
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Wege werden berechnet
- **Testanforderungen:** Unit
- **Aktueller Stand:** umgesetzt

### Master #062: Smart Storage

- **Status:** Erfolgreich getestet
- **Zielsetzung:** Passender Stauraum
- **Beschreibung:** Volumen je Schrankart, Bedarf je Gruppe/Personen (Annahmen), Vorschläge.
- **Abhängigkeiten:** #038
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** Innenmaße herstellerabhängig
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Bedarf/Verfügbarkeit angezeigt
- **Testanforderungen:** Unit
- **Aktueller Stand:** umgesetzt

### Master #063: Familienmodus

- **Status:** Teilweise getestet
- **Zielsetzung:** Gemeinsam planen
- **Beschreibung:** Server: Mitglieder mit Rollen (Lesen/Bearbeiten) getestet; App: Bewertungen je Variante. Einladungs-UI, Kommentare, Abstimmungen offen.
- **Abhängigkeiten:** #013
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Zweites Konto bearbeitet Projekt
- **Testanforderungen:** API-Test
- **Aktueller Stand:** Server fertig, UI teilweise

### Master #064: Push-Benachrichtigungen

- **Status:** Offen
- **Zielsetzung:** Hinweise auf Updates/Preise
- **Beschreibung:** Firebase Cloud Messaging (Android), Web-Push.
- **Abhängigkeiten:** #013
- **Benötigte Ressourcen:** Firebase-Projekt
- **Externe Schnittstellen:** Google
- **Technische Risiken:** Datenschutz
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Push kommt an
- **Testanforderungen:** Gerätetest
- **Aktueller Stand:** offen

### Master #065: Mehrsprachigkeit & weitere Länder

- **Status:** Optional
- **Zielsetzung:** Internationalisierung
- **Beschreibung:** Texte auslagern, Währung/Einheiten.
- **Abhängigkeiten:** #010
- **Benötigte Ressourcen:** Übersetzungen
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** variabel
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Englisch verfügbar
- **Testanforderungen:** manuell
- **Aktueller Stand:** optional

### Master #066: iOS-Version (RoomPlan)

- **Status:** Optional
- **Zielsetzung:** iPhone-Nutzer
- **Beschreibung:** Capacitor iOS + RoomPlan/LiDAR.
- **Abhängigkeiten:** #011
- **Benötigte Ressourcen:** Mac, Apple Developer
- **Externe Schnittstellen:** Apple
- **Technische Risiken:** Kosten
- **Kostenauswirkungen:** 99 USD/Jahr
- **Geschätzter Aufwand:** 8 PT
- **Abnahmekriterien:** App im TestFlight
- **Testanforderungen:** Gerätetest
- **Aktueller Stand:** optional

## Phase 9: Produktionsreife

### Master #067: Update-Funktion Android/Windows

- **Status:** Implementiert
- **Zielsetzung:** Sichere Updates
- **Beschreibung:** GitHub Releases, Kanäle, Ed25519-signierte Prüfsummen, SHA-256 (Android nativ), electron-updater + Signaturprüfung, Daten bleiben erhalten.
- **Abhängigkeiten:** #008, #011, #012
- **Benötigte Ressourcen:** UPDATE_SIGNING_KEY, Android-Keystore
- **Externe Schnittstellen:** GitHub
- **Technische Risiken:** Ohne Secrets keine automatische Installation
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Test 16 grün; Update Alpha n → n+1 auf Gerät
- **Testanforderungen:** Unit; Gerätetest offen
- **Aktueller Stand:** umgesetzt

### Master #068: Sicherheitsprüfung

- **Status:** Offen
- **Zielsetzung:** Produktionsreife
- **Beschreibung:** Abhängigkeits-Audit, Pentest der API (Auth, IDOR, Upload), CSP, Datenschutz-Folgenabschätzung, AV-Verträge mit KI-Anbietern.
- **Abhängigkeiten:** #007
- **Benötigte Ressourcen:** ggf. externer Prüfer
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0–2.000 €
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Bericht ohne kritische Befunde
- **Testanforderungen:** Sicherheitstests
- **Aktueller Stand:** offen

### Master #069: Tests auf realen Endgeräten

- **Status:** Offen
- **Zielsetzung:** Funktion auf Geräten
- **Beschreibung:** Android (3 Geräte), Windows 10/11, Browser (Chrome, Edge, Firefox, Safari).
- **Abhängigkeiten:** #016
- **Benötigte Ressourcen:** Geräte
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 3 PT
- **Abnahmekriterien:** Testprotokoll
- **Testanforderungen:** manuell
- **Aktueller Stand:** offen

### Master #070: Leistungsoptimierung

- **Status:** Offen
- **Zielsetzung:** Schneller Start
- **Beschreibung:** Code-Splitting (Exporte, 3D, KI-SDKs nachladen; Bundle derzeit ~3,4 MB), 3D-Optimierung.
- **Abhängigkeiten:** #010
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** Start < 2 s auf Mittelklasse-Handy
- **Testanforderungen:** Messung
- **Aktueller Stand:** offen

### Master #071: Benutzerhandbuch & FAQ

- **Status:** Implementiert
- **Zielsetzung:** Verständliche Anleitung
- **Beschreibung:** USER-GUIDE.md in der App durchsuchbar; FAQ; kontextbezogene Hinweise.
- **Abhängigkeiten:** #010
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** 0 €
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Alle Pflichtthemen §46 enthalten
- **Testanforderungen:** Review
- **Aktueller Stand:** umgesetzt

### Master #072: Windows-Code-Signierung

- **Status:** Blockiert
- **Zielsetzung:** Keine SmartScreen-Warnung
- **Beschreibung:** OV/EV-Zertifikat oder Azure Trusted Signing.
- **Abhängigkeiten:** #012
- **Benötigte Ressourcen:** Zertifikat
- **Externe Schnittstellen:** CA/Microsoft
- **Technische Risiken:** Kosten
- **Kostenauswirkungen:** ca. 10 USD/Monat (Trusted Signing) bis 600 €/Jahr
- **Geschätzter Aufwand:** 1 PT
- **Abnahmekriterien:** Signierter Installer
- **Testanforderungen:** CI
- **Aktueller Stand:** Freigabe/Kosten nötig

### Master #073: Play-Store-Veröffentlichung

- **Status:** Optional
- **Zielsetzung:** Verbreitung
- **Beschreibung:** AAB wird gebaut (mit Keystore); Store-Eintrag, Datenschutzerklärung.
- **Abhängigkeiten:** #011
- **Benötigte Ressourcen:** Google-Play-Konto
- **Externe Schnittstellen:** Google
- **Technische Risiken:** Richtlinien
- **Kostenauswirkungen:** 25 USD einmalig
- **Geschätzter Aufwand:** 2 PT
- **Abnahmekriterien:** App im internen Test
- **Testanforderungen:** –
- **Aktueller Stand:** optional

### Master #074: Stabile Version 1.0

- **Status:** Offen
- **Zielsetzung:** Produktivbetrieb
- **Beschreibung:** Alle Abnahmetests grün, Gerätetests, Sicherheitsprüfung, Hosting, Signaturen.
- **Abhängigkeiten:** #067, #068, #069, #017
- **Benötigte Ressourcen:** –
- **Externe Schnittstellen:** –
- **Technische Risiken:** –
- **Kostenauswirkungen:** –
- **Geschätzter Aufwand:** –
- **Abnahmekriterien:** Abnahme durch Auftraggeber
- **Testanforderungen:** alle
- **Aktueller Stand:** offen
