# Validation and final demonstration

## Automated validation

Run `npm test` from the repository root. The test runner uses temporary in-memory SQLite databases with the project's SQL migrations. It does not mutate hosted records.

Last verified suite: **50 passed, 0 failed** on 24 December 2026 (30 route-level/integration test groups and 20 unit/pure-function checks). Includes legacy migration, server role boundaries, cross-campus access, audit rollback, matching, duplicates, location aliases, multilingual labels, hotspots, bcrypt migration, token forgery/expiry/revocation, stale or missing claim revisions, open in-person checks, sign-out of one session, photo retention after a matching failure, hotspot dates in China time, returned items on lost reports, transactional timelines and expired pickup pass renewal.

Fresh D1 setup: all twelve SQL migrations applied successfully in a disposable local emulator. A separate v13 fixture retained both alternative locations, slot order and the original pin through upgrade and a second run. The four additional tests cover the upgrade guard, relational constraints, matching and duplicate detection, and audit rollback. Prior browser smoke checks: catalog displayed seven seeded listings; student sign-in and sign-out succeeded; desk staff sign-in, claim queue and pickup queue loaded.

## Known lint findings

`npm run lint` reports 11 errors and 24 warnings, checked on 24 December 2026. The errors were already in the imported source and are not fixed. They come from React rules in the lint setup. They do not stop the tests, type check or build, and no visible fault was seen in the local checks.

| File and line | Rule | Cause | Possible effect | Suggested fix |
|---|---|---|---|---|
| `app/client.js:36` | set-state-in-effect | Loading is set after the path changes | One render can still hold the previous page's records | Store the path with the result and derive loading from it |
| `app/desk.jsx:425` | set-state-in-effect | The open edit form is cleared after a tab change | One extra render | Clear it when the tab is selected |
| `app/desk.jsx:1022` | set-state-in-effect | The saved session is read after the first render | The signed-out page can show briefly on reload | Read it with `useSyncExternalStore` |
| `app/locale.jsx:12` | set-state-in-effect | The saved language is read after the first render | English can show briefly before Chinese | Read it with `useSyncExternalStore` |
| `app/places.jsx:588` | refs | The zoom function is stored in a ref while rendering | Could be out of date in concurrent rendering | Store it in an effect (tried in a separate copy, error cleared) |
| `app/portal.jsx:59` | set-state-in-effect | Menus close after the address changes | One extra render | Close them in the navigation handler |
| `app/shortcuts.jsx:77` | set-state-in-effect | The dialog closes after the address or session changes | One extra render | Reset it with a `key` |
| `app/ui.jsx:114` | set-state-in-effect | The failed photo state is cleared after the image changes | One extra render | Give the photo a `key` with its image key |
| `app/views/inventory.jsx:51` | set-state-in-effect | The search field copies the address after it changes | One extra render | Give the search field a `key` with the query |
| `app/views/spatial.jsx:47` | set-state-in-effect | Recent places are read after the first render | One extra render | Read them in the initial state and reset with a `key` |
| `app/views/staff.jsx:78` | immutability | The page address is assigned inside the component | None seen | Move the assignment to a helper (tried in a separate copy, error cleared) |

Fix these in a separate change. `client.js`, `locale.jsx` and `desk.jsx:1022` affect every page, so change them one at a time and check both languages.

## Demo acceptance checklist (to execute before defense)

| Step | Expected result |
|---|---|
| Search English or Chinese building alias | Same relevant location/results |
| Select a building on campus map | Location chosen without knowing the name |
| Report a lost item with valid time/location | Own private report appears |
| View matches and notification | Related found items suggested |
| Submit a private claim | Pending; other students cannot see evidence |
| Staff asks for more proof | Claimant can answer privately |
| Staff opens an in-person check, then approves | Approval needs confirmation of the check |
| Staff compares competing claims | Only one can be approved |
| Approve before physical intake | Awaiting intake; no usable pass |
| Confirm intake and storage slot | Ready for pickup |
| View pass as owner | Unique code and QR |
| Record handover with wrong code | Rejected |
| Record handover with valid code | Single pickup receipt |
| Replay the valid code with Check code under Collected | Conflict; no duplicate receipt |
| Sign out or suspend staff | Session cannot access protected endpoints |
| Switch language | Controls/status labels change |
| Change viewport to classroom and phone widths | Content remains usable |

Record observations from the actual demo, including any failures. Do not mark unperformed manual tests as passed. Confirm each group member can explain both the student and desk workflows. 
