import places from "./places.json" with { type: "json" };
import { check, clean } from "./rules.js";

const byId = new Map(places.map((p) => [p.id, p]));
// The original demo used separate location IDs for individual rooms.
const legacy = new Map([
  [1, 10022],
  [2, 10022],
  [3, 10023],
]);
export const canonical = (id) => legacy.get(id) ?? id;
const addedAliases = {
  10022: "Linjiang Building Lingjiang Building 临江",
  10023: "Campus Library 图书馆",
  10026: "Shangxian Building Shangxian Hall 尚贤",
  10029: "Mingde Hall 明德",
  10241: "Binjiang Building Binjiang Hall 滨江",
};
const fold = (s) => s.toLowerCase().normalize("NFKC").replace(/[\s·\-–_]/g, "");
const aliases = (p) => [p.alias, addedAliases[p.id]].filter(Boolean).join(" ");
export function locationGroup(id) {
  const parent = canonical(id);
  return [
    parent,
    ...Array.from(legacy)
      .filter(([, v]) => v === parent)
      .map(([k]) => k),
  ];
}
export async function campusDirectory(db) {
  const missing = await db
    .prepare("SELECT count(*) AS n FROM locations WHERE id>=10000")
    .first();
  if (missing.n < places.length) {
    const inserts = [];
    for (let i = 0; i < places.length; i += 60) {
      const chunk = places
        .slice(i, i + 60)
        .map((p) => [p.id, p.building, p.room]);
      inserts.push(
        db
          .prepare(
            "INSERT OR IGNORE INTO locations(id,building,room) SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]') FROM json_each(?)",
          )
          .bind(JSON.stringify(chunk)),
      );
    }
    await db.batch(inserts);
  }
  const { results } = await db
    .prepare(
      "SELECT id,building,room FROM locations WHERE id<10000 ORDER BY id",
    )
    .all();
  return [
    ...places.map((p) => ({ ...p, alias: aliases(p) })),
    ...results.map((p) => ({
      ...p,
      parent: legacy.get(p.id),
      group: "Original demo",
    })),
  ];
}
export function matches(query) {
  const q = fold(query);
  return places
    .filter((p) =>
      fold(
        p.building +
        aliases(p) +
        p.group +
        p.source +
        (p.campus ? "金牛湖" : "校本部")
      )
        .includes(q),
    )
    .flatMap((p) => locationGroup(p.id));
}
export function pin(record, location) {
  const p = byId.get(canonical(location));
  const x = record.pin_x ?? null,
    y = record.pin_y ?? null;
  if (x !== null || y !== null) {
    check(
      p &&
        Number.isInteger(x) &&
        Number.isInteger(y) &&
        Math.hypot(p.x - x, p.y - y) <= 1100,
      400,
      "Choose a pin near the selected location.",
    );
  }
  const note =
    record.location_note == null
      ? ""
      : clean(record.location_note, "Location detail", 0, 90);
  return [note || null, x, y];
}
