import { clean, check } from "./rules.js";

import { passwordHash, verifyPassword, isBcryptHash } from "./passwords.js";
import { issueToken, verifyToken, digestToken, sessionToken } from "./tokens.js";

export { passwordHash };
const encoder = new TextEncoder();

const account = `SELECT u.id,u.name,u.email,CASE WHEN u.role='student' THEN 'student' ELSE p.permission END role
FROM users u LEFT JOIN staff_profiles p ON u.id=p.user_id`;
const active = "(u.role='student' OR (p.active=1 AND u.role='admin'))";
async function withDesks(db, user) {
  if (user.role !== "staff") return user;
  const { results } = await db
    .prepare(
      "SELECT desk_id FROM staff_desk_assignments WHERE user_id=? ORDER BY desk_id",
    )
    .bind(user.id)
    .all();
  return { ...user, desks: results.map((r) => r.desk_id) };
}
export async function signIn(db, body, register) {
  const email = clean(body.email, "Email", 5, 200).toLowerCase();
  const { password } = body;
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 400, "Enter a valid email.");
  check(
    typeof password === "string" &&
      password.length >= 8 &&
      encoder.encode(password).length <= 72,
    400,
    "Use at least 8 characters and up to 72 bytes for your password.",
  );
  if (register) {
    const name = clean(body.name, "Name", 2, 60);
    await db.prepare("INSERT INTO users(email,name,password_hash) VALUES(?,?,?)")
      .bind(email, name, await passwordHash(password)).run();
  } else {
    const record = await db
      .prepare("SELECT id,password_hash FROM users WHERE email=?")
      .bind(email).first();
    check(await verifyPassword(password, record?.password_hash), 401,
      "Check your email and password.");
    if (!isBcryptHash(record.password_hash)) {
      // Preserve existing accounts, including demo and staff accounts.
      // Conditional update avoids overwriting a concurrent password change.
      const hash = await passwordHash(password);
      await db.prepare("UPDATE users SET password_hash=? WHERE id=? AND password_hash=?")
        .bind(hash, record.id, record.password_hash).run();
    }
  }
  const user = await db.prepare(account + " WHERE u.email=? AND " + active).bind(email).first();
  check(user, 403, "Account inactive. Contact the desk administrator.");
  const {token, expires} = await issueToken(db, user.id);
  const hashedToken = await digestToken(token);
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires<=?").bind(Date.now()),
    db.prepare(
      `INSERT INTO sessions(digest,user_id,expires) SELECT ?,u.id,? FROM users u LEFT JOIN staff_profiles p ON p.user_id=u.id WHERE u.id=? AND ${active}`,
    ).bind(hashedToken, expires, user.id),
  ]);
  // Re-check the account after issuing the revocable session.
  const session = await db.prepare("SELECT user_id FROM sessions WHERE digest=?").bind(hashedToken).first();
  check(session, 403, "Account inactive. Contact the desk administrator.");
  return { token, user: await withDesks(db, user) };
}

export async function currentUser(db, request) {
  const token = sessionToken(request);
  const userId = await verifyToken(db, token);
  check(userId, 401, "Please sign in again.");
  const user = await db
    .prepare(
      account +
        " JOIN sessions s ON u.id=s.user_id WHERE s.digest=? AND s.expires>? AND u.id=? AND " +
        active,
    )
    .bind(await digestToken(token), Date.now(), userId)
    .first();
  check(user, 401, "Please sign in again.");
  return withDesks(db, user);
}
