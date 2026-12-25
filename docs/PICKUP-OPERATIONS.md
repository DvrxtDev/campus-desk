# Collection desk and pickup operations

This guide is for desk staff who receive, store and hand over found items. It describes what the application does now. The collection desks are demonstration locations. The course project sets no official opening hours or retention period.

Use the demo accounts and fictional records only. See [Local setup](LOCAL-SETUP.md) to start the application.

## Item states

| State | Meaning | What staff can do |
|---|---|---|
| Awaiting intake | Listed, but not confirmed at the desk | Confirm intake |
| In storage | At the desk with a storage slot and no approved claim | Change the slot or assigned staff. Archive if no claim is pending |
| Ready for pickup | At the desk with an approved claim | Change the slot or assigned staff. Record pickup |
| Returned | Handed over, with a receipt | Read only |
| Archived | Hidden from public search, history kept | Restore |

Approval and intake can happen in either order. An item is ready for pickup only after both.

## 1. Receive an item

1. Open **Physical inventory** and select the item.
2. Compare the object with the listing. Continue only if the object is in front of you.
3. Enter a **Storage slot** (1 to 60 characters, for example `A-03`). Choose **Assigned staff** if one person is responsible.
4. Select **Confirm intake**. The history shows **Item received** with your name and the time.

If a claim was already approved, a new pickup code valid for seven days is issued at this point. Before intake the student sees that the desk has not received the item, and no code is shown.

Check that the slot is free on the shelf. The application accepts the same slot for more than one item.

## 2. Hand over an item

1. Open **Pickup desk**. The item must be under **Awaiting collection**.
2. Ask for the student ID and compare it with the claimant name shown. The application does not check the ID, so this step depends on you. Do not write the ID number in any field.
3. Compare the object with the **Verified evidence**.
4. Select **Record pickup** and check the item and claimant in the dialog.
5. Type the 12-character code, or enter the QR text. Upper or lower case, spaces and hyphens do not matter. The application does not open a camera.
6. Select **Record pickup**. Give the object to the student only after **Pickup recorded.** appears.

The code is then used, the receipt shows who handed the item over, and the item is locked.

## 3. Messages and what to do

| Message or situation | Cause | Action |
|---|---|---|
| Pickup pass is invalid, expired or already used. | Wrong code, a code for another claim, an expired code, or an item already handed over | Keep the object. Select **Refresh**, check that you opened the correct claim, then ask the student to open **My activity** again and read the current code |
| **Renew pickup pass** is shown instead of **Record pickup** | The pass has expired | Check the student ID, select **Renew pickup pass**, then use the new code from the student's page. Staff cannot see the code |
| **Confirm physical intake** is shown on the pickup page | The claim is approved but the item was not received | Find the object and confirm intake first |
| This record changed. Refresh and try again. | Another person changed the item after you opened it | Refresh, read the new state, then repeat only if it is still needed |
| Choose active staff assigned to this desk. | The assigned person was deactivated or moved to another desk | See the first known limitation below |
| Could not complete the request. Please retry. | The save failed. A failed pickup leaves the code unused and creates no receipt | Refresh and check the state before you try again |
| Item missing from the list | It belongs to a desk you are not assigned to | Contact the administrator or the other desk |
| Student has no code or cannot show ID | Identity or entitlement is not confirmed | Do not hand over the object |

**Check code**, under **Collected**, demonstrates that a used code is refused. A wrong code gives the same message, so it does not prove that a code belonged to that receipt.

## 4. Move, archive or restore

- **Move:** open the item, change the slot and select **Save storage** when you move the object. Each change is recorded.
- **Archive:** available for an item in storage with no pending or approved claim. Enter a reason of 3 to 280 characters. Archiving hides the listing. It does not record disposal.
- **Restore:** open an archived item and select **Restore listing**. It returns to storage with its history.

## Known limitations

These were reproduced on 25 December 2026. The application was not changed.

1. **Deactivated assignee.** The storage form shows **Unassigned**, but it still sends the old assignee and the save is refused. Workaround: select an active person, then select **Unassigned** again if needed, and save.
2. **Approved but never collected.** Staff cannot reverse an approval or archive the item, and the student cannot withdraw the claim. The item stays **Ready for pickup**. Keep it in its slot and tell the team.
3. **Shared slots.** Nothing warns staff when a slot is already in use.
4. **QR claim number.** Only the code part of the QR text is checked. The code must still match the opened claim, so it cannot release another item.
5. **Refused attempts** are not written to the audit history and there is no limit on attempts.
