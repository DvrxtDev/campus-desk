# Campus Lost & Found System

## Product direction

Help a student recover an item even if they know only where they sat. Give staff enough information to check ownership and record a single handover. Keep the NUIST visual identity, the student-project label and the campus data attribution visible.

The following bullets are proposed work and demo checks. They are not claims about completed features.

## Before the course demo

- **Rehearse one return.** Use two student accounts and a staff account. A student marks 临江楼 on the map and adds C201. Another student reports a found headphone case. The owner inspects a suggestion, submits private proof, and collects it after approval. Show the recorded handover.
- **Show one failure.** Try to collect the same item twice in the demo environment. Verify that there is only one pickup record. Keep the exact same test data for each rehearsal.
- **Practice without the map.** Search for Lingjiang or 临江楼 and select the building. If the map is unavailable, make sure the report can still be submitted.
- **Check privacy.** Open the item as a different student and verify that the lost report, claimant evidence and contact details are absent.
- **Freeze the scope.** Fix failures before adding workflows. Keep a short recording and sample photos as a fallback.

## First improvements after the demo

- **Link the lost report to the claim.** When someone claims a suggested item, retain the originating report ID privately. After pickup, ask whether to close that report. Leave all other reports untouched.
- **Request more proof.** Let the reviewer ask one private question. The student can amend the same claim and send it back for review. Do not reveal the answer in the question or the public listing.
- **Show a claim timeline.** Start with existing submission, decision and collection timestamps. Show a next action and the pickup desk when applicable. Never imply that an approval is a completed return.
- **Distinguish reported from received.** Add a desk intake event and a staff-only shelf code. Only show “Ready for pickup” after both receipt and approval.
- **Offer a pickup reference.** Use a short-lived, single-use QR code with a typed alternative. Staff verify the claimant separately. Expired, canceled or reused references must fail.

## Three paths for further development

### A · Campus search and accessibility

- Add a bilingual interface switch throughout the forms, errors, staff views and status labels.
- Let the student select two or three likely buildings, such as the library and a lecture hall. Avoid collecting GPS history.
- Let someone enter a time range between last seeing an item and noticing it missing. Show why a found date falls inside that window.
- On the map, display counts of available found items per building. Never plot private lost reports, claimants or dorm room numbers.
- Add an in-app inbox for newly matching items. Group suggestions per report, suppress repeats and stop after recovery.

### B · Property desk operations

- Compare claims for the same item side by side, with proof visible only to assigned staff. Keep the existing single-approval rule.
- Allow staff to scan an inventory label to open an item, record transfers between desks and log shelf changes.
- Show overdue pickups and uncollected items by age. Define any holding periods with the intended desk before introducing automatic actions.
- Add an audit history for handovers and corrections. Record who acted, when and why.
- Track time from receipt to collection, open cases and pending reviews. Separate demo records from real activity and avoid publishing personal data.

### C · Reusable university software

- Move theme, directory, map assets, desk hours and campus aliases into a campus configuration.
- Try a second fictional campus with isolated test records. Verify that a search, claim or staff account cannot cross campus boundaries.
- Explore institutional login only with university cooperation. Keep demo accounts separate and never ask students for their university passwords.

## What to postpone

- Public direct messaging, rewards and leaderboards add moderation work and can expose claimants.
- Photo similarity can wait for a labeled evaluation set. Compare it with the existing rule-based suggestions before adding it.
- Automatic ownership decisions and continuous tracking conflict with the intended role of staff and the privacy of reporters.

## Suggested division for a four-person review

- **Student experience** — test reporting and claiming on a phone, including unclear locations and missing photos.
- **Campus data** — verify aliases, room details and the map fallback on both campuses.
- **Staff workflow** — rehearse competing claims, approval and collection.
- **Quality and presentation** — record observed test outcomes and prepare the backup demo.

These are suggested responsibilities. Credit only work each person actually completes.
