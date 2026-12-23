# Modules and responsibilities

Assigned on 24 December 2026. This page records who is responsible for each part. It does not say who wrote the existing code. A member's completed work is shown by that member's own commits and test records.

| Member | Module focus |
|---|---|
| Doha Boustial | Pickup & Inventory |
| Ilyas Hamdouni | Lost & Found Reporting |
| Hamza Amri | Claim Verification |
| Aya Dihem | Administration & Analytics |

The four members are equal full-stack developers and share coordination, the final version and the submission. Every member is responsible for the interface, service logic, database interactions, tests, bug fixes, documentation, commits and technical questions of their own module.

API paths below start with `/api`. Test numbers refer to the test report.

## Pickup & Inventory: Doha Boustial

| Part | In the code |
|---|---|
| Pages | `#/pickup`, `#/operations`, pickup pass in `#/activity` |
| Frontend | `app/views/operations.jsx`, pickup mode of `app/views/staff.jsx`, `PickupPass` in `app/verification.jsx` |
| Backend | `worker/operations.js`, `pickup` and `renew-pass` actions in `worker/claims.js` |
| Endpoints | `GET /operations`, `GET /operations/:id`, `PATCH /operations/:id`, `POST /claims/:id/pickup`, `POST /claims/:id/renew-pass` |
| Tables | `pickup_passes`, `pickups`, and the intake, storage and archive columns of `found_items` |
| Tests | FT-06, FT-07, FT-20 |

Staff type the code or enter the QR text in a field. The app does not open a camera.

## Lost & Found Reporting: Ilyas Hamdouni

| Part | In the code |
|---|---|
| Pages | `#/report`, `#/browse`, `#/item/:id`, lost and found tabs of `#/activity` |
| Frontend | `Editor` and the report tabs of `Activity` in `app/desk.jsx`, `app/reporting.jsx`, `app/views/inventory.jsx`, listing part of `app/views/item.jsx` |
| Backend | `worker/items.js`, `worker/reporting.js`, `worker/report-locations.js`, `worker/duplicates.js` |
| Endpoints | `GET` and `POST` on `/lost-reports` and `/found-items`; `GET`, `PATCH` and `DELETE` on `/lost-reports/:id` and `/found-items/:id` |
| Tables | `lost_reports`, `report_locations`, `found_items`, `categories`, `locations` |
| Tests | FT-02, FT-11, FT-12, FT-14, FT-21, FT-22, FT-24, FT-27, FT-29 |

## Claim Verification: Hamza Amri

| Part | In the code |
|---|---|
| Pages | Claim form on `#/item/:id`, `#/staff`, claims tab of `#/activity` |
| Frontend | `ClaimForm` in `app/views/item.jsx`, review mode of `app/views/staff.jsx`, claims tab of `Activity` and `ClaimProgress` in `app/desk.jsx`, `CategoryGuide` and `ClaimTimeline` in `app/verification.jsx` |
| Backend | `worker/claims.js`, except the two pickup actions |
| Endpoints | `GET /claims`, `POST /claims`, `GET`, `PATCH` and `DELETE` on `/claims/:id`, `POST /claims/:id/request`, `POST /claims/:id/decision` |
| Tables | `claims`, `claim_events` |
| Tests | FT-08, FT-09, FT-10, FT-18, FT-19, FT-26, FT-30 |

## Administration & Analytics: Aya Dihem

| Part | In the code |
|---|---|
| Pages | `#/admin`, `#/admin?view=audit`, `#/campus-map` |
| Frontend | `app/views/management.jsx`, `app/views/spatial.jsx`, `app/spatial.js` |
| Backend | `worker/management.js`, `worker/spatial.js` |
| Endpoints | `GET /admin/staff`, `POST /admin/staff`, `PATCH /admin/staff/:id`, `GET /admin/audit`, `GET /spatial-hotspots` |
| Tables | `staff_profiles`, `staff_desk_assignments`, `collection_desks`, `audit_logs` |
| Tests | FT-01, FT-04, FT-05, FT-28, UT-19, UT-20 |

The dashboard is the desk summary on `#/admin`: active staff, pending claims and items ready for pickup. Analytics means these counters and the hotspot layer. Trend charts and exports are not implemented.

## Shared parts

The owners below are suggestions until the team confirms them.

| Shared part | Files | Suggested owner | Tests |
|---|---|---|---|
| Sign-in, sessions, roles and desk scope | `worker/login.js`, `worker/tokens.js`, `worker/passwords.js`, `worker/access.js`, `Account` and `App` in `app/desk.jsx` | Aya | FT-15, FT-16, FT-17, FT-25 |
| Matching and notifications | `app/matches.js`, `worker/match-notifications.js`, `app/views/notifications.jsx`, `app/shortcuts.jsx`, `NotificationLink` in `app/portal.jsx` | Ilyas | FT-13, FT-23, UT-04 to UT-18 |
| Location directory, map picker and photos | `worker/locations.js`, `worker/images.js`, `app/places.jsx`, `app/upload.jsx` | Ilyas | FT-02, FT-12 |
| Translation, dates and time | `app/locale.jsx`, `app/translate.js`, `app/zh.js` | Hamza | UT-01 to UT-03 |
| API routing, input rules and request client | `worker/desk.js`, `worker/rules.js`, `app/client.js` | Hamza | FT-04, FT-12 |
| Page frame, navigation, shared controls, help page and styles | `app/portal.jsx`, `app/ui.jsx`, `Workspace` and `Guide` in `app/desk.jsx`, CSS files | Doha | Manual checks |
| Schema, migrations, seed data, build and release | `db/`, `drizzle/`, `database/`, `worker/seed.js`, `scripts/` | Doha | FT-03 |

`app/desk.jsx`, `app/views/staff.jsx`, `app/verification.jsx` and `worker/claims.js` contain code from more than one module. Agree on the order before two members edit one of them.
