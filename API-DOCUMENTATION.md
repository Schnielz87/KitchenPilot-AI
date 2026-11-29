# API-Dokumentation (Server)

Basis: `https://<server>/api`. JSON. Authentifizierung: `Authorization: Bearer <Token>`. Fehler: `{ "error": "Text" }` + HTTP-Status.

## Konto
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/health` | Status, Schema-Version |
| POST | `/auth/register` | `{email, password, deviceName?}` → `{token, user}` (409 bei vorhandenem Konto) |
| POST | `/auth/login` | `{email, password, totp?}` → `{token}`; 401 mit `totpRequired` bei 2FA |
| POST | `/auth/logout` | Sitzung beenden |
| POST | `/auth/password/forgot` | `{email}` → E-Mail mit Link (30 min) |
| POST | `/auth/password/reset` | `{token, password}` – meldet alle Geräte ab |
| POST | `/auth/2fa/setup` | → `{secret, otpauth}` |
| POST | `/auth/2fa/enable` | `{code}` |
| GET | `/me` | Profil, Sitzungsart |
| PUT | `/me/settings` | Einstellungen (≤ 20 KB) |
| GET | `/me/export` | DSGVO-Datenexport |
| DELETE | `/me` | `{password}` – Konto und alle Projekte löschen |
| GET | `/sessions` | Geräte/Sitzungen |
| DELETE | `/sessions/:id` | Gerät trennen |

## Projekte
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/projects` | eigene + geteilte Projekte |
| GET | `/projects/:id` | `{project, revision, role}` |
| PUT | `/projects/:id` | `{project, baseRevision?, device?}` → `{revision}`; **409** mit aktuellem Stand bei veralteter Basis |
| DELETE | `/projects/:id` | löschen (Eigentümer) |
| GET | `/projects/:id/versions` | Versionsliste |
| GET | `/projects/:id/versions/:rev` | Version abrufen |
| GET/POST | `/projects/:id/members` | Mitglieder; `{email, role: editor|viewer}` |
| DELETE | `/projects/:id/members/:email` | entfernen |
| GET | `/projects/:id/events` | Server-Sent Events: `hello`, `revision`, `live` |
| POST | `/projects/:id/live` | `{type, payload}` (≤ 200 KB) an alle verbundenen Geräte |

## Kopplung
| Methode | Pfad | Beschreibung |
|---|---|---|
| POST | `/pair/request` | ohne Anmeldung (PC) → `{pairingId, code, pollSecret, expiresAt, qr}` (5 min) |
| POST | `/pair/approve` | angemeldet (Handy): `{pairingId, code, projectId}`; max. 5 Fehlversuche; 410 abgelaufen |
| POST | `/pair/poll` | `{pairingId, pollSecret}` → `pending` oder einmalig `{token, projectId}` |
| POST | `/pair/offer` | angemeldet: `{projectId}` → Code + Link (10 min) |
| POST | `/pair/redeem` | `{code, deviceName}` → `{token, projectId}` (einmalig) |

## KI
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/ai/status` | Schlüsselverfügbarkeit, Monatsverbrauch, Limit |
| PUT | `/ai/key` | `{provider, apiKey}` – AES-256-GCM gespeichert, nie zurückgegeben |
| DELETE | `/ai/key/:provider` | löschen |
| GET | `/ai/usage` | letzte 200 Aufrufe |
| POST | `/ai/turn` | `{request: TurnRequest, provider?, models?, purpose?, cache?}` → `TurnResult` |

Rate-Limits: Anmeldung/Wiederherstellung 10/min, Kopplung 20/min, KI 30/min je IP.
