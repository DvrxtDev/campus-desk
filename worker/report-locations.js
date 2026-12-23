// All report queries alias the parent as i. Project a stable API array from
// relational rows without storing JSON or multiplying the parent result set.
export const alternativeProjection = `(
  SELECT json_group_array(json_object(
    'location_id', location_id, 'pin_x', pin_x, 'pin_y', pin_y
  )) FROM (
    SELECT location_id, pin_x, pin_y FROM report_locations
    WHERE report_id = i.id ORDER BY position
  )
) AS alternatives`;

// The audit INSERT immediately precedes this step in the same D1 batch.
// It captures the new report ID, so both slots share one parent even as each
// child insert changes last_insert_rowid(). No global "latest report" lookup.
export function createLocations(db, places) {
  if (!places.length) return [];
  return [
    db.prepare(`INSERT INTO report_locations(report_id,location_id,position,pin_x,pin_y)
      SELECT a.target_id,p.value->>'location_id',p.key+1,p.value->>'pin_x',p.value->>'pin_y'
      FROM audit_logs a CROSS JOIN json_each(?) p
      WHERE a.id=(SELECT last_insert_rowid()) AND a.entity='Lost report'`)
      .bind(JSON.stringify(places)),
  ];
}

// Use the same old-image guard as the parent update. No other writer can
// intervene between these steps, the parent update and the audit in db.batch.
export function replaceLocations(db, old, places) {
  return [
    db.prepare(`DELETE FROM report_locations WHERE report_id IN
      (SELECT id FROM lost_reports WHERE id=? AND image_key IS ?)`)
      .bind(old.id, old.image_key),
    ...places.map(({ location_id, pin_x, pin_y }, index) =>
      db.prepare(`INSERT INTO report_locations(report_id,location_id,position,pin_x,pin_y)
        SELECT id,?,?,?,? FROM lost_reports WHERE id=? AND image_key IS ?`)
        .bind(location_id, index + 1, pin_x, pin_y, old.id, old.image_key)),
  ];
}
