# Aktueller Stand – KitchenPilot AI

**Version:** 0.1.x-alpha (Entwicklungsstand) · **Branch:** `develop` · **Datum:** 2026-11-29

## Kurzfassung
Die Fachlogik (Planung, Prüfung, Kosten, Budget, Angebote, KI-Werkzeuge, Exporte) ist umgesetzt und mit 43 automatisierten Tests abgesichert –
alle 17 Pflichtszenarien des Masterprompts sind automatisiert grün (Szenario 9/12 zusätzlich noch auf echten Geräten zu prüfen).
Web-App/PWA läuft fehlerfrei im Browser; Android-Projekt baut lokal; Windows-Installer und Releases entstehen in GitHub Actions.

## Funktionen je Plattform
| Funktion | Web/PWA | Android | Windows |
|---|---|---|---|
| Raum erfassen, Maße mit Vertrauensstufen | ✅ | ✅ | ✅ |
| Fotos/Video, Qualitätsprüfung, Scan-Assistent | ✅ (Upload) | ✅ (Kamera) | ✅ (Datei) |
| Referenzmessung, KI-Bildanalyse | ✅ | ✅ | ✅ |
| Geräteprüfung (ARCore/Tiefensensor) | teilweise | ✅ | – |
| AR-Vermessung / AR-Vorschau | ❌ | ❌ (geplant) | – |
| Varianten, 2D/3D, Editor, Prüfung | ✅ | ✅ | ✅ (große Monitore, 2D+3D parallel) |
| Kosten, Budget-Optimierer, Angebote, Top 3 | ✅ | ✅ | ✅ |
| KI-Berater | ✅ (Schlüssel nur Sitzung) | ✅ (Keystore) | ✅ (DPAPI, eigenes Fenster) |
| Excel/PDF/Archiv | ✅ | ✅ (Teilen) | ✅ (Speichern-Dialog) |
| Konto, Sync, QR-Kopplung, LiveScan | ✅* | ✅* | ✅* |
| Updates mit Signaturprüfung | Neu laden | ✅** | ✅** |

\* erfordert gehosteten Server · \*\* erfordert Signatur-Secrets

## Blockaden (Zugangsdaten/Entscheidungen des Auftraggebers)
1. Server-Hosting + Domain (#017)
2. Secrets für Update-Signatur und Android-Keystore (INSTALLATION.md)
3. KI-API-Schlüssel (Betreiber) oder Entscheidung „nur Nutzerschlüssel“
4. Händler-Partnerschaften für Live-Preise (#045)
5. OAuth (Google/Apple), Windows-Code-Signierung

## Roadmap-Stand
Siehe [MASTER-ROADMAP.md](MASTER-ROADMAP.md): 74 Masterpunkte – 16 erfolgreich getestet, 12 teilweise getestet, 23 implementiert, 2 in Bearbeitung, 1 geplant, 12 offen, 3 blockiert, 5 optional.
