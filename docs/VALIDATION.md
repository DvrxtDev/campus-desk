# Validation and final demonstration

## Automated validation

Run `npm test` from the repository root. The test runner uses temporary in-memory SQLite databases with the project's SQL migrations. It does not mutate hosted records.

Last verified suite: **50 passed, 0 failed** on 24 December 2026 (30 route-level/integration test groups and 20 unit/pure-function checks). Includes legacy migration, server role boundaries, cross-campus access, audit rollback, matching, duplicates, location aliases, multilingual labels, hotspots, bcrypt migration, token forgery/expiry/revocation, stale or missing claim revisions, open in-person checks, sign-out of one session, photo retention after a matching failure, hotspot dates in China time, returned items on lost reports, transactional timelines and expired pickup pass renewal.

Fresh D1 setup: all twelve SQL migrations applied successfully in a disposable local emulator. A separate v13 fixture retained both alternative locations, slot order and the original pin through upgrade and a second run. The four additional tests cover the upgrade guard, relational constraints, matching and duplicate detection, and audit rollback. Prior browser smoke checks: catalog displayed seven seeded listings; student sign-in and sign-out succeeded; desk staff sign-in, claim queue and pickup queue loaded.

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
