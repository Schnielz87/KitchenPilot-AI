# Datenmodell

Quelle: `packages/core/src/model.ts` (Schema-Version 1). Längen in **Millimetern**, Beträge in **Euro-Cent brutto** (19 % MwSt.).

## Projekt (`Project`)
| Feld | Bedeutung |
|---|---|
| `schemaVersion`, `id`, `name`, `createdAt`, `updatedAt`, `revision` | Identität, Versionierung (Revision = Serverstand) |
| `room` | Raum (siehe unten) |
| `wishes` | Wünsche/Kitchen DNA: Stile, Farben, Materialien, Geräte, Markenwünsche (`must`/`prefer`), Haushalt, Körpergröße, PLZ … |
| `budget` | `maxTotalCents` (null = keins), `includesServices`, `reservePercent` |
| `locks` | Sperren: `appliance:<kat>`, `module:<id>`, `tier` |
| `variants`, `activeVariantId` | Küchenvarianten |
| `products` | Produkte mit Quelle/Preis/Verlauf |
| `offers` | Angebote (Positionen, Dokumentverknüpfung) |
| `media` | Fotos/Videos/Pläne/Angebotsdokumente (Verweis auf lokalen Speicher) |
| `chat`, `tasks`, `comments` | KI-Verlauf, Aufgaben, Kommentare |
| `steps` | zuletzt aktiver Planungsschritt (Wiedereinstieg) |
| `settings` | Schätzung Dienstleistungen, Strom-/Wasserpreis, Bewertungsgewichte, Anbieter-Ausschluss/-Vorzug |
| `demo` | ausdrücklich Demodaten |

## Maß (`Measurement`)
`valueMm` (null = unbekannt), `status` (`confirmed` grün, `sensor` blau, `estimated` gelb, `unknown` rot), `method` (manual, laser, ar, lidar, depth, photo-reference, ai-estimate, floorplan, derived), `uncertaintyMm`, `measuredAt`, `source`, `mediaId`, `confirmed`, `confirmedAt`.
Regel: nur `confirmMeasure` bzw. manuelle Eingabe setzt `confirmed`; Sensorwerte ohne Unsicherheit gelten als Schätzung.

## Raum (`Room`)
- `walls[]`: `id`, `name`, `lengthMm`, `turnDeg` (Drehung zur nächsten Wand, gegen den Uhrzeigersinn; Inneres links)
- `heightMm`
- `openings[]`: Fenster/Tür/Durchgang mit `wallId`, `offsetMm`, `widthMm`, `heightMm`, `sillMm`, `swingInward`, `hinge`, `windowOpensInward`
- `connections[]`: water, drain, socket, stove, vent, gas, light – `visibility` visible/user/assumed
- `obstacles[]`: Heizkörper, Säule, Vorsprung, Nische, Rohr, Dachschräge – mit Maßen, `removable`
- `existing[]`: vorhandene Geräte/Möbel, `reuse`

## Variante & Modul
`Variant`: `strategy` (value/storage/design/custom), `layout` (single, galley, L, U, G, island, peninsula), `modules[]`, `worktop` (Material, Stärke, Höhe, Tiefe, Überstand), `style`, `applianceProducts`, `tier` (1–3), `ratings`, `createdBy` (rules/ai/user).
`Module`: `type` (base, base-drawer, base-corner, base-sink, base-cooktop, base-oven, dishwasher, wall, hood, tall, tall-fridge, tall-oven, tall-pantry, filler, island, shelf), `placement` (Wand + `offsetMm` oder frei x/y/Drehung), `widthMm/depthMm/heightMm/elevationMm`, `front` (Tür/Auszug/Klappe/Gerät, Anschlag), `appliances[]`, `productId`, `ventilation`, `locked`.

## Produkt, Kosten, Angebot
`Product`: Anbieter, Hersteller, Name, Kategorie, Artikelnr., GTIN, Küchensystem, Maße, Material, Farbe, Energieklasse, Verbrauch, Merkmale, Einbauanforderungen (Nischenmaße, Belüftung), Qualitätsstufe, `price` (Betrag, Quelle, Zeitpunkt, verified/estimated), Verfügbarkeit, Lieferzeit, Link, Garantie, `dataSource`, `priceHistory`, Wunschpreis, `isDemo`.
`CostLine`: Kategorie, Bezeichnung, Menge, `unitCents` (**null = offen**), Spanne, Status (confirmed/estimated/open), Anbieter, Produkt, Artikelnr., Link, Quelle, MwSt.
`Offer`: Anbieter, Variante, Positionen, `documentMediaId`, `verifiedDocument`, Lieferzeit. Einstufung berechnet (`classifyOffer`).

## Server-Tabellen (`server/src/db.ts`)
`users`, `sessions` (Hash, Art login/device, Projektbindung), `reset_tokens`, `projects` (JSON + Revision), `project_versions`, `project_members` (owner/editor/viewer), `pairings`, `audit`, `ai_usage`, `ai_keys` (AES-GCM), `ai_cache`, `schema_migrations`.

## Archivformat
`{ format: "kitchenpilot-archive", formatVersion: 1, exportedAt, app, project, media?: { [id]: { mime, base64 } } }`
