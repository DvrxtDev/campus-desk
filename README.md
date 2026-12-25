# Campus Lost & Found System

An unofficial Software Project Training course project. A bilingual campus property desk connects lost reports, found inventory, private ownership verification and a recorded handover. Demo accounts and sample records are fictional. Do not use real student credentials or sensitive identifiers.

## Team and module focus

The four members are equal full-stack developers.

| Member | Module focus |
|---|---|
| Doha Boustial | Pickup & Inventory: pickup tracking, QR verification and physical inventory |
| Ilyas Hamdouni | Lost & Found Reporting: report submission, item listings, search and filtering |
| Hamza Amri | Claim Verification: claim submission, ownership evidence and verification |
| Aya Dihem | Administration & Analytics: staff workflows, dashboard, audit history and analytics |

The team shares coordination, the final version and the submission. Each member is responsible for the interface, service logic, database interactions, tests, documentation and commits of their module. These are assignments, not a record of completed work. See [Modules and responsibilities](docs/MODULES.md) for the files, endpoints, tables and tests.

## Features

- Lost reports with a time range, up to three possible places and an optional photo
- Found item catalog with search by item name, category, building or campus map, in English and Chinese
- Suggested matches with an alert inbox, and a warning before a student sends the same report twice
- Ownership claims with private proof, extra questions, an in-person check and a claim timeline
- Side by side comparison of competing claims, with only one approval per item
- Physical intake, storage slots, archive and restore, and an item history
- Single-use pickup pass with a QR code, seven-day expiry, renewal and one receipt
- Staff accounts, desk assignments, audit history and a lost item hotspot layer on the campus map
- Four roles: visitor, student, desk staff and administrator
- A layout for desktop and phone screens

## Project folders

| Course structure | In this repository |
|---|---|
| `frontend/` | `app/` holds the React interface. `public/` holds images and fonts |
| `backend/` | `worker/` holds the REST API |
| `database/schema.sql` | `database/schema.sql`. The migrations are in `drizzle/` and the schema source is `db/schema.ts` |
| Tests | `tests/` |
| Documentation | `docs/`. The course reports are in `docs/reports/` |

The interface and the API run from one project, so there is one `package.json` and one start command.

## Install and run (Windows, macOS or Linux)

You need Node.js 22.13 or later (Node 24 is recommended), npm and an internet connection for the first installation. Open a terminal in the project folder and run these commands one at a time:

```sh
npm ci
npm run db:local
npm test
npm run dev
```

Open the address printed by the last command, normally `http://localhost:5173`. No cloud account is needed. `npm run db:local` applies all twelve SQL migrations to a local database and is safe to run again. The catalog and the demo accounts are created on first use.

Demo accounts, all with the password `Campus2026!`:

| Role | Email |
|---|---|
| Administrator | desk@demo.test |
| Desk staff, main campus | operator@demo.test |
| Student | student@demo.test |
| Second student | rival@demo.test |

These accounts are fictional. Do not use them for real data or on a public server.

[Local setup](docs/LOCAL-SETUP.md) covers the production build, rehearsals with fresh records, database upgrades and common problems.

## Demonstrate the application

1. Open the catalog, search for a building by its English/Chinese name, or choose it on the campus map.
2. Select **Sign in → Try student**. Report a lost item with the date shown on the found listing or an earlier date, inspect a match and submit private proof for a found item.
3. Sign out and select **Try desk staff**. Compare claims, request more proof if needed, then decide. Confirm physical arrival under **Physical inventory** with a storage slot.
4. Sign in as the student and view **My claims**. An approved, physically received item has a single-use pickup pass.
5. Sign in as the desk staff and record pickup using the pass code. Under **Collected**, choose **Check code** and enter the same code. It must be rejected.
6. For administrator functions, select **Try administrator**. Review desks, staff assignment and audit history.

Local records stay after a restart. [Local setup](docs/LOCAL-SETUP.md) explains how to begin a rehearsal with fresh records. A staff member cannot see another desk's private queue.

## Architecture

| Layer | Implementation |
|---|---|
| UI | React 19, Vinext, responsive CSS, client-side bilingual text |
| Service | Cloudflare Worker, REST/JSON API, per-request authorization |
| Persistence | D1/SQLite, 17 tables, Drizzle schema & 12 SQL migrations |
| Photos | R2 with validated JPEG uploads and ownership checks |
| Authentication | bcrypt (cost 10), HS256 JWT via jose, eight-hour revocable sessions |
| Tests | Node test runner, SQLite-backed route integration tests, pure-function tests |

Passwords from previous versions are converted to bcrypt after a successful login. Old opaque sessions no longer authenticate; users sign in again. The JWT key is randomly generated on the server and stored only in the private D1 database; no signing material is in the repository or client. The project is a course demonstration, not a university production service.

- [Technical specification and API](docs/TECHNICAL.md)
- [Validation and demo checklist](docs/VALIDATION.md)
- [Modules and responsibilities](docs/MODULES.md)
- [Local setup, builds and database upgrades](docs/LOCAL-SETUP.md)
- [Original roadmap](ROADMAP.md). This is planning history, not proof of implementation.

## Course reports

- [D-1 Software Requirements Specification](docs/reports/D1-SRS.pdf)
- [D-2 System Design](docs/reports/D2-System-Design.pdf)
- [D-3 Test Report](docs/reports/D3-Test-Report.pdf)

Student IDs are left out of these copies. The test report cites log files in `03-Evidence`. They are part of the course submission package and are not in this repository.

## Scope boundary

Implemented: report and inventory management, location directory/maps, matching and notifications, claim comparison and private proof, staff/desk assignments, intake and storage, single-use pickup and pass renewal, audit history, unclaimed inventory and aggregated location hotspots. Recovery analytics beyond the current operational counters, Excel/PDF exports, real university SSO and public deployment are outside the course release.

## Report locations and upgrades

Each report has one primary location and up to two ordered rows in `report_locations`.
The API keeps the same `alternatives` array for the map. See [Relational design](docs/TECHNICAL.md#relational-design).
The reference schema in `database/schema.sql` is for inspection and fresh SQLite databases only.

Stop local writes and back up an existing database before upgrading. Run `npm run db:local` for a Wrangler-managed database. It applies 0010, copies and checks legacy records, then applies 0011. On manually migrated databases, apply only outstanding SQL through 0010, run `scripts/backfill-locations.sql`, then apply 0011. The last step blocks if any nonempty legacy array remains. Never skip the copy for a populated database.

## Course submission notes

Imported source revision 3f7a8aff6639be81d6aabfe9a5ddc528712bddcc. Later changes are in this repository's history. The React frontend is in app/ and the REST backend is in worker/.

### Open-source software

Open-source dependencies and exact versions are declared in package.json and
package-lock.json (React, Vinext, Cloudflare tooling, Drizzle, jose, bcryptjs,
qrcode.react and component libraries). Vendored shadcn Tailwind license:
vendor/shadcn-tailwind-4.13.0.LICENSE.md. Font notice: public/font-license.txt.
NUIST artwork and campus map references: public/nuist/credits.txt.
These assets are used for an unofficial academic demonstration; official
deployment or redistribution requires appropriate permissions.

### AI assistance

AI assistants were used for help. An early development workspace used ChatGPT. Claude Code helped with later fixes, tests and documents, and the commits prepared with it name it as co-author. Codex assisted with the final lint cleanup, regression checks, documentation and submission packaging. The group is responsible for the final work.
