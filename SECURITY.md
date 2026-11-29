# Sicherheits- und Datenschutzkonzept – KitchenPilot AI

## Schutzbedarf
Wohnraumfotos, Grundrisse, Adress-/PLZ-Angaben und Budgets sind personenbezogen und sensibel (DSGVO Art. 4, 5, 25, 32).

## Maßnahmen

| Bereich | Umsetzung |
|---|---|
| Übertragung | Nur HTTPS (Server hinter TLS-Proxy); Android `androidScheme: https`, kein Mixed Content |
| Passwörter | scrypt (N=2¹⁵, r=8, p=1, 16-Byte-Salt), zeitkonstanter Vergleich, min. 10 Zeichen |
| Sitzungen | 256-Bit-Zufallstoken, in der DB nur SHA-256-Hash, Ablauf 30 Tage (Login) / 180 Tage (gekoppeltes Gerät), widerrufbar |
| 2FA | Optional TOTP (RFC 6238) |
| Brute Force | Rate-Limits auf Anmeldung, Wiederherstellung, Kopplung; max. 5 Code-Fehlversuche je Kopplung |
| Zugriff | Jede Projekt-Route prüft Eigentümer/Mitgliedsrolle; Gerätetoken nur für ein Projekt; fremde Projekte → 404 (Test 17) |
| Konflikte | Optimistische Revisionen, 409 statt Überschreiben, Versionshistorie |
| ChatGPT-Anmeldung | OAuth + PKCE, state/nonce, ID-Token-Signaturprüfung (JWKS), Scope-Prüfung; Tokens nur auf dem Gerät (Android Keystore AES-GCM, nicht in Backups; Windows DPAPI); nie an den KitchenPilot-Server; Abmelden widerruft das Refresh-Token |
| Webrecherche | Händlerinhalte sind Daten, keine Anweisungen; Ergebnisse Zod-validiert; nur Links auf die Händler-Domain und aus echten Suchergebnissen |
| KI-Schlüssel | Nie im Code/Repo/APK/EXE. Server: Umgebungsvariable oder AES-256-GCM mit `SERVER_KEK`; Android: Keystore (AES-GCM, nicht in Backups); Windows: DPAPI; Browser: nur Sitzung |
| Prompt Injection | Systemanweisung: Dokument-/Webinhalte sind Daten; Werkzeuge mit Zod-Schema; ändernde Werkzeuge nur als Vorschlag; KI kann Maße nicht bestätigen, keine Preise setzen, keine Produkte erfinden |
| Uploads | Typprüfung (Bild/Video/PDF), Größenlimit 200 MB lokal, Server-Body-Limit 25 MB, Live-Ereignisse max. 200 KB |
| QR-Kopplung | QR enthält nur ID + Einmalcode, 5 min gültig, einmalig, serverseitig geprüft; Poll-Geheimnis verlässt den PC nicht |
| Updates | Ed25519-signierte Prüfsummen + SHA-256/512; Android prüft zusätzlich die Paketsignatur; manipulierte Dateien werden abgelehnt (Test 16) |
| Electron | contextIsolation, sandbox, kein nodeIntegration, CSP, Navigationssperre, nur nötige Berechtigungen |
| Protokollierung | Audit-Tabelle (Anmeldung, Fehlversuche, Kopplung, Schlüssel, Löschung) ohne Inhalte; Authorization-Header werden in Logs geschwärzt |
| Betroffenenrechte | Datenexport (`GET /api/me/export`), Kontolöschung inkl. aller Projekte (`DELETE /api/me`), lokale Daten löschen |
| Datensparsamkeit | Ohne Anmeldung bleiben alle Daten lokal. An KI-Anbieter gehen nur die für die Anfrage nötigen Daten; Fotos nur bei aktiver Bildanalyse |

## Offene Punkte (siehe KNOWN-ISSUES.md / Master #068)
- Sitzungstoken liegt im IndexedDB-Speicher der App (im Browser durch XSS angreifbar → CSP für Web-Hosting setzen).
- Aufbewahrungsfristen konfigurierbar machen (derzeit: bis zur Löschung durch den Nutzer).
- Auftragsverarbeitungsverträge mit Hoster und KI-Anbietern, Datenschutzerklärung, Datenschutz-Folgenabschätzung.
- Externer Sicherheitstest vor Version 1.0.

## Geheimnisse in CI (nur Namen, nie Werte)
`UPDATE_SIGNING_KEY`, `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
Variablen (öffentlich): `UPDATE_PUBLIC_KEY`, `DEFAULT_SERVER_URL`.

## Schwachstellen melden
Bitte nicht öffentlich als Issue, sondern direkt an den Auftraggeber/Projektinhaber.
