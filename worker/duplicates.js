import { alternativeProjection } from "./report-locations.js";
function normalized(title) {
  return title
    .toLowerCase()
    .replace(/\b(headphones|earphones|keys|glasses)\b/g, (word) =>
      word.slice(0, -1),
    )
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .trim();
}

const locations = (primary, alternatives) =>
  new Set([
    primary,
    ...JSON.parse(alternatives ?? "[]").map((place) => place.location_id),
  ]);

export async function possibleDuplicate(
  db,
  user,
  lost,
  record,
  alternatives,
  exclude = 0,
) {
  const table = lost ? "lost_reports" : "found_items";
  const owner = lost ? "owner_id" : "reporter_id";
  const { results } = await db
    .prepare(
      `SELECT id,title,date,location_id${lost ? "," + alternativeProjection : ""}
       FROM ${table} i WHERE ${owner}=? AND category_id=? AND id<>?
       AND abs(julianday(date)-julianday(?))<=1 ORDER BY id DESC`,
    )
    .bind(user.id, record.category, exclude, record.date)
    .all();
  const current = new Set([
    record.location,
    ...alternatives.map((place) => place.location_id),
  ]);
  return results.find((candidate) => {
    if (normalized(candidate.title) !== normalized(record.title)) return false;
    const prior = locations(candidate.location_id, candidate.alternatives);
    return [...current].some((location) => prior.has(location));
  });
}
