# Ressourcen, Verantwortlichkeiten, Freigaben

## Rollen
| Rolle | Wer | Verantwortung |
|---|---|---|
| Auftraggeber | Niels Lorenz | Ziele, Budget, Freigaben, Zugangsdaten, Abnahme |
| Entwicklung (KI-Sitzungen) | Claude Code | Architektur, Code, Tests, Dokumentation, CI |
| Fachbetriebe | extern | Elektro-/Sanitär-/Bauarbeiten (Hinweis in der App) |

## Was autonom erledigt werden kann
Code, Tests, Dokumentation, Roadmap, CI-Workflows, Alpha-Releases auf `develop`, Fehlerbehebung, Refactoring, neue Funktionen ohne Kosten.

## Was eine Entscheidung oder Freigabe des Auftraggebers braucht
| Thema | Benötigt | Warum |
|---|---|---|
| Hosting des Servers | Anbieterwahl, Vertrag, Domain | Kosten, Datenschutz (Master #017) |
| Signaturschlüssel | `UPDATE_SIGNING_KEY`, Android-Keystore als Secrets | dauerhafte Update-Fähigkeit; nur der Inhaber darf Schlüssel verwahren |
| KI-Anbieter | API-Schlüssel (Betreiber) oder Entscheidung „nur Nutzerschlüssel“ | Kosten |
| Stabile Releases | Freigabe im Environment `release-stable`, Merge nach `main` | Qualitätstor |
| Händleranbindungen | Partnerverträge/API-Zugänge | Nutzungsbedingungen (#045) |
| Google/Apple-Login | OAuth-Clients | Konten beim Anbieter (#005) |
| Code-Signierung Windows | Zertifikat/Trusted Signing | Kosten (#072) |
| Play Store | Entwicklerkonto | Kosten, Richtlinien (#073) |
| Rechtliches | Impressum, Datenschutzerklärung, AV-Verträge | Haftung |
| GitHub Pages | in den Repo-Einstellungen aktivieren | Web-Veröffentlichung |

## Technische Ressourcen
GitHub-Repo `Schnielz87/KitchenPilot-AI` (öffentlich – Quellcode ist damit einsehbar; für privaten Code Repo auf „privat“ stellen und Downloads in ein separates öffentliches Repo verlagern, siehe HANDOVER), GitHub Actions (Linux + Windows-Runner), 3 Android-Testgeräte (ARCore-fähig + nicht fähig), 1 Windows-PC.
