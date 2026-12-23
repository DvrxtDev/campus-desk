import { employee, manages, defaultDesk } from "./access.js";
import { check } from "./rules.js";

// No individual report, coordinates, details, category or exact count leaves
// this endpoint. Use primary buildings only and distinct reporting accounts.
export async function hotspots(db, user) {
  check(employee(user), 403, "Desk staff only.");
  const campusDay = (offset) =>
    new Date(Date.now() + 28800000 - offset * 86400000).toISOString().slice(0, 10);
  const { results } = await db.prepare(`
    SELECT CASE location_id WHEN 1 THEN 10022 WHEN 2 THEN 10022
      WHEN 3 THEN 10023 ELSE location_id END AS building_id,
      count(DISTINCT owner_id) AS reporters
    FROM lost_reports WHERE date >= ? AND date <= ?
    GROUP BY building_id HAVING count(DISTINCT owner_id) >= 3
  `).bind(campusDay(90), campusDay(0)).all();
  return results.filter(r => manages(user, defaultDesk(r.building_id))).map(r => ({
    location_id: r.building_id,
    band: r.reporters >= 11 ? "11+" : r.reporters >= 6 ? "6–10" : "3–5",
    level: r.reporters >= 11 ? 3 : r.reporters >= 6 ? 2 : 1,
  }));
}
