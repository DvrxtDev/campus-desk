import { alternativeProjection } from "./report-locations.js";
import places from "./places.json" with { type: "json" };
import { findMatches } from "../app/matches.js";
import { canonical } from "./locations.js";
import { check, id } from "./rules.js";

const placeById = new Map(places.map((place) => [place.id, place]));

function report(row) {
  return {
    ...row,
    alternatives: JSON.parse(row.alternatives ?? "[]"),
    status: row.recovered_at ? "Recovered" : "Missing",
  };
}

async function directory(db) {
  const { results } = await db
    .prepare("SELECT id,building,room FROM locations WHERE id<10000")
    .all();
  return [
    ...places,
    ...results.map((place) => {
      const parent = canonical(place.id);
      return {
        ...place,
        ...(parent !== place.id ? { parent } : {}),
        campus: placeById.get(parent)?.campus,
      };
    }),
  ];
}

const itemFields = `i.id,i.title,i.date,i.event_time,i.category_id,i.location_id,i.reporter_id,
  approved.claimant_id AS approved_for,
  CASE WHEN i.archived_at IS NOT NULL THEN 'Archived' WHEN approved.id IS NULL THEN 'Open' ELSE 'Ready for pickup' END AS status
  FROM found_items i LEFT JOIN claims approved ON approved.item_id=i.id AND approved.decision='Approved'`;
const itemQuery = `SELECT ${itemFields} WHERE i.id=?`;
const reportQuery = `SELECT id,title,date,event_time,noticed_at,category_id,location_id,${alternativeProjection},recovered_at,owner_id
  FROM lost_reports i WHERE id=?`;

export async function syncMatches(db, { itemId, reportId }) {
  const map = await directory(db);
  const pairs = [];
  if (itemId) {
    const item = await db.prepare(itemQuery).bind(itemId).first();
    if (!item) return;
    const { results } = await db
      .prepare(
        `SELECT id,title,date,event_time,noticed_at,category_id,location_id,${alternativeProjection},recovered_at,owner_id
         FROM lost_reports i WHERE (category_id=? AND date<=?)
           OR id IN (SELECT report_id FROM match_notifications WHERE item_id=?)`,
      )
      .bind(item.category_id, item.date, item.id)
      .all();
    for (const row of results) pairs.push([report(row), item]);
  } else {
    const row = await db.prepare(reportQuery).bind(reportId).first();
    if (!row) return;
    const lost = report(row);
    const { results } = await db
      .prepare(
        `SELECT ${itemFields}
         WHERE (i.category_id=? AND i.date>=?)
           OR i.id IN (SELECT item_id FROM match_notifications WHERE report_id=?)`,
      )
      .bind(lost.category_id, lost.date, lost.id)
      .all();
    for (const item of results) pairs.push([lost, item]);
  }
  const matched = [];
  const stale = [];
  for (const [lost, item] of pairs) {
    const candidate = {
      ...item,
      mine: item.reporter_id === lost.owner_id,
      status: item.approved_for === lost.owner_id ? "Open" : item.status,
    };
    const list = findMatches(lost, [candidate], map).length ? matched : stale;
    list.push([lost.id, item.id]);
  }
  await db.batch([
    db
      .prepare(
        `INSERT INTO match_notifications(user_id,report_id,item_id)
         SELECT r.owner_id,r.id,i.id FROM json_each(?) p
         JOIN lost_reports r ON r.id=p.value->>0
         JOIN found_items i ON i.id=p.value->>1
         WHERE true ON CONFLICT(report_id,item_id) DO NOTHING`,
      )
      .bind(JSON.stringify(matched)),
    db
      .prepare(
        `DELETE FROM match_notifications WHERE (report_id,item_id) IN
         (SELECT value->>0,value->>1 FROM json_each(?))`,
      )
      .bind(JSON.stringify(stale)),
  ]);
}

export async function notifications(db, user, method, key) {
  check(user.role === "student", 403, "Student access only.");
  if (method === "GET" && !key) {
    const { results } = await db
      .prepare(
        `SELECT n.id,n.read_at,n.created_at,n.report_id,n.item_id,
          r.title AS report_title,i.title AS item_title,i.date,i.event_time,
          l.building,l.room,c.name AS category
         FROM match_notifications n
         JOIN lost_reports r ON r.id=n.report_id
         JOIN found_items i ON i.id=n.item_id
         JOIN locations l ON l.id=i.location_id
         JOIN categories c ON c.id=i.category_id
         WHERE n.user_id=? AND r.recovered_at IS NULL AND i.archived_at IS NULL
           AND NOT EXISTS(SELECT 1 FROM claims a WHERE a.item_id=i.id AND a.decision='Approved')
         ORDER BY n.read_at IS NULL DESC,n.created_at DESC,n.id DESC`,
      )
      .bind(user.id)
      .all();
    return {
      items: results,
      unread: results.filter((entry) => !entry.read_at).length,
    };
  }
  check(method === "PATCH", 404, "Route not found.");
  const statement = key
    ? db
        .prepare(
          "UPDATE match_notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND user_id=?",
        )
        .bind(new Date().toISOString(), id(key), user.id)
    : db
        .prepare(
          "UPDATE match_notifications SET read_at=COALESCE(read_at,?) WHERE user_id=?",
        )
        .bind(new Date().toISOString(), user.id);
  await statement.run();
  return { ok: true };
}
