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

## Run locally (macOS / Windows / Linux)

Use Node.js 22.13+ (Node 24 recommended for the SQLite integration tests).

```sh
npm ci
npm run db:local
npm test
npm run dev
```

Open the URL printed by the development server. The local command applies all twelve ordered SQL migrations to the local D1 emulator. Re-running it is safe on databases initialized through that command. For a pre-existing preview whose migrations were applied manually, follow the pending-migration procedure in [Hosting](docs/HOSTING.md) instead; do not replay applied SQL or delete existing data. R2 stores photos separately. The catalog and demo accounts are seeded on first use.

For a production build, use `npm run build`. The published site uses Cloudflare Workers, D1 and R2; it remains private (the course demo login is a second, application-level identity). See [Hosting](docs/HOSTING.md) for the deployment profile and migration commands.

## Demonstrate the application

1. Open the catalog, search for a building by its English/Chinese name, or choose it on the campus map.
2. Select **Sign in → Try student**. Report a lost item with the date shown on the found listing or an earlier date, inspect a match and submit private proof for a found item.
3. Sign out and select **Try desk staff**. Compare claims, request more proof if needed, then decide. Confirm physical arrival under **Physical inventory** with a storage slot.
4. Sign in as the student and view **My claims**. An approved, physically received item has a single-use pickup pass.
5. Sign in as the desk staff and record pickup using the pass code. Under **Collected**, choose **Check code** and enter the same code. It must be rejected.
6. For administrator functions, select **Try administrator**. Review desks, staff assignment and audit history.

Use a fresh local database for repeatable rehearsals. Shared hosted records persist, so use a new fictional item for each run. A staff member cannot see another desk's private queue.

## Architecture

| Layer | Implementation |
|---|---|
| UI | React 19, Vinext, responsive CSS, client-side bilingual text |
| Service | Cloudflare Worker, REST/JSON API, per-request authorization |
| Persistence | D1/SQLite, 17 tables, Drizzle schema & 12 SQL migrations |
| Photos | R2 with validated JPEG uploads and ownership checks |
| Authentication | bcrypt (cost 10), HS256 JWT via jose, eight-hour revocable sessions |
| Tests | Node test runner, SQLite-backed route integration tests, pure-function tests |

Passwords from previous versions are converted to bcrypt after a successful login. Old opaque sessions no longer authenticate; users sign in again. The JWT key is randomly generated on the server and stored only in the private D1 database; no signing material is in the repository or client. The current project is a private demonstration, not a university production service.

- [Technical specification and API](docs/TECHNICAL.md)
- [Validation and demo checklist](docs/VALIDATION.md)
- [Modules and responsibilities](docs/MODULES.md)
- [Original roadmap](ROADMAP.md) — planning history, not proof of implementation.

## Scope boundary

Implemented: report and inventory management, location directory/maps, matching and notifications, claim comparison and private proof, staff/desk assignments, intake and storage, single-use pickup and pass renewal, audit history, unclaimed inventory and aggregated location hotspots. Recovery analytics beyond the current operational counters, Excel/PDF exports, real university SSO and general public deployment are outside the course release.

## Report locations and upgrades

Each report has one primary location and up to two ordered rows in `report_locations`.
The API keeps the same `alternatives` array for the map. See [Relational design](docs/TECHNICAL.md#relational-design).
The reference schema in `database/schema.sql` is for inspection and fresh SQLite databases only.

Stop local writes and back up an existing database before upgrading. Run `npm run db:local` for a Wrangler-managed database. It applies 0010, copies and checks legacy records, then applies 0011. On manually migrated databases, apply only outstanding SQL through 0010, run `scripts/backfill-locations.sql`, then apply 0011. The last step blocks if any nonempty legacy array remains. Never skip the copy for a populated database.

## Course submission notes

Imported source revision 3f7a8aff6639be81d6aabfe9a5ddc528712bddcc. Later changes are in this repository's history. The React frontend is in app/ and the REST backend is in worker/.

Fictional local demo administrator: desk@demo.test / Campus2026!
Demo student: student@demo.test / Campus2026!
Main-campus operator: operator@demo.test / Campus2026!
Do not use these accounts for real data or public deployment.

Open-source dependencies and exact versions are declared in package.json and
package-lock.json (React, Vinext, Cloudflare tooling, Drizzle, jose, bcryptjs,
qrcode.react and component libraries). Vendored shadcn Tailwind license:
vendor/shadcn-tailwind-4.13.0.LICENSE.md. Font notice: public/font-license.txt.
NUIST artwork and campus map references: public/nuist/credits.txt.
These assets are used for an unofficial academic demonstration; official
deployment or redistribution requires appropriate permissions.
