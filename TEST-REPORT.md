# Testbericht

Stand: 2026-11-29 · Umgebung: Linux-Container, Node 22.23, Chromium (Playwright)

## Automatisierte Tests – Ergebnis
| Paket | Tests | Ergebnis |
|---|---|---|
| `packages/core` (Vitest) | 35 | ✅ alle bestanden |
| `server` (Vitest, Fastify inject, SQLite im Speicher) | 14 | ✅ alle bestanden |
| `apps/desktop` „Mit ChatGPT anmelden“ (node:test gegen nachgebauten OpenAI-Autorisierungsserver: Erfolg, Erneuerung, Abmelden, fehlender Abo-Scope, falsche nonce, Ablehnung) | 4 | ✅ |
| Android-Java-Plugins inkl. KpChatGpt (Gradle compileReleaseJavaWithJavac) | – | ✅ |
| Typprüfung core/web/server (tsc) | – | ✅ fehlerfrei |
| Web-Build (Vite) | – | ✅ |
| Android-Release-Build lokal (Gradle, unsigniert) | – | ✅ kompiliert (inkl. nativer Plugins) |
| CI-Lauf „Build & Release“ (Linux + Windows) | – | ✅ v0.1.4-alpha: APK, Setup.exe, Web, Server, SHA256SUMS |

## Pflichtszenarien §45
| Nr. | Szenario | Art | Ergebnis |
|---|---|---|---|
| 1 | Rekonstruktion aus bestätigten Maßen | Unit | ✅ |
| 2 | Geschätzte Maße nicht als bestätigt | Unit | ✅ |
| 3 | Zu große Komponente erkannt | Unit | ✅ |
| 4 | Kollidierende Türen → nicht bestellbereit | Unit | ✅ |
| 5 | Budget 10.000 € korrekt | Unit | ✅ |
| 6 | Pflicht-Miele-Backofen bleibt | Unit | ✅ |
| 7 | Unbekannte Montage ≠ 0 € | Unit | ✅ |
| 8 | Produkt mit Datenquelle | Unit | ✅ |
| 9 | Scan Android erscheint am PC | API (Server) | ✅ automatisiert · ⏳ auf echten Geräten offen |
| 10 | Abgelaufener QR-Code unbrauchbar | API | ✅ |
| 11 | Kein unbemerkter Datenverlust | Unit + API | ✅ |
| 12 | Update erhält Projekte | Unit (Archiv/Migration) | ✅ · ⏳ echtes App-Update offen |
| 13 | Excel: Summen, Formeln, Links | Unit (Datei wird neu eingelesen) | ✅ |
| 14 | KI-Fehler beschädigt keine Daten | Unit | ✅ |
| 15 | Händlerausfall → keine erfundenen Angebote | Unit | ✅ |
| 16 | Manipulierte Update-Datei abgelehnt | Unit (Ed25519 + SHA-256) | ✅ |
| 17 | Kein Fremdzugriff | API | ✅ |

## Weitere Tests
- Händler-Recherche: nur Links auf die Händler-Domain und aus echten Suchquellen werden übernommen, erfundene/fremde Links verworfen, fehlende Positionen offen, Nutzerprüfung bestätigt nur belegte Preise ✅
- Planer-Sweep: 180+ Raumgrößen (2,0–5,6 m × 1,8–5,0 m, mit/ohne Tür) → keine Variante mit kritischem Befund ✅
- Verbesserungsvorschläge verschlechtern die Prüfung nie ✅; Stauraum/Simulator berechnet ✅
- Server: Registrierung/Login/Logout, Passwort-Reset (einmalig), TOTP-2FA, Familienmodus-Rollen, Kopplungscode, Fehlversuchsgrenze, KI-Proxy ohne/mit Schlüssel, Cache, DSGVO-Export/Löschung ✅

## Manuelle Tests (Browser, Playwright, Chromium)
- Alle 12 Bereiche mit Demoprojekt geöffnet, **keine Konsolenfehler**; Varianten erzeugt; Angebote zusammengestellt; XLSX und PDF heruntergeladen ✅
- Mobil 390 px: keine horizontale Scrollleiste (nach Korrektur) ✅
- 3D-Ansicht: Puppenhaus- und Augenhöhe-Perspektive geprüft (Screenshots) ✅

## Nicht getestet (ehrlich)
- „Mit ChatGPT anmelden“ gegen den echten OpenAI-Server und Recherche mit echter Websuche
- Echte KI-Aufrufe (kein API-Schlüssel in dieser Umgebung) – nur mit Attrappen getestet
- Android-App auf einem echten Gerät, Windows-Anwendung auf Windows
- Update-Vorgang Version n → n+1 auf Geräten
- E-Mail-Versand über SMTP
