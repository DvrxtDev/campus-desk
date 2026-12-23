import { passwordHash } from "./login.js";
const categories = [
      "Electronics",
      "Drinkware",
      "Keys",
      "Accessories",
      "Stationery",
      "Other",
    ];
const locations = [
      ["Lingjiang", "C201"],
      ["Lingjiang", "C202"],
      ["Library", "Main hall"],
      ["Cafeteria", "East entrance"],
      ["Sports centre", "Lobby"],
      ["Teaching block", "A101"],
    ];
const items = [
      [
        "Yellow notebook",
        "Stationery",
        "A101",
        "Hardcover notebook with an elastic strap.",
      ],
      [
        "Round glasses",
        "Accessories",
        "Lobby",
        "Tortoiseshell frame with clear lenses.",
      ],
      [
        "Leather wallet",
        "Accessories",
        "Main hall",
        "Brown folding wallet found near the reading area.",
      ],
      [
        "Green umbrella",
        "Accessories",
        "East entrance",
        "Compact folding umbrella with a sleeve.",
      ],
      ["Keys with red strap", "Keys", "C202", "A set of keys on a red cord."],
      [
        "Blue water bottle",
        "Drinkware",
        "Main hall",
        "Metal bottle with a loop lid.",
      ],
      [
        "Black headphone case",
        "Electronics",
        "C201",
        "A zipped hard case found by a window in the study room.",
      ],
    ];

export async function seed(db) {
  if (await db.prepare("SELECT 1 FROM users WHERE id=1").first()) return;
  const hash = await passwordHash("Campus2026!");
  const statements = [];
  // The student account is the final marker in this atomic batch. Concurrent
  // first requests skip every insert if another batch has already completed.
  function insert(table, columns, values) {
    const params = values.map(() => "?").join(",");
    statements.push(db.prepare(
      `INSERT INTO ${table} (${columns}) SELECT ${params}
       WHERE NOT EXISTS (SELECT 1 FROM users WHERE id=1)`
    ).bind(...values));
  }
  const account = (key,name,login,role) =>
    insert("users","id,name,email,password_hash,role",[key,name,login+"@demo.test",hash,role]);
  account(2,"Leo Xu","rival","student");
  account(3,"Alex Lin","desk","admin");
  categories.forEach((name,i) => insert("categories","id,name",[i+1,name]));
  locations.forEach((entry,i) => insert("locations","id,building,room",[i+1,...entry]));
  items.forEach(([title,category,room,details],i) => {
    const photo = items.length - 1 - i;
    const date = new Date(Date.now()+28800000-photo*86400000).toISOString().slice(0,10);
    insert("found_items","id,reporter_id,title,details,date,category_id,location_id,photo",
      [18+i,3,title,details,date,categories.indexOf(category)+1,locations.findIndex(l=>l[1]===room)+1,photo]);
  });
  insert("claims","id,item_id,claimant_id,evidence",[1,24,2,"Black shell with a zipper."]);
  account(1,"Mina Chen","student","student");
  await db.batch(statements);
}

// The private course demo retains Alex's existing administrative login.
// Only a newly inserted employee or the original demo administrator is provisioned.
export async function ensureDesks(db){
 if(await db.prepare("SELECT 1 FROM staff_profiles WHERE user_id=3 AND permission='admin'").first())return;
 const hash=await passwordHash("Campus2026!");
 await db.batch([
  db.prepare("INSERT OR IGNORE INTO collection_desks(id,name,campus) VALUES(1,'Main campus',0),(2,'Jinniuhu',1)"),
  db.prepare("INSERT OR IGNORE INTO users(name,email,password_hash,role) VALUES('Wei Zhang','operator@demo.test',?,'admin')").bind(hash),
  db.prepare("INSERT OR IGNORE INTO staff_profiles(user_id,permission) SELECT id,'staff' FROM users WHERE email='operator@demo.test' AND role='admin' AND NOT EXISTS(SELECT 1 FROM staff_profiles WHERE user_id=3)"),
  db.prepare("INSERT OR IGNORE INTO staff_desk_assignments(user_id,desk_id) SELECT u.id,1 FROM users u JOIN staff_profiles p ON u.id=p.user_id WHERE u.email='operator@demo.test' AND p.permission='staff' AND NOT EXISTS(SELECT 1 FROM staff_profiles WHERE user_id=3)"),
  db.prepare("INSERT OR IGNORE INTO staff_profiles(user_id,permission) SELECT id,'admin' FROM users WHERE id=3 AND role='admin' AND email='desk@demo.test'")
 ]);
}
