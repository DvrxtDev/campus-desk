# Validation and final demonstration

## Automated validation

Run `npm test` from the repository root. The test runner uses temporary in-memory SQLite databases with the project's SQL migrations. It does not change the records in `.wrangler/state`.

On 26 December 2026, all 59 tests passed after lint cleanup (39 integration and 20 unit tests). The 25 December runs added three administration tests, bringing the total to 53, then six pickup and inventory tests.

Earlier suite: **50 passed, 0 failed** on 24 December 2026 (30 route-level/integration test groups and 20 unit/pure-function checks). Includes legacy migration, server role boundaries, cross-campus access, audit rollback, matching, duplicates, location aliases, multilingual labels, hotspots, bcrypt migration, token forgery/expiry/revocation, stale or missing claim revisions, open in-person checks, sign-out of one session, photo retention after a matching failure, hotspot dates in China time, returned items on lost reports, transactional timelines and expired pickup pass renewal.

The twelve migrations also apply to a new local database, and a second run changes nothing. A separate v13 database kept both alternative locations, their order and the original pin through the upgrade and a second run.

## Additional checks on the final source

These checks ran on 24 December 2026 on one Windows laptop with Node.js 24.15.0 and Microsoft Edge. The phone screens and the users were simulated by software. No real phone was used.

| Check | How it was done | Result |
|---|---|---|
| Clean installation | New clone in a folder with spaces and Chinese characters, then the README steps | All steps succeeded and the first page listed seven items |
| Type check and build | TypeScript check and production build | No errors |
| Desktop pages | 44 page checks at 1280 px, three roles, English and Chinese | No page errors, missing pictures or sideways scrolling |
| Phone pages (simulated) | 66 page checks with touch emulation at 390 x 844, 360 x 740 and 740 x 360 | No sideways scrolling. A few text links are 19 px high |
| Phone workflow (simulated) | Claim, approval, intake and pickup with simulated touch | The correct code worked once. Wrong and used codes were refused |
| 40 users for 30 seconds (simulated) | 632 requests against one local server | No failed request. The slowest took 0.50 s |
| 100 users at the same instant (simulated) | Four runs with 924 requests each | No failed request. One claim approved and 99 rejected in every run. Each run took 17 to 20 s |
| Saving a lost report that matches 300 items | The same steps before and after the change to one batch | About 0.49 s before and 0.02 s after |

With 100 users at once, registering and opening the first pages took up to 9 seconds because one local server checks all passwords in turn. An earlier run on a previous build, with older test records in the database, returned one HTTP 503 for a new listing. It did not appear again in the four runs above.

## Not tested

- Real phones and tablets
- The classroom computer (no observations were saved)
- A real network, a cloud service or production load
- Screen readers
- Camera scanning. The application has no scanner and staff type the code

## Lint history

On 24 December 2026, ESLint reported 11 errors and 24 warnings. The table below records the original errors, line numbers and proposed fixes. On 26 December, the cleanup passed `npm run lint -- --max-warnings 0` with zero errors and zero warnings. No rules were relaxed.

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
| `app/views/staff.jsx:79` | immutability | The page address is assigned inside the component | None seen | Move the assignment to a helper (tried in a separate copy, error cleared) |

Browser checks covered session restoration, language switching, search, map interaction, image handling and staff navigation. The migration test retained the same 16 excluded columns and all assertions.

## Demo acceptance checklist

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

Use this list to repeat the checks on another computer or a real phone. Record what you see, including any failures. Do not mark unperformed manual tests as passed. Confirm each group member can explain both the student and desk workflows. 
