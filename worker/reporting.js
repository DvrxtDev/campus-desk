import { check, date, id } from "./rules.js";
import { pin } from "./locations.js";

function clock(value) {
  check(
    typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value),
    400,
    "Choose a valid time.",
  );
  return value;
}

// Campus wall time, in minutes. A missing time is never treated as midnight.
export async function reporting(db, lost, body, old = {}) {
  const record = { ...old, ...body };
  const start = record.event_time ?? null;
  const end = record.noticed_at ?? null;
  const now = new Date(Date.now() + 28800000).toISOString().slice(0, 16);
  if (start !== null)
    check(
      date(record.date) + "T" + clock(start) <= now,
      400,
      "Times cannot be in the future.",
    );
  if (!lost) return { timing: [start], alternatives: [] };
  check(
    (start === null) === (end === null),
    400,
    "Enter both ends of the time range.",
  );
  if (end !== null) {
    check(
      typeof end === "string" && end.length === 16 && end[10] === "T",
      400,
      "Choose a valid time.",
    );
    date(end.slice(0, 10));
    clock(end.slice(11));
    check(end <= now, 400, "Times cannot be in the future.");
    check(
      end >= record.date + "T" + start,
      400,
      "The end cannot be before the start.",
    );
  }
  const extra =
    "alternatives" in body
      ? body.alternatives
      : JSON.parse(old.alternatives ?? "[]");
  check(
    Array.isArray(extra) && extra.length <= 2,
    400,
    "Choose up to three locations.",
  );
  const used = new Set([id(record.location_id)]);
  const places = extra.map((p) => {
    const location_id = id(p?.location_id);
    check(!used.has(location_id), 400, "Choose each location only once.");
    used.add(location_id);
    const [, pin_x, pin_y] = pin(p, location_id);
    return { location_id, pin_x, pin_y };
  });
  if (places.length) {
    const row = await db
      .prepare(
        "SELECT count(*) AS n FROM locations WHERE id IN (SELECT value FROM json_each(?))",
      )
      .bind(JSON.stringify([...used]))
      .first();
    check(row.n === used.size, 400, "Choose a listed category and location.");
  }
  return { timing: [start, end], alternatives: places };
}
