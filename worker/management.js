import { check, clean, id } from "./rules.js";
import { audit, requireAdmin, deskOf } from "./access.js";
import { passwordHash } from "./login.js";

export async function management(db, user, method, path, body, params) {
  requireAdmin(user);
  if (path === "admin/audit" && method === "GET") {
    const before = params.has("before") ? id(params.get("before")) : 2147483647;
    const { results } = await db
      .prepare(
        `SELECT a.id,a.created_at,a.event,a.entity,a.target_id,a.detail,u.name AS actor
    FROM audit_logs a JOIN users u ON u.id=a.actor_id WHERE a.id<? ORDER BY a.id DESC LIMIT 41`,
      )
      .bind(before)
      .all();
    return { events: results.slice(0, 40), more: results.length > 40 };
  }
  const match = /^admin\/staff(?:\/(\d+))?$/.exec(path);
  check(match, 404, "Route not found.");
  const key = match[1] ? id(match[1]) : null;
  if (!key && method === "GET") {
    const [desks, staff, assignments] = await db.batch([
      db.prepare(`SELECT d.id,d.name,COUNT(CASE WHEN c.decision='Pending' THEN 1 END) pending,
    COUNT(CASE WHEN c.decision='Approved' AND p.claim_id IS NULL AND i.intake_at IS NOT NULL AND i.archived_at IS NULL THEN 1 END) ready
    FROM collection_desks d LEFT JOIN found_items i ON ${deskOf()}=d.id LEFT JOIN claims c ON c.item_id=i.id
    LEFT JOIN pickups p ON p.claim_id=c.id GROUP BY d.id ORDER BY d.id`),
      db.prepare(`SELECT u.id,u.name,u.email,s.active,s.revision FROM users u JOIN staff_profiles s ON u.id=s.user_id
     WHERE s.permission='staff' ORDER BY s.active DESC, u.name COLLATE NOCASE,u.id`),
      db.prepare(
        "SELECT user_id,desk_id FROM staff_desk_assignments ORDER BY desk_id",
      ),
    ]);
    return {
      desks: desks.results,
      staff: staff.results.map((r) => ({
        ...r,
        active: Boolean(r.active),
        desks: assignments.results
          .filter((s) => s.user_id === r.id)
          .map((s) => s.desk_id),
      })),
    };
  }
  check(
    key ? method === "PATCH" : method === "POST",
    405,
    "Method not supported.",
  );
  const input = body.desks;
  check(
    Array.isArray(input) && input.length > 0 && input.length <= 20,
    400,
    "Choose at least one collection desk.",
  );
  const ids = [...new Set(input.map(id))].sort((a, b) => a - b);
  const { results } = await db
    .prepare("SELECT id,name FROM collection_desks ORDER BY id")
    .all();
  const names = results.filter((d) => ids.includes(d.id)).map((d) => d.name);
  check(names.length === ids.length, 400, "Unknown collection desk.");
  const desks = JSON.stringify(ids);
  const detail = names.join(" · ");
  if (!key) {
    const email = clean(body.email, "Email", 5, 200).toLowerCase(),
      name = clean(body.name, "Name", 2, 60);
    check(
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
      400,
      "Enter a valid project email.",
    );
    check(
      typeof body.password === "string" &&
        body.password.length >= 10 &&
        new TextEncoder().encode(body.password).length <= 72,
      400,
      "Use a project password with at least 10 characters and at most 72 bytes.",
    );
    const hash = await passwordHash(body.password);
    const [created] = await db.batch([
      db
        .prepare(
          "INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'admin') RETURNING id",
        )
        .bind(name, email, hash),
      db
        .prepare(
          "INSERT INTO staff_profiles(user_id,permission) SELECT id,'staff' FROM users WHERE email=?",
        )
        .bind(email),
      db
        .prepare(
          "INSERT INTO staff_desk_assignments(user_id,desk_id) SELECT u.id,j.value FROM users u,json_each(?) j WHERE email=?",
        )
        .bind(desks, email),
      db
        .prepare(
          "INSERT INTO audit_logs(actor_id,event,entity,target_id,detail) SELECT ?,'Staff created','Staff',id,? FROM users WHERE email=?",
        )
        .bind(user.id, detail, email),
    ]);
    return created.results[0];
  }
  check(
    typeof body.active === "boolean",
    400,
    "Choose a valid account status.",
  );
  const current = await db
    .prepare(
      "SELECT active,revision FROM staff_profiles WHERE user_id=? AND permission='staff'",
    )
    .bind(key)
    .first();
  check(current, 404, "Staff account not found.");
  const revision = id(body.revision);
  const event =
    Boolean(current.active) === body.active
      ? "Assignments updated"
      : body.active
        ? "Staff activated"
        : "Staff deactivated";
  // Guard the entire batch against stale forms using a compare-and-swap revision.
  // The unique revision for this edit is checked in each subsequent operation.
  check(
    current.revision === revision,
    409,
    "Account changed. Refresh and try again.",
  );
  const stamp = crypto.randomUUID();
  const guard =
    "EXISTS (SELECT 1 FROM staff_profiles WHERE user_id=? AND edit_id=?)";
  const [changed] = await db.batch([
    db
      .prepare(
        "UPDATE staff_profiles SET active=?,revision=revision+1,edit_id=? WHERE user_id=? AND revision=? AND permission='staff' RETURNING user_id",
      )
      .bind(Number(body.active), stamp, key, revision),
    audit(db, user, event, "Staff", key, detail),
    db
      .prepare(
        "DELETE FROM staff_desk_assignments WHERE user_id=? AND " + guard,
      )
      .bind(key, key, stamp),
    db
      .prepare(
        "INSERT INTO staff_desk_assignments(user_id,desk_id) SELECT ?,value FROM json_each(?) WHERE " +
          guard,
      )
      .bind(key, desks, key, stamp),
    db
      .prepare("DELETE FROM sessions WHERE user_id=? AND " + guard)
      .bind(key, key, stamp),
  ]);
  check(changed.results.length, 409, "Account changed. Refresh and try again.");
  return { ok: true };
}
