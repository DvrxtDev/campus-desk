import { sql } from "drizzle-orm";
import {
  sqliteTable,
  primaryKey,
  integer,
  text,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/sqlite-core";

const key = () => integer("id").primaryKey({ autoIncrement: true });
const timestamp = sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;
export const users = sqliteTable(
  "users",
  {
    id: key(),
    name: text("name").notNull(),
    email: text("email").unique().notNull(),
    role: text("role").notNull().default("student"),
    hash: text("password_hash").notNull(),
  },
  (t) => [check("role", sql`${t.role} IN ('student','admin')`)],
);

const userRef = (name: string) =>
  integer(name)
    .references(() => users.id)
    .notNull();
export const sessions = sqliteTable("sessions", {
  digest: text("digest").primaryKey(),
  user: userRef("user_id"),
  expires: integer("expires").notNull(),
});
// Server-only signing material; never included in item or account responses.
export const authSigningKeys = sqliteTable("auth_signing_keys", {
  id: integer("id").primaryKey(),
  secret: text("secret").notNull(),
}, (t) => [check("one_signing_key", sql`${t.id} = 1`)]);
export const categories = sqliteTable("categories", {
  id: key(),
  name: text("name").notNull().unique(),
});
export const locations = sqliteTable(
  "locations",
  {
    id: key(),
    building: text("building").notNull(),
    room: text("room").notNull(),
  },
  (t) => [uniqueIndex("location").on(t.building, t.room)],
);
const common = () => ({
  id: key(),
  image: text("image_key"),
  title: text("title").notNull(),
  details: text("details").notNull(),
  date: text("date").notNull(),
  eventTime: text("event_time"),
  category: integer("category_id")
    .notNull()
    .references(() => categories.id),
  locationNote: text("location_note"),
  pinX: integer("pin_x"),
  pinY: integer("pin_y"),
  location: integer("location_id")
    .notNull()
    .references(() => locations.id),
});
export const lost = sqliteTable("lost_reports", {
  noticedAt: text("noticed_at"),
  ...common(),
  owner: userRef("owner_id"),
  recovered: text("recovered_at"),
});
// lost_reports.location_id is the required primary location. Each optional
// location belongs to exactly one report slot, independent of map coordinates.
export const reportLocations = sqliteTable(
  "report_locations",
  {
    report: integer("report_id").notNull().references(() => lost.id, { onDelete: "cascade" }),
    location: integer("location_id").notNull().references(() => locations.id),
    position: integer("position").notNull(),
    pinX: integer("pin_x"),
    pinY: integer("pin_y"),
  },
  (t) => [
    primaryKey({ columns: [t.report, t.location] }),
    uniqueIndex("report_location_position").on(t.report, t.position),
    index("report_location_lookup").on(t.location, t.report),
    check("alternative_slot", sql`${t.position} IN (1, 2)`),
    check("alternative_pin", sql`(${t.pinX} IS NULL) = (${t.pinY} IS NULL)`),
  ],
);
export const found = sqliteTable("found_items", {
  desk: integer("desk_id").references(() => desks.id),
  intakeAt: text("intake_at"),
  intakeBy: integer("intake_by").references(() => users.id),
  storage: text("storage_slot"),
  assignedStaff: integer("assigned_staff_id").references(() => users.id),
  archivedAt: text("archived_at"),
  archiveReason: text("archive_reason"),
  inventoryRevision: integer("inventory_revision").notNull().default(1),
  ...common(),
  reporter: userRef("reporter_id"),
  photo: integer("photo"),
});
export const notifications = sqliteTable(
  "match_notifications",
  {
    id: key(),
    user: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    report: integer("report_id")
      .notNull()
      .references(() => lost.id, { onDelete: "cascade" }),
    item: integer("item_id")
      .notNull()
      .references(() => found.id, { onDelete: "cascade" }),
    readAt: text("read_at"),
    created: text("created_at").notNull().default(timestamp),
  },
  (t) => [
    uniqueIndex("notification_match").on(t.report, t.item),
    index("notification_inbox").on(t.user, t.readAt, t.created),
  ],
);
export const claims = sqliteTable(
  "claims",
  {
    id: key(),
    item: integer("item_id")
      .notNull()
      .references(() => found.id),
    claimant: userRef("claimant_id"),
    evidence: text("evidence").notNull(),
    verification: text("verification_state").notNull().default("Submitted"),
    proofRequest: text("proof_request"),
    proofResponse: text("proof_response"),
    inPerson: integer("in_person_required").notNull().default(0),
    revision: integer("revision").notNull().default(1),
    decision: text("decision").notNull().default("Pending"),
    reviewer: integer("reviewer_id").references(() => users.id),
    decided: text("decided_at"),
    created: text("created_at").notNull().default(timestamp),
  },
  (t) => [
    index("claim_item").on(t.item),
    uniqueIndex("approved_item")
      .on(t.item)
      .where(sql`decision='Approved'`),
    uniqueIndex("pending_claim")
      .on(t.item, t.claimant)
      .where(sql`decision='Pending'`),
    check("valid_evidence", sql`length(trim(evidence)) > 0`),
    check(
      "valid_decision",
      sql`(decision='Pending' AND reviewer_id IS NULL AND decided_at IS NULL)
    OR (decision IN ('Approved','Rejected') AND reviewer_id IS NOT NULL AND decided_at IS NOT NULL)`,
    ),
  ],
);
export const claimEvents = sqliteTable(
  "claim_events",
  {
    id: key(),
    claim: integer("claim_id")
      .notNull()
      .references(() => claims.id, { onDelete: "cascade" }),
    actor: integer("actor_id").references(() => users.id),
    event: text("event").notNull(),
    detail: text("detail").notNull().default(""),
    created: text("created_at").notNull().default(timestamp),
  },
  (t) => [index("claim_event_timeline").on(t.claim, t.created)],
);
export const pickupPasses = sqliteTable("pickup_passes", {
  claim: integer("claim_id")
    .primaryKey()
    .references(() => claims.id, { onDelete: "cascade" }),
  code: text("code").notNull().unique(),
  expires: text("expires_at").notNull(),
  used: text("used_at"),
});
export const pickups = sqliteTable("pickups", {
  claim: integer("claim_id")
    .primaryKey()
    .references(() => claims.id),
  staff: userRef("staff_id"),
  collected: text("collected_at").notNull().default(timestamp),
});

// users.role is the original account class. A desk login needs an explicit,
// active profile before it receives either staff or administrator permissions.
export const profiles = sqliteTable(
  "staff_profiles",
  {
    user: userRef("user_id").primaryKey(),
    permission: text("permission").notNull(),
    active: integer("active").notNull().default(1),
    revision: integer("revision").notNull().default(1),
    editId: text("edit_id"),
  },
  (t) => [
    check("permission_type", sql`permission IN ('staff','admin')`),
    check("active_flag", sql`active IN (0,1)`),
  ],
);
export const desks = sqliteTable("collection_desks", {
  id: key(),
  name: text("name").notNull().unique(),
  campus: integer("campus").notNull(),
});
export const assignments = sqliteTable(
  "staff_desk_assignments",
  {
    staff: integer("user_id")
      .notNull()
      .references(() => profiles.user),
    desk: integer("desk_id")
      .notNull()
      .references(() => desks.id),
  },
  (t) => [
    uniqueIndex("staff_desk").on(t.staff, t.desk),
    index("by_desk").on(t.desk),
  ],
);
export const audit = sqliteTable(
  "audit_logs",
  {
    id: key(),
    actor: userRef("actor_id"),
    event: text("event").notNull(),
    entity: text("entity").notNull(),
    target: integer("target_id").notNull(),
    detail: text("detail").notNull().default(""),
    created: text("created_at").notNull().default(timestamp),
  },
  (t) => [index("audit_target").on(t.entity, t.target)],
);
