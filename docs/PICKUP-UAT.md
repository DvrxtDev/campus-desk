# Pickup and inventory acceptance tests

Manual checks of the workflow in [Collection desk and pickup operations](PICKUP-OPERATIONS.md). The tester used the application in a browser and kept screenshots outside this repository. All accounts and items are fictional demo records.

| | |
|---|---|
| Tester | Doha Boustial |
| Date | 25 December 2026, 16:20 to 17:19 China time |
| Environment | Windows, Chrome, Node.js 24.24.0, `npm run dev` with a new local database |
| Commit tested | `4cde6d2` |

## Preparation to repeat the checks

Stop the server, rename the `.wrangler` folder if it exists, then run `npm run db:local` and `npm run dev`. Use one normal window for the students and one private window for **Try desk staff**. Leo Xu already has a claim on the headphone case in a new database.

## Manual checks

| ID | Steps | Expected | Observed | Result |
|---|---|---|---|---|
| P-01 | Mina claims Keys with red strap (F-022) | Claim is pending | Pending, "Desk staff are reviewing your ownership evidence." | Pass |
| P-02 | Leo also claims F-022. Staff approve Mina's claim | Leo's claim is rejected | Mina Approved, Leo Rejected with "Competing approved claim #3" | Pass |
| P-03 | Mina claims Green umbrella (F-021). Staff approve it without intake. Mina opens the claim | Awaiting intake, no code | Awaiting intake, "The desk has not received this item yet.", no code | Pass |
| P-04 | Staff approve Leo's claim on Black headphone case (F-024) and open Pickup desk | Confirm physical intake is offered, not Record pickup | Awaiting intake with Confirm physical intake | Pass |
| P-05 | Staff confirm intake of F-024 with slot A-03 | Ready for pickup, Item received in the history | Ready for pickup, slot A-03, Item received at 16:33 | Pass |
| P-06 | Leo opens the claim | Code, QR code and expiry date | 12-character code, QR code, valid until 1 January 16:33 | Pass |
| P-07 | Staff record pickup with `WRONG-CODE-1` | Refused, nothing collected | "Pickup pass is invalid, expired or already used." Collected stayed at 0 | Pass |
| P-08 | Staff record pickup with Leo's code | One receipt with the staff name | "Pickup recorded." Collected 1, "Handed over by Wei Zhang", 17:03 | Pass |
| P-09 | Staff use Check code with the same code | Refused, no second receipt | Same refusal message. Collected stayed at 1 and the receipt still shows 17:03 | Pass |
| P-10 | Staff open F-024 in Physical inventory | Returned, no controls to change it | Returned, no storage, archive or restore controls, Item returned in the history | Pass |
| P-11 | Staff confirm intake of Blue water bottle (F-023) in slot B-01, then archive it | Archived and missing from Found items | Archived with the reason shown, not in Found items | Pass |
| P-12 | Staff restore F-023 | In storage, history kept | In storage, slot B-01. The received, archived and restored events are listed | Pass |
| P-13 | Staff open F-023 in two tabs, save B-03 in the first, then B-09 in the second without refreshing | The second save is refused | "This record changed. Refresh and try again." The last saved slot is B-03 | Pass on the second attempt |

## Notes from the session

- **P-01 to P-03 used other items than planned.** Leo's existing claim on the headphone case was approved before Mina submitted one, so there was no competing claim to reject. The checks were repeated with the keys and the umbrella.
- **P-03 was repeated.** The keys had already been received when the claim was opened, so a code was correctly shown.
- **P-13 was repeated.** In the first attempt, at 17:10, B-09 was saved and appears in the history. The order in which the second tab was loaded was not recorded, so that attempt does not show whether an outdated page was used. The second attempt was refused as expected.
- **Finding: storage slots are free text.** The keys were stored in `A03` while the headphone case was in `A-03`. Both were accepted without a warning, so one shelf can be recorded in two ways. Staff should agree on one format. The application was not changed.

## Scripted browser run

This is separate from the manual checks. On 25 December 2026 Claude Code ran the same workflow with a script in Chrome on Linux, using a new local database and the demo accounts. The results that the script checked were as expected. It also reproduced the deactivated assignee limitation described in the operations guide, and it renewed a pass after its expiry date was changed directly in the test database.

## Limitations

- Waiting seven days for a real expiry was not tested. Automated tests change the stored date.
- The student ID check is done by a person and cannot be tested in the application.
- Phones, real QR scanning, a real network and several physical desks were not tested.
- The automated tests use in-memory SQLite. They send overlapping requests but do not reproduce load on a deployed database.
