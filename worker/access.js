import places from "./places.json" with { type: "json" };
import { check } from "./rules.js";

// Legacy items retain their IDs. Use their mapped campus until a desk is recorded.
const satellite = new Set(
  places.filter((p) => p.campus === 1).map((p) => p.id),
);
export const defaultDesk = (location) => (satellite.has(location) ? 2 : 1);
export const deskOf = (alias = "i") =>
  `COALESCE(${alias}.desk_id,CASE WHEN ${alias}.location_id IN (${[...satellite].join(",")}) THEN 2 ELSE 1 END)`;
export const employee = (user) =>
  user.role === "admin" || user.role === "staff";
export const manages = (user, desk) =>
  user.role === "admin" || (user.role === "staff" && user.desks.includes(desk));
export const requireAdmin = (user) =>
  check(user.role === "admin", 403, "Administrator access required.");

// Validate the current assignment at the time of a protected write as well as
// when loading the session. The only interpolated ID is the database user ID.
export function scope(user, deskExpression) {
  if (!employee(user)) return "0";
  return `EXISTS (SELECT 1 FROM staff_profiles sp WHERE sp.user_id=${Number(user.id)} AND sp.active=1 AND
 (sp.permission='admin' OR EXISTS (SELECT 1 FROM staff_desk_assignments a WHERE a.user_id=sp.user_id AND a.desk_id=${deskExpression})))`;
}
export const claimScope = (user) =>
  `item_id IN (SELECT i.id FROM found_items i WHERE ${scope(user, deskOf())})`;

// Identity comes from the server-side session. Never log evidence, photos or account secrets.
export function audit(db, user, event, entity, target, detail = "") {
  return db
    .prepare(
      `INSERT INTO audit_logs(actor_id,event,entity,target_id,detail)
 SELECT ?,?,?,COALESCE(?,last_insert_rowid()),? WHERE changes()>0`,
    )
    .bind(user.id, event, entity, target, detail);
}
export async function recorded(db, statement, ...steps) {
  const [change] = await db.batch([statement, ...steps]);
  return change.results[0];
}
