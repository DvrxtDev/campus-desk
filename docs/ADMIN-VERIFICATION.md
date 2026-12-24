# Administration and analytics verification

Use a disposable local demonstration database. Follow [local setup](LOCAL-SETUP.md); use fictional accounts and records only. Do not perform these steps on live data. The existing [validation guide](VALIDATION.md) covers the wider system.

## Roles and expected access

| Account | Staff & desks / audit history | Lost report hotspots |
|---|---|---|
| Administrator | Both pages; may create, assign, suspend and reactivate staff | Both campuses |
| Desk staff | Denied, including direct administrative API requests | Only assigned desks' campus locations |
| Student | Denied | Denied |
| Signed out | Sign-in required; protected requests return 401 | Sign-in required |

The server reads the current role and active account from the session. Hiding a page is not the security boundary: a signed-in non-administrator receives 403 for administrative API routes.

## Repeatable manual checks

These are expected results from source inspection, not a record of completed browser tests. Record the observed result and any discrepancy when repeating them.

| Workflow | Steps | Expected behavior |
|---|---|---|
| Dashboard | Sign in as administrator; open `#/admin` | One summary per desk, with active staff, pending claims and ready for pickup. A staff member assigned to both desks contributes to both active-staff counts. |
| Filter staff | Search by partial name or email (try different capitalization and surrounding spaces); choose a desk; combine both; clear both | Roster uses case-insensitive substring matching and desk membership together. Empty results show a message. Summary counters remain totals for each desk, not the filtered roster. |
| Create staff | Add a fictional staff account with a valid project email, password and one or more desks; then sign in as that account | Staff appears in the roster and can work only at assigned desks. At least one valid desk is required. The account cannot administer staff. |
| Edit access | Assign a different desk, or deactivate the account; try a previously opened staff session; reactivate and sign in again | Saving access changes invalidates sessions; deactivated accounts cannot sign in. Reactivation retains the account and its audit history. An outdated edit is rejected and must be refreshed. |
| Review audit | Open `#/admin?view=audit` after staff changes; use Older, Newer and Refresh | Rows include action, record ID, actor and China-time timestamp. Older pages advance by record ID; Refresh returns to the newest page. Audit history has no search/filter or export control. |
| Hotspot layer | Open `#/campus-map` as administrator or staff; choose Lost report hotspots; switch campuses | Only eligible aggregate bands appear. Staff can view bands only for assigned desks; a student does not have this layer. Buildings without a publishable result have no lost-report count. |

## Interpreting the analytics

- **Active staff:** calculated in the browser from the roster's active flag and assigned desks. The administrator is not listed as desk staff.
- **Pending claims:** number of claims with decision Pending, not the number of distinct found items. An explicitly assigned collection desk takes precedence over the legacy finding-location mapping.
- **Ready for pickup:** approved claims whose item has been physically received, is not archived, and has no pickup receipt. Approval before intake is not ready; collection removes the claim from the count.
- **Lost report hotspots:** date range from the China-calendar day 90 days ago through today (inclusive); primary locations only. Legacy building aliases are combined. At least three distinct reporting accounts are required per location, and the response includes bands (3–5, 6–10, 11+) rather than exact counts or report details. Multiple reports by one account do not increase the distinct-account count.
- These counters and the map are project-data summaries, not official university statistics. Trend charts, custom date ranges and analytics exports are not implemented.

## Automated regression checks

Run `npm test` for the full suite. It uses temporary in-memory SQLite with the project's migrations, not the local demonstration database. To repeat the added administrative checks:

```sh
node --test --test-name-pattern='admin desk totals|unauthorized staff edits|admin audit pages' tests/access.test.mjs
```

The added checks assert exact desk totals (including legacy/explicit desk assignment, multiple pending claims, intake and collection), the roster response's fields and active state, rejection of unauthorized edits and audit cursor requests without changes, and audit page ordering, boundaries and stability after a newer event appears. Existing tests continue to cover staff creation, invalid desks, stale edits, session revocation, reactivation, audit rollback and hotspot privacy.

The route-level checks do not exercise browser rendering, filter interaction or real deployment. Use the manual table to verify those separately. Keep test evidence limited to fictional records; do not include passwords, student IDs or private claim evidence in screenshots or audit notes.
