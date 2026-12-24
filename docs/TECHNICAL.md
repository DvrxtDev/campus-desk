# Campus Lost & Found System technical specification

## Actors and permissions

- Visitor: shared found-item catalog only. This applies to the local demonstration (`npm run dev`). A production build asks for sign-in first.
- Student: register, manage own reports and eligible found listings, submit or withdraw own pending claims, respond to proof requests, view own claim history and pickup pass.
- Staff: assigned collection desks only; claim evidence, decisions, physical intake/storage, assignment, archival/restore, pickup receipt and expired pass renewal.
- Administrator: all desks, staff account creation/activation/assignment, audit records, desk counts. A student registration cannot choose a staff role.

## Requirements traceability

| Requirement | Implementation |
|---|---|
| CRUD modules | Lost reports, found items, ownership claims |
| Search | Catalog filters, building aliases, inventory map, time/location matching |
| Authorization | bcrypt password verification; signed HS256 JWT; session revocation; database role/desk lookup |
| Multi-user concurrency | Unique approved claim per item, unique pickup per claim, scoped SQL writes and revision checks |
| Collection | Approval plus physical intake; expiring one-use code; staff identity verification; receipt and history |
| Privacy | Claim evidence/response, storage slots and private lost reports restricted; hotspot bands suppress small counts |
| Accessibility | Responsive CSS, English/Chinese interface, labels/keyboard navigation, structured loading and error messages |
| Persistence | D1 foreign-key relationships, migration history and R2 photo lifecycle |

## Request processing

```mermaid
flowchart TD
 A[React client] --> B[Worker REST router]
 B --> C{Authenticated action?}
 C -->|Yes| D[JWT signature and claims]
 D --> E[Revocable session and current role]
 E --> F[Service and desk authorization]
 C -->|Visitor catalog| F
 F --> G[(D1 SQLite)]
 F --> H[(R2 photos)]
```

The bearer JWT contains issuer, audience, subject, unique identifier, issuance and expiration. It does not grant a role by itself. Signature, expiry, digest membership, active account and role are checked on protected requests. Password hashes and signing keys are not returned by application endpoints.

## Relational design

```mermaid
erDiagram
 USERS ||--o{ SESSIONS : owns
 USERS ||--o{ LOST_REPORTS : reports
 USERS ||--o{ FOUND_ITEMS : finds
 CATEGORIES ||--o{ LOST_REPORTS : classifies
 CATEGORIES ||--o{ FOUND_ITEMS : classifies
 LOCATIONS ||--o{ LOST_REPORTS : primary
 LOST_REPORTS ||--o{ REPORT_LOCATIONS : alternatives
 LOCATIONS ||--o{ REPORT_LOCATIONS : identifies
 LOCATIONS ||--o{ FOUND_ITEMS : locates
 FOUND_ITEMS ||--o{ CLAIMS : receives
 USERS ||--o{ CLAIMS : submits
 CLAIMS ||--o{ CLAIM_EVENTS : records
 CLAIMS ||--o| PICKUP_PASSES : authorizes
 CLAIMS ||--o| PICKUPS : completes
 USERS ||--o| STAFF_PROFILES : has
 STAFF_PROFILES ||--o{ STAFF_DESK_ASSIGNMENTS : assigned
 COLLECTION_DESKS ||--o{ STAFF_DESK_ASSIGNMENTS : contains
 COLLECTION_DESKS o|--o{ FOUND_ITEMS : stores
 USERS ||--o{ AUDIT_LOGS : performs
 LOST_REPORTS ||--o{ MATCH_NOTIFICATIONS : matches
 FOUND_ITEMS ||--o{ MATCH_NOTIFICATIONS : matches
```

Seventeen tables including the isolated server-side `auth_signing_keys` table. See `db/schema.ts` and `drizzle/` for the authoritative column definitions, constraints and indexes. No signing secret is part of the ER export.

### Location normalization (3NF)

`lost_reports.location_id` is the required primary location. An optional place is a single row in `report_locations(report_id, location_id, position, pin_x, pin_y)`. The composite primary key prevents repeated places within one report. The unique key on (report_id, position) allows one row per slot, 1 or 2. The pin coordinates belong to this specific report and location and must be both present or both absent. Building and room depend only on location_id and stay in locations. This removes the repeating group, partial dependencies and transitive location attributes.

The API rejects the primary location as an alternative and checks that pins are near their chosen places. Report writes, changed locations and audit entries share a D1 batch. Deleting a report cascades to its alternatives. The server projects the ordered array at read time for listing, duplicate checks and matching. Only the primary location contributes to the heatmap.

## REST interface

Base path: `/api/`. JSON requests and responses unless reading a JPEG. Protected calls use `Authorization: Bearer <JWT>`.

| Method | Resource | Purpose |
|---|---|---|
| GET | /info | Demo availability |
| POST | /auth/register | Create student |
| POST | /auth/login | Authenticate |
| POST | /auth/logout | Revoke the current session |
| GET | /lookups | Category and location directory |
| GET, POST | /lost-reports | Own reports / create |
| GET, PATCH, DELETE | /lost-reports/:id | Read/update/delete own record |
| GET, POST | /found-items | Catalog / create listing |
| GET, PATCH, DELETE | /found-items/:id | Detail / authorized update/delete |
| GET, POST | /claims | Scoped list / submit ownership claim |
| GET, PATCH, DELETE | /claims/:id | Detail / amend/withdraw pending claim |
| POST | /claims/:id/request | Additional or in-person proof |
| POST | /claims/:id/decision | Approve/reject |
| POST | /claims/:id/pickup | Verify pass and record handover |
| POST | /claims/:id/renew-pass | Replace expired/missing pass for received, uncollected item |
| GET, PATCH | /notifications[/:id] | Match inbox / mark read |
| GET | /spatial-hotspots | Administrator or scoped desk staff: aggregate lost-location bands |
| GET | /operations[/:id] | Physical inventory and scoped history |
| PATCH | /operations/:id | Intake, storage, archive, restore |
| GET, POST | /admin/staff | Administrator only: desk summaries and roster / create desk staff |
| PATCH | /admin/staff/:id | Administrator only: update assignments and account status |
| GET | /admin/audit?before=:id | Administrator only: audit history (optional exclusive cursor) |
| GET | /images/:key | Authorized JPEG |

Responses use appropriate 2xx, 400 validation, 401 authentication, 403 permission, 404 not found, 405 unsupported method, 409 conflict, 413 too large, and 500 generic failures.

### Administration and analytics API details

All `/admin/*` routes require an active administrator session. A missing or invalid session returns 401; an authenticated student or desk staff member receives 403.

| Route | Request and successful response |
|---|---|
| GET /admin/staff | 200: `{ desks, staff }`. Each desk has `id, name, pending, ready`; each desk staff account has `id, name, email, active, revision, desks` (desk IDs). Administrator and student accounts are omitted. The browser calculates active staff counts and applies name/email and desk filters; there are no corresponding server query parameters. |
| POST /admin/staff | Body: `name, email, password, desks` (non-empty array of valid desk IDs, up to 20 submitted entries). Creates an active desk staff account, not another administrator. Returns 201 with `{ id }`; duplicate email returns 409. |
| PATCH /admin/staff/:id | Body: `desks, active, revision` (current revision, boolean status). Returns 200 with `{ ok: true }`; stale revision returns 409 and an unknown/non-staff ID returns 404 for an otherwise valid request. A successful update revokes that account's sessions. |
| GET /admin/audit | 200: `{ events, more }`. Each event includes `id, created_at, event, entity, target_id, detail, actor`. At most 40 rows ordered by descending ID. Omit `before` for the newest page; supply the final ID of the current page for the next older page. The cursor is exclusive; `more` indicates another page, and an invalid ID returns 400. |
| GET /spatial-hotspots | 200: array of `{ location_id, band, level }` for the last 90 days through today in China time. Administrators see both campuses; desk staff see assigned desks only. Suppresses locations with fewer than three distinct reporting accounts and returns ranges rather than exact counts. |

See the [administration verification guide](ADMIN-VERIFICATION.md) for counter definitions and repeatable workflow checks.

## Operational safeguards and limitations

Claims and claim-timeline changes are transactional; stale revisions are rejected. The database permits one approved claim per item and one pickup receipt per claim. Renewing an expired pass replaces its code without disclosing it to staff; old, used and unissued codes fail. Staff scope is enforced in the write query. An approval is not physical possession: intake is recorded separately.

This is an academic prototype with built-in fictional demo credentials. It runs locally. Real deployment would require individual university identities, secure external secret management and rotation, login abuse protection, formal data retention, institutional map/data permission, monitoring and a privacy review.
