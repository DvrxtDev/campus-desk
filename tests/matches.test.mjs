import { test } from "node:test";
import assert from "node:assert/strict";
import { findMatches } from "../app/matches.js";
const places = [
  { id: 10022, campus: 0 },
  { id: 2, campus: 0 },
  { id: 3, campus: 1 },
  { id: 8, parent: 10022 },
];
const report = {
  id: 1,
  title: "Black headphones",
  location_id: 10022,
  building: "临江楼",
  category_id: 1,
  status: "Missing",
  date: "2026-12-07",
};
const found = {
  ...report,
  id: 2,
  title: "Black headphone case",
  status: "Open",
  mine: false,
};
const matches = (patch = {}, lost = {}) =>
  findMatches({ ...report, ...lost }, [{ ...found, ...patch }], places);
test("English plural", () =>
  assert.ok(
    matches({ location_id: 2, building: "Library" })[0].reasons.includes(
      "Similar name",
    ),
  ));
test("Chinese item names", () =>
  assert.equal(
    matches(
      { location_id: 2, building: "Library", title: "无线耳机盒" },
      { title: "黑色耳机" },
    ).length,
    1,
  ));
test("Same day and location", () =>
  assert.equal(matches({ title: "Earbuds" }).length, 1));
test("Legacy classroom", () =>
  assert.equal(
    matches({
      location_id: 8,
      building: "Lingjiang",
      title: "Earbuds",
    })[0].reasons.includes("Same building"),
    true,
  ));
test("Skip recovered reports", () =>
  assert.deepEqual(matches({}, { status: "Recovered" }), []));
for (const [name, patch] of Object.entries({
  "older item": { date: "2026-12-06" },
  "collected item": { status: "Collected" },
  own: { mine: true },
  "other campus": { location_id: 3 },
  "different category": { category_id: 4 },
  "color alone": { title: "Black tablet", location_id: 2, building: "Library" },
}))
  test("Skip " + name, () => assert.deepEqual(matches(patch), []));
test("Resolve campus via parent", () =>
  assert.deepEqual(matches({ location_id: 3 }, { location_id: 8 }), []));
test("Skip a reserved item", () =>
  assert.deepEqual(matches({ status: "Ready for pickup" }), []));
test("alternate locations match once, including a second campus", () => {
  const rows = matches(
    { title: "Case", location_id: 3 },
    { alternatives: [{ location_id: 2 }, { location_id: 3 }] },
  );
  assert.equal(rows.length, 1);
  assert.ok(rows[0].reasons.includes("Same location"));
});
test("known times exclude earlier finds, boost the window and permit later recovery", () => {
  const lost = { event_time: "23:00", noticed_at: "2026-12-08T00:10" };
  assert.equal(matches({ event_time: "22:59" }, lost).length, 0);
  const during = matches({ date: "2026-12-08", event_time: "00:10" }, lost)[0];
  assert.ok(during.reasons.includes("Within reported time range"));
  assert.ok(
    during.score >
      matches({ date: "2026-12-08", event_time: "10:00" }, lost)[0].score,
  );
  assert.ok(during.score > matches({}, lost)[0].score);
});
