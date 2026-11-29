# Kostenübersicht (Entwicklung & Betrieb)

Keine kostenpflichtigen Dienste wurden aktiviert. Alle Beträge sind Schätzungen (Stand 11/2026), vor Beauftragung prüfen.

| Posten | Art | Kosten | Kostenlose Alternative | Freigabe nötig |
|---|---|---|---|---|
| GitHub (öffentliches Repo, Actions, Releases, Pages) | monatlich | 0 € | – | nein |
| Server/VPS (2 vCPU, 4 GB, DE-Standort) | monatlich | ca. 5–10 € | Heimserver | **ja** |
| Domain (.de) | jährlich | ca. 5–15 € | Subdomain des Hosters | **ja** |
| TLS-Zertifikat | – | 0 € (Let’s Encrypt) | – | nein |
| Datensicherung (Objektspeicher) | monatlich | ca. 1–3 € | Backup auf zweitem Datenträger | ja |
| E-Mail-Versand (SMTP) | monatlich | 0–10 € | Postfach des Hosters | ja |
| KI – Anthropic | nutzungsabhängig | Opus 5.5: 4 $/20 $ je 1 Mio. Tokens (Ein-/Ausgabe); Haiku 5.5: 0,10 $/0,50 $ | lokales Modell (OpenAI-kompatibel) | ja (Schlüssel) |
| KI – ChatGPT-Abo des Nutzers („Mit ChatGPT anmelden“) | 0 € zusätzlich | Abo-Limits des Nutzers | – | nein |
| KI-Websuche für Händler-Recherche (API) | nutzungsabhängig | je Suche wenige Cent zzgl. Tokens (je Händler ca. 0,10–1 $) | ChatGPT-Abo | ja |
| KI – OpenAI | nutzungsabhängig | laut aktueller Preisliste (in App einstellbar) | lokales Modell | ja |
| Bildgenerierung (optional, #059) | je Bild | ca. 0,02–0,20 $ | geometriegebundene 3D-Ansicht | ja |
| Push (Firebase Cloud Messaging) | – | 0 € | – | nein |
| Windows-Code-Signierung | monatlich/jährlich | Azure Trusted Signing ca. 10 $/Monat bzw. OV-Zertifikat 200–600 €/Jahr | unsigniert (Warnung) | **ja** |
| Google Play Konto (optional) | einmalig | 25 $ | APK-Direktinstallation | ja |
| Apple Developer (iOS/Apple-Login, optional) | jährlich | 99 $ | – | ja |
| Händlerdaten/Partnerprogramme | variabel | Vertragsabhängig | Datei-Import | **ja** |
| Externer Sicherheitstest (vor 1.0) | einmalig | 0–2.000 € | interne Prüfung | ja |

## Typische KI-Kosten je Nutzer (Schätzung)
- Beratungsgespräch (5–10 Nachrichten, Opus 5.5, ~30k Eingabe/3k Ausgabe-Tokens je Antwort): ca. 0,15 $ pro Antwort → 1–2 $ je Gespräch
- Fotoanalyse (Opus 5.5): ca. 0,02–0,05 $ je Foto (zwischengespeichert)
- Einfache Aufgaben (Haiku 5.5): Bruchteile eines Cents
Steuerung: Monatslimit je Nutzer (`AI_MONTHLY_LIMIT_USD_PER_USER`, Standard 5 $), Cache, günstiges Modell für einfache Aufgaben.

## Ressourcenschonung
Lokale Planung ohne Server/KI möglich; Server = 1 Container mit SQLite; KI nur bei Bedarf.
