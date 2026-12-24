import { employee, scope, claimScope, deskOf, audit, recorded } from "./access.js";
import { check, id, evidence, clean } from "./rules.js";
import { approvalJoin, state } from "./items.js";

const conflict = "This record changed. Refresh and try again.";
const now = () => new Date().toISOString();

function pickupCode(value) {
  const raw = clean(value, "Pickup code", 6, 100).split(":").at(-1);
  return raw.replace(/[^a-z0-9]/gi, "").toUpperCase();
}

export async function claims(db, user, method, key, action, body) {
  const staff = employee(user);
  if (action) {
    check(staff, 403, "Desk staff only.");
    check(method === "POST", 404, "Route not found.");
    const target = await db.prepare(`SELECT id,item_id,decision,verification_state,revision FROM claims WHERE id=? AND ${claimScope(user)}`).bind(key).first();
    check(target, 404, "Claim unavailable at your desk.");
    if (action === "pickup") {
      const used = now();
      const code = pickupCode(body.pickup_code);
      const [pass, receipt] = await db.batch([
        db.prepare(`UPDATE pickup_passes SET used_at=? WHERE claim_id=? AND code=? AND used_at IS NULL AND expires_at>? AND EXISTS(SELECT 1 FROM claims c JOIN found_items i ON i.id=c.item_id WHERE c.id=pickup_passes.claim_id AND c.decision='Approved' AND i.intake_at IS NOT NULL AND i.archived_at IS NULL AND ${scope(user,deskOf())} AND NOT EXISTS(SELECT 1 FROM pickups p WHERE p.claim_id=c.id)) RETURNING claim_id`).bind(used, key, code, used),
        db.prepare(`INSERT INTO pickups(claim_id,staff_id,collected_at) SELECT ?,?,? WHERE changes()>0 AND NOT EXISTS(SELECT 1 FROM pickups WHERE claim_id=?) RETURNING claim_id,collected_at`).bind(key, user.id, used, key),
        db.prepare(`INSERT INTO claim_events(claim_id,actor_id,event) SELECT ?,?,'Pickup confirmed' WHERE changes()>0`).bind(key, user.id),
        audit(db, user, "Pickup confirmed", "Claim", key),
        db.prepare(`INSERT INTO audit_logs(actor_id,event,entity,target_id,detail) SELECT ?,'Item returned','Found item',item_id,'' FROM claims WHERE id=? AND changes()>0`).bind(user.id,key),
      ]);
      check(pass.results.length && receipt.results.length, 409, "Pickup pass is invalid, expired or already used.");
      return receipt.results[0];
    }
    if (action === "renew-pass") {
      const issued = now();
      const code = crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
      const expires = new Date(Date.now() + 7 * 86400000).toISOString();
      const [pass] = await db.batch([
        db.prepare(`INSERT INTO pickup_passes(claim_id,code,expires_at)
          SELECT c.id,?,? FROM claims c JOIN found_items i ON i.id=c.item_id
          WHERE c.id=? AND c.decision='Approved' AND i.intake_at IS NOT NULL
            AND i.archived_at IS NULL AND ${scope(user,deskOf())}
            AND NOT EXISTS(SELECT 1 FROM pickups p WHERE p.claim_id=c.id)
          ON CONFLICT(claim_id) DO UPDATE SET code=excluded.code,expires_at=excluded.expires_at,used_at=NULL
          WHERE pickup_passes.used_at IS NULL AND pickup_passes.expires_at<=?
          RETURNING claim_id,expires_at`).bind(code,expires,key,issued),
        db.prepare("INSERT INTO claim_events(claim_id,actor_id,event) SELECT ?,?,'Pickup pass renewed' WHERE changes()>0").bind(key,user.id),
        audit(db,user,"Pickup pass renewed","Claim",key),
      ]);
      check(pass.results.length,409,"Only an expired or missing pass for an uncollected item can be renewed.");
      return pass.results[0];
    }
    const revision = id(body.revision);
    check(revision === target.revision, 409, conflict);
    if (action === "request") {
      const mode = body.mode;
      check(["additional", "in_person"].includes(mode), 400, "Choose a valid verification request.");
      const question = clean(body.question, "Verification request", 3, 280);
      const stateName = mode === "in_person" ? "In-person check" : "More proof requested";
      const result = await recorded(
        db,
        db.prepare(`UPDATE claims SET verification_state=?,proof_request=?,proof_response=NULL,in_person_required=?,revision=revision+1 WHERE id=? AND revision=? AND decision='Pending' AND ${claimScope(user)} RETURNING id`).bind(stateName, question, Number(mode === "in_person"), key, revision),
        db.prepare(`INSERT INTO claim_events(claim_id,actor_id,event,detail) SELECT ?,?,?,? WHERE changes()>0`).bind(key, user.id, stateName, question),
        audit(db, user, stateName, "Claim", key),
      );
      check(result, 409, conflict);
      return result;
    }
    check(action === "decision", 404, "Route not found.");
    const { decision } = body;
    check(["Approved", "Rejected"].includes(decision), 400, "Invalid decision.");
    check(
      decision !== "Approved" ||
        target.verification_state !== "In-person check" ||
        body.in_person_confirmed === true,
      409,
      "Complete the in-person check before approving.",
    );
    const decided = now();
    const changes = [
      db.prepare(`UPDATE claims SET decision=?,reviewer_id=?,decided_at=?,verification_state=?,revision=revision+1 WHERE id=? AND revision=? AND decision='Pending' AND ${claimScope(user)} RETURNING id,decision`).bind(decision, user.id, decided, decision === "Approved" ? "Verified" : "Rejected", key, revision),
      db.prepare(`INSERT INTO claim_events(claim_id,actor_id,event) SELECT ?,?,? WHERE changes()>0`).bind(key, user.id, "Claim " + decision.toLowerCase()),
      audit(db, user, "Claim " + decision.toLowerCase(), "Claim", key),
    ];
    if (decision === "Approved") {
      const code = crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
      const expires = new Date(Date.now() + 7 * 86400000).toISOString();
      changes.push(
        db.prepare(`INSERT INTO pickup_passes(claim_id,code,expires_at) SELECT id,?,? FROM claims WHERE id=? AND decision='Approved' AND decided_at=? ON CONFLICT(claim_id) DO UPDATE SET code=excluded.code,expires_at=excluded.expires_at,used_at=NULL`).bind(code, expires, key, decided),
        db.prepare(`INSERT INTO claim_events(claim_id,actor_id,event,detail) SELECT id,?,'Claim rejected',? FROM claims WHERE decision='Pending' AND item_id=(SELECT item_id FROM claims WHERE id=? AND decision='Approved' AND decided_at=?) AND ${claimScope(user)}`).bind(user.id, "Competing approved claim #" + key, key, decided),
        db.prepare(`INSERT INTO audit_logs(actor_id,event,entity,target_id,detail) SELECT ?,'Competing claim rejected','Claim',id,? FROM claims WHERE decision='Pending' AND item_id=(SELECT item_id FROM claims WHERE id=? AND decision='Approved' AND decided_at=?) AND ${claimScope(user)}`).bind(user.id, "Approved claim #" + key, key, decided),
        db.prepare(`UPDATE claims SET decision='Rejected',reviewer_id=?,decided_at=?,verification_state='Rejected',revision=revision+1 WHERE decision='Pending' AND item_id=(SELECT item_id FROM claims WHERE id=? AND decision='Approved' AND decided_at=?) AND ${claimScope(user)}`).bind(user.id, decided, key, decided),
      );
    }
    const [result] = await db.batch(changes);
    check(result.results.length, 409, conflict);
    return result.results[0];
  }

  if (method === "GET") {
    const names = staff ? ",u.name AS claimant,u.email AS email,s.name AS staff,r.name AS reviewer" : "";
    const { results } = await db.prepare(`SELECT c.id,c.item_id,c.evidence,c.proof_request,c.proof_response,c.verification_state,c.in_person_required,c.revision,c.created_at,c.decision,c.decided_at,p.collected_at,cat.name AS category,pass.expires_at,pass.used_at,CASE WHEN pass.expires_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') THEN 1 ELSE 0 END AS pass_expired,CASE WHEN c.claimant_id=? THEN pass.code END AS pickup_code,(SELECT name FROM collection_desks d WHERE d.id=${deskOf()}) AS desk_name,i.title,i.photo,i.image_key,i.location_id,i.location_note,i.pin_x,i.pin_y,${state},l.building,l.room${names} FROM claims c JOIN found_items i ON i.id=c.item_id JOIN locations l ON l.id=i.location_id JOIN categories cat ON cat.id=i.category_id JOIN users u ON u.id=c.claimant_id LEFT JOIN pickups p ON p.claim_id=c.id LEFT JOIN pickup_passes pass ON pass.claim_id=c.id LEFT JOIN users s ON s.id=p.staff_id LEFT JOIN users r ON r.id=c.reviewer_id ${approvalJoin} WHERE ${staff ? scope(user, deskOf()) : "c.claimant_id=?"} AND (? IS NULL OR c.id=?) ORDER BY c.id DESC`).bind(user.id, ...(staff ? [] : [user.id]), key, key).all();
    if (key) check(results.length, 404, "Record not found.");
    if (results.length) {
      // An approved claim is not physically collectible until staff receive the item.
      for (const claim of results) {
        if (claim.status === "Awaiting intake") claim.pickup_code = null;
      }
      const { results: events } = await db.prepare(`SELECT e.claim_id,e.event,e.detail,e.created_at${staff ? ",u.name AS actor" : ""} FROM claim_events e LEFT JOIN users u ON u.id=e.actor_id WHERE e.claim_id IN (SELECT value FROM json_each(?)) ORDER BY e.created_at,e.id`).bind(JSON.stringify(results.map((claim) => claim.id))).all();
      for (const claim of results) claim.timeline = events.filter((entry) => entry.claim_id === claim.id);
    }
    return key ? results[0] : results;
  }

  check(!staff, 403, "Student access only.");
  if (method === "POST" && !key) {
    const item = id(body.item_id);
    const proof = evidence(body.evidence);
    const record = await db.prepare("SELECT reporter_id FROM found_items WHERE id=?").bind(item).first();
    check(record, 404, "Record not found.");
    check(record.reporter_id !== user.id, 403, "You cannot claim your own listing.");
    const result = await recorded(
      db,
      db.prepare(`INSERT INTO claims(item_id,claimant_id,evidence) SELECT id,?,? FROM found_items WHERE id=? AND reporter_id<>? AND archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM claims WHERE item_id=? AND decision='Approved') RETURNING id`).bind(user.id, proof, item, user.id, item),
      audit(db, user, "Claim submitted", "Claim", null),
      db.prepare("INSERT INTO claim_events(claim_id,actor_id,event) SELECT target_id,?,'Claim submitted' FROM audit_logs WHERE id=last_insert_rowid() AND changes()>0").bind(user.id),
    );
    check(result, 409, "This item is closed.");
    return result;
  }

  check(key && ["PATCH", "DELETE"].includes(method), 404, "Route not found.");
  const old = await db.prepare("SELECT claimant_id,verification_state,revision FROM claims WHERE id=?").bind(key).first();
  check(old, 404, "Record not found.");
  check(old.claimant_id === user.id, 403, "Private claim.");
  const revision = id(body.revision);
  check(revision === old.revision, 409, conflict);
  const guard = " WHERE id=? AND claimant_id=? AND revision=? AND decision='Pending' RETURNING id";
  let statement;
  let eventName;
  if (method === "DELETE") {
    statement = db.prepare("DELETE FROM claims" + guard).bind(key, user.id, revision);
    eventName = "Claim withdrawn";
  } else if (old.verification_state === "More proof requested") {
    statement = db.prepare("UPDATE claims SET proof_response=?,verification_state='Resubmitted',revision=revision+1" + guard).bind(evidence(body.proof_response), key, user.id, revision);
    eventName = "Additional proof submitted";
  } else {
    statement = db.prepare("UPDATE claims SET evidence=?,revision=revision+1" + guard).bind(evidence(body.evidence), key, user.id, revision);
    eventName = "Evidence updated";
  }
  const steps = method === "DELETE" ? [] : [db.prepare("INSERT INTO claim_events(claim_id,actor_id,event) SELECT ?,?,? WHERE changes()>0").bind(key,user.id,eventName)];
  const result = await recorded(db, statement, ...steps, audit(db, user, eventName, "Claim", key));
  check(result, 409, conflict);
  return result;
}
