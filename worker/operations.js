import { check, clean, id } from "./rules.js";
import { employee, scope, deskOf, audit } from "./access.js";
import { syncMatches } from "./match-notifications.js";

const allowed = (user) => scope(user, deskOf("i"));
const returned = "EXISTS(SELECT 1 FROM claims c JOIN pickups p ON p.claim_id=c.id WHERE c.item_id=i.id)";
const activeClaim = "EXISTS(SELECT 1 FROM claims c WHERE c.item_id=i.id AND c.decision IN ('Pending','Approved'))";
const approved = "EXISTS(SELECT 1 FROM claims c WHERE c.item_id=i.id AND c.decision='Approved')";
const assigneeAllowed = (desk) => `EXISTS(SELECT 1 FROM staff_profiles sp WHERE sp.user_id=? AND sp.active=1 AND (sp.permission='admin' OR EXISTS(SELECT 1 FROM staff_desk_assignments a WHERE a.user_id=sp.user_id AND a.desk_id=${desk})))`;
const status = `CASE WHEN ${returned} THEN 'Returned' WHEN i.archived_at IS NOT NULL THEN 'Archived'
 WHEN i.intake_at IS NULL THEN 'Awaiting intake' WHEN ${approved} THEN 'Ready for pickup' ELSE 'In storage' END`;

export async function operations(db, user, method, key, body) {
  check(employee(user), 403, "Desk staff only.");
  if (method === "GET") {
    const { results: items } = await db.prepare(`SELECT i.id,i.title,i.photo,i.image_key,i.date,i.intake_at,i.storage_slot,i.assigned_staff_id,i.archive_reason,i.archived_at,i.inventory_revision,${deskOf()} AS desk_id,d.name AS desk_name,l.building,l.room,c.name AS category,${status} AS status,
      CASE WHEN i.intake_at IS NOT NULL THEN CAST(julianday('now')-julianday(i.intake_at) AS INTEGER) END AS days_held,
      CASE WHEN ${activeClaim} THEN 1 ELSE 0 END AS active_claim,
      (SELECT COUNT(*) FROM claims c WHERE c.item_id=i.id AND c.decision='Pending') AS pending_claims,
      u.name AS assigned_name
      FROM found_items i JOIN locations l ON l.id=i.location_id JOIN categories c ON c.id=i.category_id JOIN collection_desks d ON d.id=${deskOf()} LEFT JOIN users u ON u.id=i.assigned_staff_id
      WHERE ${allowed(user)} AND (? IS NULL OR i.id=?) ORDER BY i.id DESC`).bind(key,key).all();
    if (key) check(items.length,404,"Record not found.");
    const { results: desks } = await db.prepare(`SELECT d.id,d.name FROM collection_desks d WHERE ${scope(user,"d.id")} ORDER BY d.id`).all();
    const { results: staff } = await db.prepare(`SELECT u.id,u.name,d.id AS desk_id FROM users u JOIN staff_profiles sp ON sp.user_id=u.id AND sp.active=1 CROSS JOIN collection_desks d
      WHERE ${scope(user,"d.id")} AND (sp.permission='admin' OR EXISTS(SELECT 1 FROM staff_desk_assignments a WHERE a.user_id=u.id AND a.desk_id=d.id)) ORDER BY u.name`).all();
    const { results: history } = key ? await db.prepare(`SELECT a.id,a.event,a.detail,a.created_at,u.name AS actor FROM audit_logs a JOIN users u ON u.id=a.actor_id WHERE a.entity='Found item' AND a.target_id=? ORDER BY a.id DESC`).bind(key).all() : {results:[]};
    return { items, desks, staff, history };
  }
  check(method==="PATCH" && key,405,"Method not supported.");
  const current = await db.prepare(`SELECT i.*, ${deskOf()} AS current_desk, ${returned} AS returned FROM found_items i WHERE i.id=? AND ${allowed(user)}`).bind(key).first();
  check(current,404,"Record not found.");
  check(!current.returned,409,"Returned items cannot be changed.");
  const revision = id(body.revision);
  check(revision===current.inventory_revision,409,"This record changed. Refresh and try again.");
  const action=body.action;
  const liveGuard = `AND NOT ${returned}`;
  let fields, values, condition, event, detail;
  const timestamp = new Date().toISOString();
  if(action==="intake" || action==="storage") {
    check(!current.archived_at,409,"Archived items cannot be changed.");
    const slot=clean(body.storage_slot,"Storage slot",1,60);
    const assignee=body.assigned_staff_id ? id(body.assigned_staff_id) : null;
    if(assignee) check(await db.prepare("SELECT 1 WHERE "+assigneeAllowed(String(current.current_desk))).bind(assignee).first(),400,"Choose active staff assigned to this desk.");
    check(action==="intake" ? !current.intake_at : current.intake_at,409,"This record changed. Refresh and try again.");
    fields="storage_slot=?,assigned_staff_id=?";
    values=[slot,assignee];
    condition=`AND i.archived_at IS NULL AND i.intake_at IS ${action==="intake"?"NULL":"NOT NULL"} AND (? IS NULL OR ${assigneeAllowed(deskOf())})`;
    if(action==="intake"){fields+=",intake_at=?,intake_by=?";values.push(timestamp,user.id);}
    event=action==="intake"?"Item received":"Storage updated";
    detail=slot + (assignee ? " · Staff #" + assignee : " · Unassigned");
    const statement=db.prepare(`UPDATE found_items AS i SET ${fields},inventory_revision=inventory_revision+1 WHERE i.id=? AND i.inventory_revision=? AND ${allowed(user)} ${liveGuard} ${condition} RETURNING id`).bind(...values,key,revision,assignee,assignee);
    const steps=[statement,audit(db,user,event,"Found item",key,detail)];
    if(action==="intake"){
      const code=crypto.randomUUID().replaceAll("-","").slice(0,12).toUpperCase(), expiry=new Date(Date.now()+7*86400000).toISOString();
      steps.push(db.prepare(`INSERT INTO pickup_passes(claim_id,code,expires_at) SELECT id,?,? FROM claims WHERE item_id=? AND decision='Approved' AND changes()>0 ON CONFLICT(claim_id) DO UPDATE SET code=excluded.code,expires_at=excluded.expires_at,used_at=NULL`).bind(code,expiry,key));
    }
    const [changed]=await db.batch(steps);
    check(changed.results.length,409,"This record changed. Refresh and try again.");
    return changed.results[0];
  }
  check(["archive","restore"].includes(action),400,"Invalid inventory action.");
  check(current.intake_at,409,"Confirm physical intake first.");
  if(action==="archive"){
    const reason=clean(body.reason,"Archive reason",3,280);
    fields="archived_at=?,archive_reason=?"; values=[timestamp,reason];
    condition=`AND i.archived_at IS NULL AND NOT ${activeClaim}`;event="Item archived";detail=reason;
  } else {
    fields="archived_at=NULL,archive_reason=NULL";values=[];
    condition="AND i.archived_at IS NOT NULL";event="Item restored";detail="";
  }
  const [changed]=await db.batch([
    db.prepare(`UPDATE found_items AS i SET ${fields},inventory_revision=inventory_revision+1 WHERE i.id=? AND i.inventory_revision=? AND ${allowed(user)} ${liveGuard} ${condition} RETURNING id`).bind(...values,key,revision),
    audit(db,user,event,"Found item",key,detail),
  ]);
  check(changed.results.length,409,"This item has active claims or its status changed.");
  await syncMatches(db,{itemId:key});
  return changed.results[0];
}
