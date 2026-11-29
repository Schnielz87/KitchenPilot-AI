# Bekannte Probleme und Einschränkungen

| # | Bereich | Beschreibung | Umgehung / Plan |
|---|---|---|---|
| 1 | Händler | Kein Händler live angebunden; keine automatischen Preise | Import von Händlerdateien, Angebotsprüfer, Anfrage (Master #045) |
| 2 | AR | Keine AR-Vermessung, keine AR-Vorschau; nur Geräteprüfung | Manuelle Maße/Referenzmessung (#025/#026/#058) |
| 3 | Medien | Fotos/Videos werden nicht zum Server synchronisiert (nur Projektdaten) | Archiv mit Medien exportieren (#020) |
| 4 | Server | Noch nicht gehostet; ohne Server keine Synchronisierung/Kopplung | Docker-Image vorhanden (#017) |
| 5 | Updates | Ohne Secrets: Debug-signierte APK, unsignierte Prüfsummen → automatische Installation deaktiviert | Secrets setzen (INSTALLATION.md) |
| 6 | Windows | Installer nicht code-signiert → SmartScreen-Warnung | Zertifikat (#072) |
| 7 | Excel | Keine nativen Excel-Diagramme (Bibliothek unterstützt sie nicht); Daten für Diagramme vorhanden | ggf. Vorlagendatei mit Diagrammen |
| 8 | PDF | Fotos und 3D-Ansichten noch nicht im PDF; PDF-Text-Extraktion im Angebotsprüfer nur für einfache PDFs | Foto des Angebots hochladen |
| 9 | Planer | Keine G-Küche/Halbinsel automatisch, Dachschrägen nur als Warnung, freie Inselplatzierung nur im Designmodus | manuell nachbearbeiten |
| 10 | Angebote | Händlerangebote ordnen Schrankprodukte nicht automatisch Modulen zu → Möbelpositionen bleiben „offen“ | Angebot als Dokument prüfen |
| 11 | Preisüberwachung | Kein Hintergrunddienst aktiv | #046 |
| 12 | Login | Google/Apple-Anmeldung nicht aktiv (OAuth-Zugangsdaten fehlen) | E-Mail-Anmeldung |
| 13 | Familienmodus | Einladen nur per API, Kommentare/Abstimmungen fehlen in der Oberfläche | #063 |
| 14 | Leistung | Web-Bundle ~3,4 MB (Exporte, 3D, KI-SDKs) | Code-Splitting (#070) |
| 15 | Vorher/Nachher | Keine perspektivgleiche Kalibrierung | #060 |
| 16 | Sicherheit | Sitzungstoken in IndexedDB (Web) | CSP beim Hosting, #068 |
| 17 | Preise | Richtwerte sind grobe Annahmen (docs/ANNAHMEN-PREISE.md), nicht marktvalidiert | mit echten Angeboten kalibrieren |
| 18 | Lokal | In dieser Entwicklungsumgebung drosselt Maven Central zeitweise (HTTP 429) | Wiederholen; CI nicht betroffen |
