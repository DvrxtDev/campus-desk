import { test } from "node:test";
import assert from "node:assert/strict";
import { placeCounts, recentPlaces } from "../app/spatial.js";
test("inventory counts only open items, grouped at canonical places", () => {
  const places=[{id:1,parent:10022},{id:10022},{id:10023}];
  const items=[{location_id:1,status:"Open"},{location_id:10022,status:"Open"},{location_id:10023,status:"Returned"},{location_id:10022,status:"Archived"}];
  assert.deepEqual([...placeCounts(items,places,"inventory")],[[10022,2]]);
  assert.deepEqual([...placeCounts(items,places,"found")],[[10022,2],[10023,1]]);
});
test("recent places deduplicate and stay bounded", () => {
  assert.deepEqual(recentPlaces([2,3,4,5,6],4),[4,2,3,5,6]);
  assert.deepEqual(recentPlaces([2,3,4,5,6],1),[1,2,3,4,5]);
});
