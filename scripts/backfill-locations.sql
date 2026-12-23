-- Run after 0010, before 0011, with application writes paused. Unique keys
-- make a retry safe. The old value clears only if every slot matches exactly.
INSERT INTO report_locations(report_id,location_id,position,pin_x,pin_y)
SELECT r.id, json_extract(p.value,'$.location_id'), p.key+1,
       json_extract(p.value,'$.pin_x'), json_extract(p.value,'$.pin_y')
FROM lost_reports r CROSS JOIN json_each(r.alternatives) p
WHERE r.alternatives IS NOT NULL AND json_type(r.alternatives)='array'
ON CONFLICT(report_id,location_id) DO NOTHING;

UPDATE lost_reports AS r SET alternatives=NULL
WHERE alternatives IS NOT NULL AND json_type(alternatives)='array'
  AND json_array_length(alternatives) = (SELECT count(*) FROM report_locations WHERE report_id=r.id)
  AND NOT EXISTS (
    SELECT 1 FROM json_each(r.alternatives) p
    WHERE NOT EXISTS (
      SELECT 1 FROM report_locations l
      WHERE l.report_id=r.id AND l.position=p.key+1
        AND l.location_id=json_extract(p.value,'$.location_id')
        AND l.pin_x IS json_extract(p.value,'$.pin_x')
        AND l.pin_y IS json_extract(p.value,'$.pin_y')
    )
  );
