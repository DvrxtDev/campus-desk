import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { handleDesk } from "../worker/desk.js";
import { seed } from "../worker/seed.js";

const migrations = readdirSync("drizzle")
  .filter((f) => f.endsWith(".sql"))
  .sort();
function migrate(db, files) {
  for (const f of files) db.exec(readFileSync("drizzle/" + f, "utf8"));
}
function memory() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  const d1 = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      let args = [];
      return {
        bind(...params) {
          args = params;
          return this;
        },
        first() {
          return stmt.get(...args);
        },
        all() {
          return { results: stmt.all(...args) };
        },
        run() {
          return stmt.run(...args);
        },
      };
    },
    async batch(statements) {
      db.exec("BEGIN");
      try {
        const results = statements.map((q) => q.all());
        db.exec("COMMIT");
        return results;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
  return { db, d1 };
}
const login = async (api, name) =>
  api("auth/login", null, "POST", {
    email: name + "@demo.test",
    password: "Campus2026!",
  });
const apiFor =
  (d1) =>
  async (path, auth = null, method = "GET", data, expected = 200) => {
    const req = new Request("http://localhost/api/" + path, {
      method,
      headers: auth ? { Authorization: "Bearer " + auth.token } : {},
      body: data ? JSON.stringify(data) : undefined,
    });
    const res = await handleDesk(req, d1, {}, true);
    const out = await res.json();
    assert.equal(
      res.status,
      expected,
      method + " " + path + " " + (out.error || ""),
    );
    return out;
  };
async function setup() {
  const { db, d1 } = memory();
  migrate(db, migrations);
  const api = apiFor(d1);
  await api("lookups");
  const admin = await login(api, "desk"),
    staff = await login(api, "operator"),
    student = await login(api, "student");
  return { api, admin, staff, student, db };
}
test("lost hotspots suppress small groups, merge legacy locations and enforce desk scope", async () => {
  const { api, admin, staff, student, db } = await setup();
  await api("spatial-hotspots", null, "GET", undefined, 401);
  await api("spatial-hotspots", student, "GET", undefined, 403);
  db.exec("DELETE FROM lost_reports");
  const satellite = (await api("lookups")).locations.find(p=>p.campus===1).id;
  for (let i=0;i<3;i++) db.prepare("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'student')").run("Test reporter", "heat"+i+"@example.test","unused");
  const owners=db.prepare("SELECT id FROM users WHERE email LIKE 'heat%@example.test' ORDER BY id").all().map(u=>u.id);
  const add=db.prepare("INSERT INTO lost_reports(owner_id,title,details,date,category_id,location_id) VALUES(?,'Private title','Private details',date('now'),1,?)");
  [1,2,10022].forEach((place,i)=>add.run(owners[i],place));
  owners.forEach(o=>add.run(o,satellite));
  for(let i=0;i<4;i++) add.run(owners[0],10023);
  const all=await api("spatial-hotspots",admin);
  assert.deepEqual(all.sort((a,b)=>a.location_id-b.location_id), [
    {location_id:10022,band:"3–5",level:1}, {location_id:satellite,band:"3–5",level:1}
  ].sort((a,b)=>a.location_id-b.location_id));
  assert.deepEqual(await api("spatial-hotspots",staff),[{location_id:10022,band:"3–5",level:1}]);
});
test("building aliases resolve in catalog and directory", async () => {
  const {api} = await setup();
  const directory = await api("lookups");
  assert.match(directory.locations.find(p=>p.id===10026).alias,/Shangxian Building/);
  const items = await api("found-items?q=Lingjiang%20Building");
  assert.ok(items.length>0);
  assert.ok(items.every(i=>[1,2,10022].includes(i.location_id)));
});
test("upgrade preserves earlier claims, pickups, sessions and photos", async () => {
  const { db, d1 } = memory();
  migrate(db, migrations.slice(0, 3));
  await seed(d1);
  db.exec(
    "UPDATE claims SET decision='Approved',reviewer_id=3,decided_at='2026-11-01' WHERE id=1; INSERT INTO pickups(claim_id,staff_id) VALUES(1,3); INSERT INTO sessions VALUES('old',3,2147483647);INSERT INTO lost_reports(owner_id,title,date,details,category_id,location_id,image_key) VALUES(1,'Case','2026-11-01','Details',1,1,'private');",
  );
  // Compare the original rows without columns introduced by later migrations.
  const addedColumns = new Set([
    "desk_id", "alternatives", "noticed_at", "event_time",
    "verification_state", "proof_request", "proof_response", "in_person_required",
    "revision", "intake_at", "intake_by", "storage_slot", "assigned_staff_id",
    "archived_at", "archive_reason", "inventory_revision",
  ]);
  const snapshot = () =>
    [
      "claims",
      "pickups",
      "sessions",
      "lost_reports",
      "users",
      "found_items",
    ].map((t) =>
      db
        .prepare("SELECT * FROM " + t + " ORDER BY 1")
        .all()
        .map((row) =>
          Object.fromEntries(
            Object.entries(row).filter(([name]) => !addedColumns.has(name)),
          ),
        ),
    );
  const prev = snapshot();
  migrate(db, migrations.slice(3));
  assert.deepEqual(snapshot(), prev);
  const api = apiFor(d1);
  await api("lookups");
  await api("lookups");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM staff_profiles").get().n, 2);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(
    (await api("claims", await login(api, "operator")))[0].status,
    "Returned",
  );
});
test("admin, staff and student logins have separate server-checked permissions", async () => {
  const { api, student, staff, admin } = await setup();
  assert.deepEqual(
    [student.user.role, staff.user.role, admin.user.role],
    ["student", "staff", "admin"],
  );
  for (const role of [student, staff]) {
    for (const path of ["admin/staff", "admin/audit"])
      await api(path, role, "GET", null, 403);
    await api("admin/staff", role, "POST", {}, 403);
  }
  await api("admin/staff", null, "GET", null, 401);
  await api(
    "claims/1/decision",
    student,
    "POST",
    { decision: "Approved" },
    403,
  );
  await api("claims/1", student, "GET", null, 404);
  await api("lost-reports", staff, "GET", null, 403);
  const reg = await api(
    "auth/register",
    null,
    "POST",
    {
      name: "Test Student",
      email: "learner@demo.test",
      password: "TestStudent1!",
      role: "admin",
    },
    201,
  );
  assert.equal(reg.user.role, "student");
});
test("staff creation, concurrent edits, suspension, session revocation and reactivation", async () => {
  const { api, admin } = await setup();
  const input = {
    name: "Test Operator",
    email: "staff.test@demo.test",
    password: "Campus2026!",
    desks: [1, 2],
  };
  await api("admin/staff", admin, "POST", { ...input, desks: [] }, 400);
  await api("admin/staff", admin, "POST", { ...input, desks: [99] }, 400);
  const { id } = await api("admin/staff", admin, "POST", input, 201);
  await api("admin/staff", admin, "POST", input, 409);
  const user = await login(api, "staff.test");
  assert.deepEqual(user.user.desks, [1, 2]);
  const update = { active: false, desks: [2], revision: 1 };
  await api("admin/staff/3", admin, "PATCH", update, 404);
  await api("admin/staff/" + id, admin, "PATCH", update);
  await api("admin/staff/" + id, admin, "PATCH", update, 409);
  await api("claims", user, "GET", null, 401);
  await api("auth/login", null, "POST", input, 403);
  await api("admin/staff/" + id, admin, "PATCH", {
    ...update,
    active: true,
    revision: 2,
  });
  assert.deepEqual((await login(api, "staff.test")).user.desks, [2]);
  await api("claims", user, "GET", null, 401);
  const { events } = await api("admin/audit", admin);
  assert.equal(events.length, 3);
  assert.equal(events[0].event, "Staff activated");
  assert.equal(events[2].target_id, id);
  assert(!JSON.stringify(events).includes(input.password));
});
test("admin desk totals count claims by assigned or legacy desk and exclude completed pickups", async () => {
  const { api, admin, staff, student, db } = await setup();
  const rival = db.prepare("SELECT id FROM users WHERE email='rival@demo.test'").get().id;
  const satellite = (await api("lookups")).locations.find(p => p.campus === 1).id;
  // Isolate the counters from the demo's seeded claim. All rows are in memory.
  db.exec("DELETE FROM claims");
  const empty = await api("admin/staff", admin);
  assert.deepEqual(empty.desks.map(({ id, pending, ready }) => ({ id, pending, ready })), [
    { id: 1, pending: 0, ready: 0 },
    { id: 2, pending: 0, ready: 0 },
  ]);

  const setItem = db.prepare("UPDATE found_items SET location_id=?,desk_id=?,intake_at=? WHERE id=?");
  const received = "2026-11-10T09:00:00Z";
  setItem.run(1, null, null, 18); // legacy main-campus item
  setItem.run(satellite, null, null, 19); // legacy satellite item
  setItem.run(1, 2, received, 20); // explicit desk overrides finding location
  setItem.run(satellite, 1, received, 21);
  setItem.run(1, 1, null, 22); // approved, awaiting intake
  setItem.run(satellite, 2, received, 23); // collected
  setItem.run(satellite, 2, received, 24); // rejected

  const claim = db.prepare(
    "INSERT INTO claims(item_id,claimant_id,evidence,decision,reviewer_id,decided_at) VALUES(?,?,'Fixture evidence',?,?,?) RETURNING id",
  );
  const add = (item, owner, decision = "Pending") => claim.get(
    item, owner, decision, decision === "Pending" ? null : admin.user.id,
    decision === "Pending" ? null : received,
  ).id;
  add(18, student.user.id);
  add(18, rival); // two pending claims on one item, not two items
  add(19, student.user.id);
  add(20, student.user.id, "Approved");
  add(21, student.user.id, "Approved");
  add(22, student.user.id, "Approved");
  const collected = add(23, student.user.id, "Approved");
  db.prepare("INSERT INTO pickups(claim_id,staff_id) VALUES(?,?)").run(collected, admin.user.id);
  add(24, student.user.id, "Rejected");

  const data = await api("admin/staff", admin);
  assert.deepEqual(data.desks.map(({ id, pending, ready }) => ({ id, pending, ready })), [
    { id: 1, pending: 2, ready: 1 },
    { id: 2, pending: 1, ready: 1 },
  ]);
  // The UI derives active staff counts from this roster. It must not contain
  // the administrator, students, passwords or hashes.
  assert.deepEqual(data.staff, [{
    id: staff.user.id, name: staff.user.name, email: staff.user.email,
    active: true, revision: 1, desks: [1],
  }]);
  db.prepare("UPDATE staff_profiles SET active=0 WHERE user_id=?").run(staff.user.id);
  db.prepare("INSERT INTO staff_desk_assignments(user_id,desk_id) VALUES(?,2)").run(staff.user.id);
  const changed = await api("admin/staff", admin);
  assert.deepEqual(changed.staff, [{ ...data.staff[0], active: false, desks: [1, 2] }]);
  assert.deepEqual(changed.desks, data.desks);
});
test("unauthorized staff edits and audit cursor requests cannot read or change administration data", async () => {
  const { api, admin, staff, student } = await setup();
  const before = await api("admin/staff", admin);
  const auditBefore = await api("admin/audit", admin);
  const path = "admin/staff/" + staff.user.id;
  const edit = { desks: [2], active: false, revision: before.staff[0].revision };
  for (const [auth, status, message] of [
    [null, 401, "Please sign in again."],
    [student, 403, "Administrator access required."],
    [staff, 403, "Administrator access required."],
  ]) {
    assert.deepEqual(await api(path, auth, "PATCH", edit, status), { error: message });
    assert.deepEqual(await api("admin/audit?before=100", auth, "GET", null, status), { error: message });
  }
  assert.deepEqual(await api("admin/staff", admin), before);
  assert.deepEqual(await api("admin/audit", admin), auditBefore);
  await api("claims", staff); // rejected edits must not revoke the staff session
});

test("admin audit pages are descending, exclusive and stable when new events arrive", async () => {
  const { api, admin, db } = await setup();
  const add = db.prepare(
    "INSERT INTO audit_logs(actor_id,event,entity,target_id,detail,created_at) VALUES(?,'Fixture event','Staff',?,'Fixture detail','2026-11-10T09:00:00Z')",
  );
  const ids = Array.from({ length: 82 }, () => Number(add.run(admin.user.id, admin.user.id).lastInsertRowid));
  const newest = await api("admin/audit", admin);
  assert.equal(newest.more, true);
  assert.deepEqual(newest.events.map(e => e.id), ids.slice(-40).reverse());
  assert.deepEqual(newest.events[0], {
    id: ids.at(-1), created_at: "2026-11-10T09:00:00Z", event: "Fixture event",
    entity: "Staff", target_id: admin.user.id, detail: "Fixture detail", actor: admin.user.name,
  });

  // A new event may arrive while an administrator reads an older page.
  add.run(admin.user.id, admin.user.id);
  const older = await api("admin/audit?before=" + newest.events.at(-1).id, admin);
  assert.equal(older.more, true);
  assert.deepEqual(older.events.map(e => e.id), ids.slice(2, 42).reverse());
  const oldest = await api("admin/audit?before=" + older.events.at(-1).id, admin);
  assert.equal(oldest.more, false);
  assert.deepEqual(oldest.events.map(e => e.id), ids.slice(0, 2).reverse());
  assert.deepEqual([...newest.events, ...older.events, ...oldest.events].map(e => e.id), [...ids].reverse());

  const exact = await api("admin/audit?before=" + ids[40], admin);
  assert.equal(exact.events.length, 40);
  assert.equal(exact.more, false);
  assert.deepEqual(await api("admin/audit?before=" + ids[0], admin), { events: [], more: false });
  for (const before of ["0", "not-a-number", "2147483648"])
    await api("admin/audit?before=" + before, admin, "GET", null, 400);
});
const item = {
  title: "Campus umbrella",
  details: "Found outside",
  location_id: 10296,
  category_id: 4,
  date: "2026-11-10",
};
test("cross-campus claims, edits and pickups follow desk assignment", async () => {
  const { api, student, staff, admin } = await setup();
  const f = await api("found-items", student, "POST", item, 201);
  const c = await api(
    "claims",
    await login(api, "rival"),
    "POST",
    { item_id: f.id, evidence: "private umbrella evidence" },
    201,
  );
  assert.equal((await api("found-items/" + f.id, staff)).can_manage, false);
  await api("found-items/" + f.id, staff, "PATCH", item, 403);
  await api("found-items", staff, "POST", item, 403);
  await api("claims/" + c.id, staff, "GET", null, 404);
  await api(
    "claims/" + c.id + "/decision",
    staff,
    "POST",
    { decision: "Approved" },
    404,
  );
  assert(!(await api("claims", staff)).some((r) => r.id === c.id));
  const change = { active: true, desks: [2], revision: 1 };
  await api("admin/staff/" + staff.user.id, admin, "PATCH", change);
  await api("claims", staff, "GET", null, 401);
  const updated = await login(api, "operator");
  assert.equal((await api("claims", updated)).length, 1);
  await api("claims/1", updated, "GET", null, 404);
  await api("claims/" + c.id + "/decision", updated, "POST", {
    decision: "Approved",
    revision: 1,
  });
  const waiting = await api("claims/" + c.id, await login(api,"rival"));
  assert.equal(waiting.status,"Awaiting intake");
  assert.equal(waiting.pickup_code,null);
  await api("claims/" + c.id + "/pickup",updated,"POST",{pickup_code:"123456789012"},409);
  await api("operations/"+f.id,updated,"PATCH",{action:"intake",revision:1,storage_slot:"J-12",assigned_staff_id:updated.user.id});
  const pass = await api("claims/" + c.id, await login(api, "rival"));
  assert.equal(pass.pickup_code.length, 12);
  assert.equal((await api("claims/" + c.id, updated)).pickup_code, null);
  await api("claims/1/pickup", updated, "POST", {}, 404);
  await api(
    "claims/" + c.id + "/pickup",
    updated,
    "POST",
    { pickup_code: "wrong-code" },
    409,
  );
  await api("claims/" + c.id + "/pickup", updated, "POST", {
    pickup_code: "NUIST-LF:" + c.id + ":" + pass.pickup_code,
  });
  await api(
    "claims/" + c.id + "/pickup",
    updated,
    "POST",
    { pickup_code: pass.pickup_code },
    409,
  );
  const { events } = await api("admin/audit", admin);
  assert(!JSON.stringify(events).includes("private umbrella evidence"));
  assert.equal(events.filter((e) => e.event === "Pickup confirmed").length, 1);
  assert.equal(
    events.find((e) => e.event === "Found item created").target_id,
    f.id,
  );
});
test("physical intake and storage are private, revision guarded and auditable",async()=>{
 const {api,student,staff,admin}=await setup();
 const found=await api("found-items",student,"POST",{...item,title:"Blue storage test",location_id:10023},201);
 const path="operations/"+found.id;
 await api(path,student,"GET",null,403);
 const row=(await api(path,staff)).items[0];
 assert.equal(row.status,"Awaiting intake");
 await api(path,staff,"PATCH",{action:"intake",revision:1,storage_slot:"A-02",assigned_staff_id:student.user.id},400);
 await api(path,staff,"PATCH",{action:"intake",revision:1,storage_slot:"A-02",assigned_staff_id:staff.user.id});
 await api(path,staff,"PATCH",{action:"storage",revision:1,storage_slot:"B-02"},409);
 await api(path,staff,"PATCH",{action:"storage",revision:2,storage_slot:"B-02",assigned_staff_id:staff.user.id});
 const publicRow=await api("found-items/"+found.id);
 assert.equal(publicRow.intake_at!==null,true);
 assert.equal("storage_slot" in publicRow,false);
 assert.equal("assigned_staff_id" in publicRow,false);
 await api("found-items/"+found.id,student,"DELETE",null,409);
 const rival=await login(api,"rival");
 const claim=await api("claims",rival,"POST",{item_id:found.id,evidence:"Blue case with initials"},201);
 await api(path,staff,"PATCH",{action:"archive",revision:3,reason:"Unclaimed review"},409);
 await api("claims/"+claim.id,rival,"DELETE",{revision:1});
 await api(path,staff,"PATCH",{action:"archive",revision:3,reason:"Unclaimed review"});
 assert.equal((await api("found-items/"+found.id)).status,"Archived");
 assert.equal((await api("found-items")).some(r=>r.id===found.id),false);
 await api("claims",rival,"POST",{item_id:found.id,evidence:"Blue case with initials"},409);
 await api(path,staff,"PATCH",{action:"restore",revision:4});
 const restored=await api(path,admin);
 assert.equal(restored.items[0].status,"In storage");
 assert.deepEqual(restored.history.slice(0,4).map(e=>e.event),["Item restored","Item archived","Storage updated","Item received"]);
});
test("proof requests, in-person checks and private claim timelines", async () => {
  const { api, student, staff } = await setup();
  const rival = await login(api, "rival");
  const claim = await api(
    "claims",
    student,
    "POST",
    { item_id: 24, evidence: "The hidden mark is under the strap" },
    201,
  );
  await api("claims/" + claim.id + "/request", staff, "POST", {
    mode: "additional",
    question: "What are the last two characters on the label?",
    revision: 1,
  });
  const requested = await api("claims/" + claim.id, student);
  assert.equal(requested.verification_state, "More proof requested");
  assert.equal(requested.proof_request, "What are the last two characters on the label?");
  await api("claims/" + claim.id, rival, "GET", null, 404);
  await api("claims/" + claim.id, student, "PATCH", {
    proof_response: "The label ends in K7.",
    revision: requested.revision,
  });
  const answered = await api("claims/" + claim.id, student);
  assert.equal(answered.verification_state, "Resubmitted");
  assert.equal(answered.proof_response, "The label ends in K7.");
  assert.deepEqual(
    answered.timeline.map((entry) => entry.event),
    ["Claim submitted", "More proof requested", "Additional proof submitted"],
  );
  assert(answered.timeline.every((entry) => !("actor" in entry)));
  assert.equal((await api("claims/" + claim.id, staff)).timeline[1].actor, "Wei Zhang");
  await api("claims/" + claim.id + "/request", staff, "POST", {
    mode: "in_person",
    question: "Bring the matching charger to the Main Campus desk.",
    revision: answered.revision,
  });
  const inPerson = await api("claims/" + claim.id, student);
  assert.equal(inPerson.verification_state, "In-person check");
  assert.equal(inPerson.in_person_required, 1);
});
test("approving one claim closes competitors and logs each decision", async () => {
  const { api, student, staff, admin } = await setup();
  const c = await api(
    "claims",
    student,
    "POST",
    { item_id: 24, evidence: "private detail" },
    201,
  );
  await api("claims/1/decision", staff, "POST", { decision: "Approved", revision: 1 });
  const rejected = await api("claims/" + c.id, student);
  assert.equal(rejected.decision, "Rejected");
  await api(
    "claims/" + c.id + "/decision",
    staff,
    "POST",
    { decision: "Approved", revision: rejected.revision },
    409,
  );
  const events = (await api("admin/audit", admin)).events;
  assert.equal(
    events.filter((e) => e.event === "Competing claim rejected").length,
    1,
  );
  assert.equal(events.length, 3);
});
test("audit failure rolls back changes", async () => {
  const { api, db, admin } = await setup();
  db.exec(
    "CREATE TRIGGER stop_audit BEFORE INSERT ON audit_logs BEGIN SELECT RAISE(ABORT,'simulated failure');END",
  );
  await api("claims/1/decision", admin, "POST", { decision: "Approved", revision: 1 }, 500);
  assert.equal((await api("claims/1", admin)).decision, "Pending");
});

test("private multi-location overnight report, update, recovery and removal", async () => {
  const { api, student, staff } = await setup();
  const rival = await login(api, "rival");
  const places = (await api("lookups")).locations;
  const library = places.find((p) => p.id === 10023);
  const alternatives = [
    { location_id: library.id, pin_x: library.x, pin_y: library.y },
    { location_id: 2, pin_x: null, pin_y: null },
  ];
  const data = {
    ...item,
    alternatives,
    event_time: "23:40",
    noticed_at: "2026-11-11T00:20",
  };
  const { id } = await api("lost-reports", student, "POST", data, 201);
  const path = "lost-reports/" + id;
  await api(path, rival, "GET", null, 404);
  await api(path, staff, "GET", null, 403);
  await api(path, student, "PATCH", { recovered: true });
  const row = await api(path, student);
  assert.deepEqual(row.alternatives, alternatives);
  assert.equal(row.noticed_at, data.noticed_at);
  assert.equal(row.event_time, data.event_time);
  assert.equal(row.status, "Recovered");
  await api(path, student, "PATCH", {
    alternatives: [],
    event_time: null,
    noticed_at: null,
  });
  const updated = await api(path, student);
  assert.deepEqual(updated.alternatives, []);
  assert.equal(updated.event_time, null);
  assert.equal(updated.noticed_at, null);
  const found = await api("found-items", student, "POST", data, 201);
  const listing = await api("found-items/" + found.id);
  assert.equal(listing.event_time, "23:40");
  assert.ok(!("alternatives" in listing || "noticed_at" in listing));
});
test("invalid pins, locations and time ranges are rejected", async () => {
  const { api, student } = await setup();
  for (const patch of [
    { alternatives: [{ location_id: item.location_id }] },
    { alternatives: [{ location_id: 999999 }] },
    { alternatives: [1, 2, 3].map((location_id) => ({ location_id })) },
    { alternatives: [{ location_id: 10023, pin_x: 0, pin_y: 0 }] },
    { event_time: "10:00" },
    { event_time: "24:01", noticed_at: "2026-11-11T01:00" },
    { event_time: "11:00", noticed_at: "2026-11-10T10:59" },
    { event_time: "11:00", noticed_at: "2026-02-30T12:00" },
  ])
    await api("lost-reports", student, "POST", { ...item, ...patch }, 400);
});

test("new matches create private, readable notifications and stale matches disappear", async () => {
  const { api, student, db } = await setup();
  const finder = await login(api, "rival");
  const lost = await api(
    "lost-reports",
    student,
    "POST",
    { ...item, title: "Black headphones", category_id: 1 },
    201,
  );
  const found = await api(
    "found-items",
    finder,
    "POST",
    {
      ...item,
      title: "Black headphone case",
      category_id: 1,
      date: "2026-11-11",
    },
    201,
  );
  let inbox = await api("notifications", student);
  assert.equal(inbox.unread, 1);
  assert.equal(inbox.items[0].item_id, found.id);
  assert.equal(inbox.items[0].report_id, lost.id);
  assert.deepEqual(await api("notifications", finder), {
    items: [],
    unread: 0,
  });
  const own = await api("found-items", student, "POST", { ...item, title: "Headphones", category_id: 1 }, 201);
  await api("lost-reports/" + lost.id, student, "PATCH", { details: "Folding headset" });
  inbox = await api("notifications", student);
  assert.deepEqual(inbox.items.map((n) => n.item_id), [found.id]);
  await api("found-items/" + own.id, student, "DELETE");
  await api("notifications/" + inbox.items[0].id, finder, "PATCH", {});
  assert.equal((await api("notifications", student)).unread, 1);
  await api("notifications/" + inbox.items[0].id, student, "PATCH", {});
  assert.equal((await api("notifications", student)).unread, 0);

  await api("found-items/" + found.id, finder, "PATCH", {
    ...item,
    title: "Red umbrella",
    category_id: 4,
    location_id: 10023,
  });
  assert.equal((await api("notifications", student)).items.length, 0);
  for (let i = 0; i < 60; i++)
    db.prepare(
      "INSERT INTO found_items(title,details,date,category_id,location_id,reporter_id) VALUES(?,?,?,1,?,3)",
    ).run(i ? "Cable " + i : "Headphones", "Desk copy", "2026-11-11", i ? 10029 : 10296);
  const prepare = db.prepare;
  let queries = 0;
  db.prepare = function (sql) {
    queries++;
    return prepare.call(this, sql);
  };
  await api("lost-reports/" + lost.id, student, "PATCH", { details: "Checked again" });
  db.prepare = prepare;
  assert(queries < 20, "queries: " + queries);
  assert.equal((await api("notifications", student)).items.length, 1);
  await api("lost-reports/" + lost.id, student, "PATCH", { recovered: true });
  assert.equal((await api("notifications", student)).items.length, 0);
});

test("duplicates warn the author and an explicit override preserves legitimate repeats", async () => {
  const { api, student } = await setup();
  const first = await api(
    "lost-reports",
    student,
    "POST",
    { ...item, title: "Black headphones" },
    201,
  );
  const warning = await api(
    "lost-reports",
    student,
    "POST",
    { ...item, title: "black headphone", date: "2026-11-11" },
    409,
  );
  assert.equal(warning.code, "POSSIBLE_DUPLICATE");
  assert.equal(warning.duplicate.id, first.id);
  const second = await api(
    "lost-reports",
    student,
    "POST",
    {
      ...item,
      title: "black headphone",
      date: "2026-11-11",
      duplicate_override: true,
    },
    201,
  );
  assert.notEqual(second.id, first.id);
  await api(
    "lost-reports",
    student,
    "POST",
    { ...item, title: "Black headphones", date: "2026-11-13" },
    201,
  );
  await api(
    "lost-reports",
    await login(api, "rival"),
    "POST",
    { ...item, title: "Black headphones" },
    201,
  );
});

test("JWT payload tampering, unsigned tokens, forged signatures and logout cannot authorize requests", async () => {
  const {api, student, admin, db} = await setup();
  const [header, body, signature] = student.token.split(".");
  assert.equal(JSON.parse(Buffer.from(header, "base64url")).alg, "HS256");
  const payload = JSON.parse(Buffer.from(body, "base64url"));
  assert.equal(payload.sub, String(student.user.id));
  assert.ok(payload.exp > Math.floor(Date.now()/1000));
  const forged = Buffer.from(JSON.stringify({...payload, sub: String(admin.user.id), role:"admin"})).toString("base64url");
  const none = Buffer.from(JSON.stringify({alg:"none",typ:"JWT"})).toString("base64url");
  for (const token of [
    [header, forged, signature].join("."),
    [none, body, ""].join("."),
    [header, body, "A".repeat(43)].join("."),
    "opaque-legacy-session",
    "not.a.jwt",
  ]) await api("claims", {token}, "GET", null, 401);
  await api("admin/audit", student, "GET", null, 403);
  const sessions = db.prepare("SELECT digest FROM sessions").all();
  assert.equal(new Set(sessions.map(s=>s.digest)).size, sessions.length);
  assert.ok(sessions.every(s=>s.digest.length === 43 && s.digest !== student.token));
  await api("auth/logout", student, "POST");
  await api("claims", student, "GET", null, 401);
  await api("claims", admin);
});

test("JWT expiration, issuer, signature and server-side session revocation are checked", async () => {
  const { api, student, db } = await setup();
  const { SignJWT } = await import("jose");
  const { digestToken } = await import("../worker/tokens.js");
  const key = Buffer.from(db.prepare("SELECT secret FROM auth_signing_keys WHERE id=1").get().secret, "base64url");
  const now = Math.floor(Date.now()/1000);
  const mint = (issuer, audience, exp, secret = key) => new SignJWT({})
    .setProtectedHeader({alg:"HS256",typ:"JWT"}).setIssuer(issuer).setAudience(audience)
    .setSubject(String(student.user.id)).setJti(crypto.randomUUID())
    .setIssuedAt(now-60).setExpirationTime(exp).sign(secret);
  for (const token of [
    await mint("t13-campus-desk", "t13-campus-desk-api", now-1),
    await mint("wrong", "t13-campus-desk-api", now+100),
    await mint("t13-campus-desk", "wrong", now+100),
    await mint("t13-campus-desk", "t13-campus-desk-api", now+100, crypto.getRandomValues(new Uint8Array(32))),
  ]) {
    // Even with a session row, an invalid JWT is rejected.
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(await digestToken(token),student.user.id,Date.now()+100000);
    await api("claims",{token},"GET",null,401);
  }
  const validButUnrecorded = await mint("t13-campus-desk", "t13-campus-desk-api", now+100);
  await api("claims",{token:validButUnrecorded},"GET",null,401);
  db.prepare("UPDATE sessions SET expires=0 WHERE digest=?").run(await digestToken(student.token));
  await api("claims",student,"GET",null,401);
});

test("new passwords use bcrypt; existing PBKDF2 accounts upgrade only on correct login", async () => {
  const {api, db} = await setup();
  const bcrypt = (await import("bcryptjs")).default;
  const password = "LegacyPassword1!";
  const salt = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64");
  const {pbkdf2Sync} = await import("node:crypto");
  const legacy = salt+"."+pbkdf2Sync(password,salt,100000,32,"sha256").toString("base64");
  db.prepare("INSERT INTO users(name,email,password_hash) VALUES('Legacy User','legacy@test.example',?)").run(legacy);
  const credentials = {email:"legacy@test.example",password};
  const get = () => db.prepare("SELECT password_hash FROM users WHERE email=?").get(credentials.email).password_hash;
  await api("auth/login",null,"POST",{...credentials,password:"WrongPassword1!"},401);
  assert.equal(get(),legacy);
  const result = await api("auth/login",null,"POST",credentials);
  assert.match(get(),/^\$2b\$10\$/);
  assert.ok(await bcrypt.compare(password,get()));
  await api("claims",result);
  const reg = await api("auth/register",null,"POST",{name:"Fresh Account",email:"fresh@test.example",password},201);
  const fresh = db.prepare("SELECT password_hash FROM users WHERE id=?").get(reg.user.id).password_hash;
  assert.match(fresh,/^\$2b\$10\$/);
  assert.notEqual(fresh,get());
  assert.ok(await bcrypt.compare(password,fresh));
  await api("auth/register",null,"POST",{name:"Overlong",email:"long@test.example",password:"界".repeat(25)},400);
  await api("auth/login",null,"POST",{email:"unknown@test.example",password},401);
});

test("stale claim reviews and proof responses cannot overwrite a newer decision or request", async () => {
  const {api, student, staff, db} = await setup();
  const claim = await api("claims",student,"POST",{item_id:24,evidence:"Private tag detail"},201);
  const path="claims/"+claim.id;
  const original=await api(path,student);
  await api(path+"/request",staff,"POST",{mode:"additional",question:"What is on the label?",revision:original.revision});
  await api(path+"/decision",staff,"POST",{decision:"Approved",revision:original.revision},409);
  await api(path,student,"PATCH",{proof_response:"Stale response",revision:original.revision},409);
  const requested=await api(path,student);
  await api(path,student,"PATCH",{proof_response:"Correct response",revision:requested.revision});
  await api(path+"/decision",staff,"POST",{decision:"Approved",revision:requested.revision},409);
  const answered=await api(path,student);
  assert.equal(answered.verification_state,"Resubmitted");
  assert.deepEqual(answered.timeline.map(e=>e.event),["Claim submitted","More proof requested","Additional proof submitted"]);
  assert.equal(db.prepare("SELECT count(*) n FROM pickups").get().n,0);
});

test("a failed claim timeline insert rolls back both creation and evidence edits", async () => {
  const {api, student, db} = await setup();
  db.exec("CREATE TRIGGER stop_timeline BEFORE INSERT ON claim_events BEGIN SELECT RAISE(ABORT,'simulated timeline failure'); END");
  await api("claims",student,"POST",{item_id:24,evidence:"Proof of ownership"},500);
  assert.equal(db.prepare("SELECT count(*) n FROM claims WHERE claimant_id=?").get(student.user.id).n,0);
  assert.equal(db.prepare("SELECT count(*) n FROM audit_logs WHERE actor_id=?").get(student.user.id).n,0);
  db.exec("DROP TRIGGER stop_timeline");
  const claim=await api("claims",student,"POST",{item_id:24,evidence:"Original proof"},201);
  db.exec("CREATE TRIGGER stop_timeline BEFORE INSERT ON claim_events BEGIN SELECT RAISE(ABORT,'simulated timeline failure'); END");
  await api("claims/"+claim.id,student,"PATCH",{evidence:"Changed proof",revision:1},500);
  assert.equal((await api("claims/"+claim.id,student)).evidence,"Original proof");
});

test("expired pickup passes can be renewed only by assigned staff and cannot be reused", async () => {
  const {api, student, staff, admin, db} = await setup();
  const c = await api("claims",student,"POST",{item_id:24,evidence:"Distinctive tag inside"},201);
  const path = "claims/"+c.id;
  await api(path+"/decision",staff,"POST",{decision:"Approved",revision:1});
  const deskReady = async () => (await api("admin/staff",admin)).desks.find(d=>d.id===1).ready;
  assert.equal(await deskReady(),0);
  await api(path+"/renew-pass",staff,"POST",{},409);
  await api("operations/24",staff,"PATCH",{action:"intake",revision:1,storage_slot:"TEST-01"});
  assert.equal(await deskReady(),1);
  const old=(await api(path,student)).pickup_code;
  await api(path+"/renew-pass",staff,"POST",{},409);
  db.prepare("UPDATE pickup_passes SET expires_at='2000-01-01T00:00:00.000Z' WHERE claim_id=?").run(c.id);
  await api(path+"/pickup",staff,"POST",{pickup_code:old},409);
  await api(path+"/renew-pass",student,"POST",{},403);
  const renewed=await api(path+"/renew-pass",staff,"POST",{});
  assert.equal(renewed.claim_id,c.id);
  assert.equal("code" in renewed,false);
  const next=(await api(path,student)).pickup_code;
  assert.notEqual(old,next);
  await api(path+"/renew-pass",staff,"POST",{},409);
  await api(path+"/pickup",staff,"POST",{pickup_code:old},409);
  await api(path+"/pickup",staff,"POST",{pickup_code:next});
  assert.equal(await deskReady(),0);
  await api(path+"/renew-pass",staff,"POST",{},409);
  assert.equal((await api(path,student)).timeline.filter(e=>e.event==="Pickup pass renewed").length,1);
});

test("legacy report pins survive the guarded, retryable location upgrade", () => {
  const { db } = memory();
  migrate(db, migrations.slice(0,10));
  db.exec(`INSERT INTO users(name,email,password_hash,role) VALUES('A','a@test','x','student');
    INSERT INTO categories(name) VALUES('Other');
    INSERT INTO locations(building,room) VALUES('A','1'),('B','2'),('C','3');
    INSERT INTO lost_reports(owner_id,title,date,details,category_id,location_id,alternatives)
    VALUES(1,'Case','2026-11-01','Details',1,1,'[{"location_id":3,"pin_x":45,"pin_y":37},{"location_id":2}]')`);
  migrate(db, [migrations[10]]);
  assert.throws(() => migrate(db, [migrations[11]]), /CHECK constraint/);
  const backfill = readFileSync("scripts/backfill-locations.sql", "utf8");
  db.exec(backfill);
  db.exec(backfill);
  migrate(db, migrations.slice(11));
  assert.equal(db.prepare("PRAGMA table_info(lost_reports)").all().some(c => c.name==="alternatives"),false);
  assert.deepEqual(db.prepare("SELECT * FROM report_locations ORDER BY position").all().map(r=>({...r})),[
    {report_id:1, location_id:3, position:1, pin_x:45, pin_y:37},
    {report_id:1, location_id:2, position:2, pin_x:null, pin_y:null},
  ]);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
});

test("alternate location rows enforce keys, ordered slots, paired pins and cascading delete", async () => {
  const {db, api, student} = await setup();
  const {id} = await api("lost-reports",student,"POST",{...item,alternatives:[{location_id:3}]},201);
  const path = "lost-reports/" + id;
  const add = db.prepare("INSERT INTO report_locations(report_id,location_id,position,pin_x,pin_y) VALUES(?,?,?,?,?)");
  assert.throws(()=>add.run(id,3,2,null,null),/UNIQUE/);
  assert.throws(()=>add.run(id,2,1,null,null),/UNIQUE/);
  assert.throws(()=>add.run(id,2,3,null,null),/CHECK/);
  assert.throws(()=>add.run(id,2,2,5,null),/CHECK/);
  assert.throws(()=>add.run(id,999999,2,null,null),/FOREIGN KEY/);
  await api(path,student,"PATCH",{location_id:3},400);
  await api(path,student,"PATCH",{alternatives:[{location_id:2},{location_id:1}]});
  assert.deepEqual((await api(path,student)).alternatives.map(p=>p.location_id),[2,1]);
  await api(path,student,"DELETE");
  assert.equal(db.prepare("SELECT count(*) n FROM report_locations WHERE report_id=?").get(id).n,0);
});

test("matching and duplicate checks recognize only the alternative location in common", async () => {
  const {api, student} = await setup();
  const finder=await login(api,"rival");
  const lost=await api("lost-reports",student,"POST",{...item,alternatives:[{location_id:3}]},201);
  const duplicate=await api("lost-reports",student,"POST",{...item,location_id:3},409);
  assert.equal(duplicate.duplicate.id,lost.id);
  const found=await api("found-items",finder,"POST",{...item,title:"Blue wallet",location_id:3},201);
  const matches=async()=> (await api("notifications",student)).items.some(n=>n.item_id===found.id && n.report_id===lost.id);
  assert.equal(await matches(),true);
  await api("lost-reports/"+lost.id,student,"PATCH",{alternatives:[]});
  assert.equal(await matches(),false);
});

test("failed audit leaves both the report and its original locations intact", async () => {
  const {db, api, student} = await setup();
  const {id}=await api("lost-reports",student,"POST",{...item,alternatives:[{location_id:2}]},201);
  db.exec("CREATE TRIGGER stop_log BEFORE INSERT ON audit_logs BEGIN SELECT RAISE(ABORT,'simulated failure');END");
  const path="lost-reports/"+id;
  await api(path,student,"PATCH",{title:"Changed",alternatives:[{location_id:3}]},500);
  const row=await api(path,student);
  assert.equal(row.title,item.title);
  assert.deepEqual(row.alternatives.map(p=>p.location_id),[2]);
});

const photo = "data:image/jpeg;base64," + Buffer.from([255,216,255,...Array(80).fill(1),255,217]).toString("base64");
test("signing out ends only the current session", async () => {
  const { api, student } = await setup();
  const other = await login(api, "student");
  await api("auth/logout", student, "POST");
  await api("claims", student, "GET", null, 401);
  await api("claims", other);
  const fresh = memory();
  migrate(fresh.db, migrations);
  const restarted = apiFor(fresh.d1);
  await restarted("lookups", student, "GET", null, 401);
  assert.equal((await login(restarted, "student")).user.name, "Mina Chen");
  assert.equal((await restarted("found-items", await login(restarted, "student"))).length, 7);
});
test("an open in-person check blocks approval until staff confirm it", async () => {
  const { api, student, staff } = await setup();
  const { id } = await api("claims", student, "POST", { item_id: 24, evidence: "Tag inside" }, 201);
  const path = "claims/" + id;
  const rev = async () => (await api(path, staff)).revision;
  await api(path + "/request", staff, "POST", { mode: "in_person", question: "Bring your ID", revision: await rev() });
  await api(path + "/decision", staff, "POST", { decision: "Approved", revision: await rev() }, 409);
  await api(path + "/decision", staff, "POST", { decision: "Approved", revision: await rev(), in_person_confirmed: true });
});
test("a matching failure keeps the saved listing and its photo", async () => {
  const { d1, db } = memory(); migrate(db, migrations);
  const store = new Map();
  const bucket = { put: async (k, v) => void store.set(k, v), delete: async (k) => void store.delete(k), get: async (k) => store.has(k) ? { body: store.get(k) } : null };
  const call = async (path, token, method = "GET", data) => {
    const r = await handleDesk(new Request("http://localhost/api/" + path, { method, headers: token ? { Authorization: "Bearer " + token } : {}, body: data ? JSON.stringify(data) : undefined }), d1, bucket, true);
    return { status: r.status, body: await r.json() };
  };
  await call("lookups");
  const { token } = (await call("auth/login", null, "POST", { email: "student@demo.test", password: "Campus2026!" })).body;
  await call("lost-reports", token, "POST", { title: "Black headphone case", details: "Lost case", date: new Date(Date.now() + 28800000 - 86400000).toISOString().slice(0, 10), category_id: db.prepare("SELECT category_id c FROM found_items WHERE id=24").get().c, location_id: 1 });
  const rival = (await call("auth/login", null, "POST", { email: "rival@demo.test", password: "Campus2026!" })).body.token;
  db.exec("CREATE TRIGGER t BEFORE INSERT ON match_notifications BEGIN SELECT RAISE(ABORT,'x'); END");
  const made = await call("found-items", rival, "POST", { title: "Black headphone case", details: "Zipped case", date: new Date(Date.now() + 28800000).toISOString().slice(0, 10), category_id: db.prepare("SELECT category_id c FROM found_items WHERE id=24").get().c, location_id: 1, image: photo });
  assert.equal(made.status, 201);
  const key = db.prepare("SELECT image_key k FROM found_items WHERE id=?").get(made.body.id).k;
  assert.ok(store.has(key));
});
test("hotspots include reports dated today just after midnight in China", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-24T17:00:00Z") });
  const { api, staff, db } = await setup();
  const add = db.prepare("INSERT INTO lost_reports(title,details,date,category_id,location_id,owner_id) VALUES('Bag','Blue bag','2026-12-25',1,10022,?)");
  const u = db.prepare("INSERT INTO users(name,email,password_hash) VALUES('N',?,'x') RETURNING id");
  for (const n of [1, 2, 3]) add.run(u.get("n" + n + "@x.test").id);
  assert.equal((await api("spatial-hotspots", staff)).length, 1);
});
test("a collected item is linked to the matching lost report", async () => {
  const { api, student, staff, db } = await setup();
  const f = db.prepare("SELECT date,category_id FROM found_items WHERE id=24").get();
  const r = await api("lost-reports", student, "POST", { title: "Headphone case", details: "Black case", date: f.date, category_id: f.category_id, location_id: 1 }, 201);
  const { id } = await api("claims", student, "POST", { item_id: 24, evidence: "Tag inside" }, 201);
  assert.equal((await api("lost-reports/" + r.id, student)).returned_item, null);
  await api("claims/" + id + "/decision", staff, "POST", { decision: "Approved", revision: 1 });
  await api("operations/24", staff, "PATCH", { action: "intake", revision: 1, storage_slot: "T1" });
  const code = (await api("claims/" + id, student)).pickup_code;
  await api("claims/" + id + "/pickup", staff, "POST", { pickup_code: code });
  assert.equal((await api("lost-reports/" + r.id, student)).returned_item, 24);
  await api("lost-reports/" + r.id, student, "PATCH", { details: "Black case with a zip" });
  assert.equal((await api("lost-reports/" + r.id, student)).returned_item, 24);
  assert.equal((await api("notifications", student)).items.length, 0);
});
test("claim changes without a revision are refused", async () => {
  const { api, student, staff } = await setup();
  await api("claims/1/decision", staff, "POST", { decision: "Approved" }, 400);
  const { id } = await api("claims", student, "POST", { item_id: 24, evidence: "Tag inside" }, 201);
  await api("claims/" + id, student, "PATCH", { evidence: "Other tag" }, 400);
  await api("claims/" + id, student, "DELETE", {}, 400);
});
// Two students each hold a ready pass, so a code can be tried on the wrong claim.
async function twoReadyPickups(context) {
  const { api, staff, student, db } = context;
  const rival = await login(api, "rival");
  const ready = [];
  for (const [itemId, owner] of [[24, student], [23, rival]]) {
    const { id } = await api("claims", owner, "POST", { item_id: itemId, evidence: "Tag inside" }, 201);
    await api("claims/" + id + "/decision", staff, "POST", { decision: "Approved", revision: 1 });
    await api("operations/" + itemId, staff, "PATCH", { action: "intake", revision: 1, storage_slot: "P-" + itemId });
    ready.push({ id, itemId, owner, path: "claims/" + id, code: (await api("claims/" + id, owner)).pickup_code });
  }
  const handover = (id) => ({
    used: db.prepare("SELECT used_at FROM pickup_passes WHERE claim_id=?").get(id).used_at,
    receipts: db.prepare("SELECT COUNT(*) n FROM pickups WHERE claim_id=?").get(id).n,
    timeline: db.prepare("SELECT COUNT(*) n FROM claim_events WHERE claim_id=? AND event='Pickup confirmed'").get(id).n,
    audit: db.prepare("SELECT COUNT(*) n FROM audit_logs WHERE entity='Claim' AND target_id=? AND event='Pickup confirmed'").get(id).n,
  });
  return { ready, handover };
}
const untouched = { used: null, receipts: 0, timeline: 0, audit: 0 };
test("a pickup code works only for its own claim, only for staff and only when well formed", async () => {
  const context = await setup();
  const { api, staff } = context;
  const { ready: [first, second], handover } = await twoReadyPickups(context);
  await api(first.path + "/pickup", staff, "POST", { pickup_code: second.code }, 409);
  for (const pickup_code of [undefined, "", "12345", 123456789012, [first.code], "x".repeat(101)])
    await api(first.path + "/pickup", staff, "POST", { pickup_code }, 400);
  await api(first.path + "/pickup", staff, "POST", { pickup_code: "------" }, 409);
  await api(first.path + "/pickup", first.owner, "POST", { pickup_code: first.code }, 403);
  await api(first.path + "/pickup", null, "POST", { pickup_code: first.code }, 401);
  assert.deepEqual(handover(first.id), untouched);
  assert.deepEqual(handover(second.id), untouched);
  // Refused attempts must not spend either pass. Staff may type spaces and lower case.
  await api(first.path + "/pickup", staff, "POST", { pickup_code: " " + first.code.toLowerCase().replace(/(.{4})(?=.)/g, "$1 ") });
  assert.equal(handover(first.id).receipts, 1);
  await api(second.path + "/pickup", staff, "POST", { pickup_code: second.code });
});
test("overlapping handovers of one pass create one receipt, event and audit entry", async () => {
  const context = await setup();
  const { api, db, staff, admin } = context;
  const { ready: [first], handover } = await twoReadyPickups(context);
  const attempts = await Promise.allSettled(
    [staff, admin, staff].map((user) => api(first.path + "/pickup", user, "POST", { pickup_code: first.code })),
  );
  assert.equal(attempts.filter((a) => a.status === "fulfilled").length, 1);
  for (const attempt of attempts.filter((a) => a.status === "rejected"))
    assert.equal(attempt.reason.actual, 409);
  const { used, ...counts } = handover(first.id);
  assert.ok(used);
  assert.deepEqual(counts, { receipts: 1, timeline: 1, audit: 1 });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_logs WHERE event='Item returned' AND target_id=?").get(first.itemId).n, 1);
});
test("a failed handover leaves the pass unused so staff can retry", async () => {
  const context = await setup();
  const { api, db, staff } = context;
  const { ready: [first], handover } = await twoReadyPickups(context);
  db.exec("CREATE TRIGGER stop_return BEFORE INSERT ON audit_logs WHEN NEW.event='Item returned' BEGIN SELECT RAISE(ABORT,'simulated failure');END");
  await api(first.path + "/pickup", staff, "POST", { pickup_code: first.code }, 500);
  assert.deepEqual(handover(first.id), untouched);
  assert.equal((await api("operations/" + first.itemId, staff)).items[0].status, "Ready for pickup");
  db.exec("DROP TRIGGER stop_return");
  await api(first.path + "/pickup", staff, "POST", { pickup_code: first.code });
  assert.equal((await api("operations/" + first.itemId, staff)).items[0].status, "Returned");
});
test("refused inventory actions change neither the item nor its history", async () => {
  const { api, staff, db } = await setup();
  const path = "operations/24";
  const snapshot = () => ({
    ...db.prepare("SELECT intake_at,intake_by,storage_slot,assigned_staff_id,archived_at,archive_reason,inventory_revision FROM found_items WHERE id=24").get(),
    events: db.prepare("SELECT COUNT(*) n FROM audit_logs WHERE entity='Found item' AND target_id=24").get().n,
  });
  const refuse = async (body, status) => {
    const before = snapshot();
    await api(path, staff, "PATCH", body, status);
    assert.deepEqual(snapshot(), before);
  };
  assert.equal((await api(path, staff)).items[0].status, "Awaiting intake");
  await refuse({ action: "storage", revision: 1, storage_slot: "A-01" }, 409);
  await refuse({ action: "archive", revision: 1, reason: "Not collected" }, 409);
  await refuse({ action: "restore", revision: 1 }, 409);
  await refuse({ action: "intake", storage_slot: "A-01" }, 400);
  for (const storage_slot of [undefined, "   ", "x".repeat(61)])
    await refuse({ action: "intake", revision: 1, storage_slot }, 400);
  await refuse({ action: "dispose", revision: 1 }, 400);
  await api(path, staff, "PATCH", { action: "intake", revision: 1, storage_slot: "A-01" });
  // The current revision is sent, so these are refused because of the item's state.
  await refuse({ action: "intake", revision: 2, storage_slot: "A-02" }, 409);
  await refuse({ action: "restore", revision: 2 }, 409);
});
test("staff from another desk cannot read or change an inventory record", async () => {
  const { api, staff, admin } = await setup();
  await api("admin/staff/" + staff.user.id, admin, "PATCH", { active: true, desks: [2], revision: 1 });
  const other = await login(api, "operator");
  assert(!(await api("operations", other)).items.some((i) => i.id === 24));
  await api("operations/24", other, "GET", null, 404);
  await api("operations/24", other, "PATCH", { action: "intake", revision: 1, storage_slot: "A-01" }, 404);
  const { items: [record], history } = await api("operations/24", admin);
  assert.equal(record.status, "Awaiting intake");
  assert.equal(record.inventory_revision, 1);
  assert.deepEqual(history, []);
});
test("a returned item is locked and keeps its storage record", async () => {
  const context = await setup();
  const { api, staff } = context;
  const { ready: [first] } = await twoReadyPickups(context);
  const path = "operations/" + first.itemId;
  const { items: [reserved] } = await api(path, staff);
  assert.equal(reserved.status, "Ready for pickup");
  await api(path, staff, "PATCH", { action: "archive", revision: reserved.inventory_revision, reason: "Reserved item" }, 409);
  await api(first.path + "/pickup", staff, "POST", { pickup_code: first.code });
  const returned = await api(path, staff);
  assert.equal(returned.items[0].status, "Returned");
  const revision = returned.items[0].inventory_revision;
  for (const change of [
    { action: "intake", storage_slot: "Z-9" },
    { action: "storage", storage_slot: "Z-9" },
    { action: "archive", reason: "Already returned" },
    { action: "restore" },
  ])
    await api(path, staff, "PATCH", { ...change, revision }, 409);
  const after = await api(path, staff);
  assert.equal(after.items[0].storage_slot, "P-" + first.itemId);
  assert.deepEqual(after.history, returned.history);
  assert.deepEqual(after.history.map((e) => e.event), ["Item returned", "Item received"]);
});
