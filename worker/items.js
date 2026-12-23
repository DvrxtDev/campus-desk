import { alternativeProjection, createLocations, replaceLocations } from "./report-locations.js";
import { reporting } from "./reporting.js";
import { possibleDuplicate } from "./duplicates.js";
import { syncMatches } from "./match-notifications.js";
import {
  employee,
  manages,
  defaultDesk,
  deskOf,
  scope,
  recorded,
  audit,
} from "./access.js";
import { pin, matches, locationGroup } from "./locations.js";
import { saveImage } from "./images.js";
import { check, id, clean, date } from "./rules.js";

export const approvalJoin = `LEFT JOIN claims approved ON approved.item_id=i.id AND approved.decision='Approved'
  LEFT JOIN pickups receipt ON receipt.claim_id=approved.id`;
export const state = `CASE WHEN receipt.claim_id IS NOT NULL THEN 'Returned'
  WHEN i.archived_at IS NOT NULL THEN 'Archived'
  WHEN approved.id IS NOT NULL AND i.intake_at IS NULL THEN 'Awaiting intake'
  WHEN approved.id IS NOT NULL THEN 'Ready for pickup' ELSE 'Open' END AS status`;

function fields(record) {
  return [
    clean(record.title, "Title", 2, 90),
    clean(record.details, "Description", 3),
    date(record.date),
    id(record.category_id),
    id(record.location_id),
    ...pin(record, id(record.location_id)),
  ];
}

async function refreshMatches(db, target) {
  try {
    await syncMatches(db, target);
  } catch (error) {
    console.error("Match refresh failed: " + error.message);
  }
}

export async function items(db, user, lost, method, key, params, body, bucket) {
  if (lost) check(user.role === "student", 403, "Student access only.");
  const table = lost ? "lost_reports" : "found_items";
  const columns = lost
    ? ["event_time", "noticed_at"]
    : ["event_time", "desk_id"];
  const entity = lost ? "Lost report" : "Found item";
  const owner = lost ? "owner_id" : "reporter_id";
  if (method === "GET") {
    const values = [user.id];
    const where = ["1=1"];
    if (lost || params.get("mine") === "1") {
      where.push(`i.${owner}=?`);
      values.push(user.id);
    }
    for (const [column, value] of [
      ["id", key],
      ["category_id", params.get("category")],
    ]) {
      if (value) {
        where.push("i." + column + "=?");
        values.push(id(value));
      }
    }
    if (params.get("location")) {
      where.push("i.location_id IN (SELECT value FROM json_each(?))");
      values.push(JSON.stringify(locationGroup(id(params.get("location")))));
    }
    if (params.get("q")) {
      where.push(
        `(instr(lower(i.title||' '||i.details||' '||l.building||' '||l.room||' '||coalesce(i.location_note,'')||' '||c.name||' '||printf('F-%03d',i.id)),lower(?))>0 OR i.location_id IN (SELECT value FROM json_each(?)))`,
      );
      const query = clean(params.get("q"), "Search", 1, 120);
      values.push(
        query.replace(/\bheadphones\b/gi, "headphone"),
        JSON.stringify(matches(query)),
      );
    }
    const status = lost
      ? "CASE WHEN i.recovered_at IS NULL THEN 'Missing' ELSE 'Recovered' END AS status,(SELECT n.item_id FROM match_notifications n JOIN claims c ON c.item_id=n.item_id AND c.claimant_id=i.owner_id JOIN pickups p ON p.claim_id=c.id WHERE n.report_id=i.id ORDER BY p.collected_at DESC LIMIT 1) AS returned_item"
      : state +
        `,i.photo,${deskOf()} AS desk_id,(SELECT name FROM collection_desks WHERE id=${deskOf()}) AS desk_name,i.intake_at, (i.intake_at IS NOT NULL OR i.archived_at IS NOT NULL OR EXISTS(SELECT 1 FROM claims locked WHERE locked.item_id=i.id)) AS locked`;
    if (!lost && !key && params.get("mine") !== "1") where.push("i.archived_at IS NULL");
    const { results } = await db
      .prepare(
        `SELECT i.id,i.image_key,i.title,i.details,i.date,i.event_time,${lost ? "i.noticed_at," + alternativeProjection + "," : ""}i.category_id,i.location_id,i.location_note,i.pin_x,i.pin_y,
      l.building,l.room,c.name AS category,i.${owner}=? AS mine,${status}
      FROM ${table} i JOIN locations l ON l.id=i.location_id JOIN categories c ON c.id=i.category_id
      ${lost ? "" : approvalJoin} WHERE ${where.join(" AND ")} ORDER BY i.date DESC,i.id DESC`,
      )
      .bind(...values)
      .all();
    const records = results.map((row) => ({
      ...row,
      ...(lost ? { alternatives: JSON.parse(row.alternatives ?? "[]") } : {}),
      mine: Boolean(row.mine),
      ...(!lost && employee(user)
        ? { can_manage: manages(user, row.desk_id) }
        : {}),
      ...(manages(user, row.desk_id) || row.mine
        ? { locked: Boolean(row.locked) }
        : {}),
    }));
    if (key) check(records.length, 404, "Record not found.");
    return key ? records[0] : records;
  }
  if (method === "POST" && !key) {
    const data = fields(body);
    const { timing, alternatives } = await reporting(db, lost, body);
    const duplicate = await possibleDuplicate(
      db,
      user,
      lost,
      {
        title: data[0],
        date: data[2],
        category: data[3],
        location: data[4],
      },
      alternatives,
    );
    if (duplicate && body.duplicate_override !== true)
      throw Object.assign(
        new Error("This may duplicate one of your reports."),
        {
          status: 409,
          code: "POSSIBLE_DUPLICATE",
          duplicate: {
            id: duplicate.id,
            title: duplicate.title,
            date: duplicate.date,
            kind: lost ? "lost" : "found",
          },
        },
      );
    const desk = lost ? null : defaultDesk(data[4]);
    const scoped = !lost && employee(user);
    check(
      !scoped || manages(user, desk),
      403,
      "That location belongs to another desk.",
    );
    const created = await saveImage(bucket, body.image, null, async (image) => {
      const result = await recorded(
        db,
        db
          .prepare(
            `INSERT INTO ${table}(title,details,date,category_id,location_id,location_note,pin_x,pin_y,${owner},image_key,${columns.join(",")})
          SELECT ?,?,?,?,?,?,?,?,?,?, ${columns.map(() => "?").join(",")} WHERE ${scoped ? scope(user, String(desk)) : "1"} RETURNING id`,
          )
          .bind(...data, user.id, image, ...timing, ...(lost ? [] : [desk])),
        audit(db, user, entity + " created", entity, null),
        ...createLocations(db, alternatives),
      );
      check(result, 403, "That desk is no longer assigned to you.");
      return result;
    });
    await refreshMatches(
      db,
      lost ? { reportId: created.id } : { itemId: created.id },
    );
    return created;
  }
  check(key && ["DELETE", "PATCH"].includes(method), 404, "Route not found.");
  const old = await db
    .prepare(`SELECT i.*${lost ? "," + alternativeProjection : ""} FROM ${table} i WHERE i.id=?`)
    .bind(key)
    .first();
  check(old, 404, "Record not found.");
  check(
    employee(user)
      ? !lost && manages(user, old.desk_id ?? defaultDesk(old.location_id))
      : old[owner] === user.id,
    403,
    "Only the author or eligible staff can change this record.",
  );
  const guard = lost
    ? ""
    : "AND intake_at IS NULL AND archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM claims WHERE item_id=found_items.id)";
  const assigned = employee(user) ? scope(user, deskOf("found_items")) : "1";
  const where = `WHERE id=? AND image_key IS ? ${guard} AND ${assigned} RETURNING id`;
  const image = method === "DELETE" ? null : body.image;
  const saved = await saveImage(bucket, image, old.image_key, async (keyForPhoto) => {
    let statement;
    let locationWrites = [];
    if (method === "DELETE") {
      statement = db
        .prepare(`DELETE FROM ${table} ${where}`)
        .bind(key, old.image_key);
    } else {
      const values = fields({ ...old, ...body });
      let extra = columns.map((c) => "," + c + "=?").join("");
      const { timing, alternatives } = await reporting(db, lost, body, old);
      values.push(...timing);
      if (lost && ("alternatives" in body || "location_id" in body)) {
        locationWrites = replaceLocations(db, old, alternatives);
      }
      if (!lost) {
        const desk =
          values[4] === old.location_id
            ? (old.desk_id ?? defaultDesk(old.location_id))
            : defaultDesk(values[4]);
        check(
          !employee(user) || manages(user, desk),
          403,
          "That location belongs to another desk.",
        );

        values.push(desk);
      }
      if (lost && "recovered" in body) {
        check(
          typeof body.recovered === "boolean",
          400,
          "Invalid recovery status.",
        );
        extra +=
          ",recovered_at=CASE WHEN ? THEN COALESCE(recovered_at,?) ELSE NULL END";
        values.push(Number(body.recovered), new Date().toISOString());
      }
      if (image !== undefined && !lost) extra += ",photo=NULL";
      statement = db
        .prepare(
          `UPDATE ${table} SET title=?,details=?,date=?,category_id=?,location_id=?,location_note=?,pin_x=?,pin_y=?${extra},
        image_key=? ${where}`,
        )
        .bind(...values, keyForPhoto, key, old.image_key);
    }
    const event =
      method === "DELETE"
        ? "removed"
        : lost && "recovered" in body
          ? body.recovered
            ? "closed"
            : "reopened"
          : "updated";
    const batch = await db.batch([
      ...locationWrites,
      statement,
      audit(db, user, entity + " " + event, entity, key),
    ]);
    const result = batch[locationWrites.length].results[0];
    check(result, 409, "This listing changed or has claims and is locked.");
    return result;
  });
  if (method !== "DELETE")
    await refreshMatches(db, lost ? { reportId: key } : { itemId: key });
  return saved;
}
