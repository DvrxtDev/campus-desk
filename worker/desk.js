import { campusDirectory } from "./locations.js";
import { readImage } from "./images.js";
import { check, id } from "./rules.js";
import { management } from "./management.js";
import { seed, ensureDesks } from "./seed.js";
import { signIn, currentUser } from "./login.js";
import { digestToken, sessionToken } from "./tokens.js";
import { items } from "./items.js";
import { claims } from "./claims.js";
import { notifications } from "./match-notifications.js";
import { operations } from "./operations.js";
import { hotspots } from "./spatial.js";

const json = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
async function route(request, db, bucket, preview = false) {
  const { pathname, searchParams } = new URL(request.url);
  const path = pathname.slice(5);
  const method = request.method;
  let body = {};
  if (request.body) {
    const text = await request.text();
    check(text.length <= 1500000, 413, "Request too large.");
    if (text) body = JSON.parse(text);
    check(
      body && typeof body === "object" && !Array.isArray(body),
      400,
      "Invalid request.",
    );
  }
  if (path === "info" && method === "GET") return json({ demo: true });
  if (method === "POST" && ["auth/login", "auth/register"].includes(path)) {
    await seed(db);
    await ensureDesks(db);
    const register = path === "auth/register";
    return json(await signIn(db, body, register), register ? 201 : 200);
  }
  // The private Site identity can browse the shared catalog. Personal data,
  // claims and every write require the application's role-specific session.
  const visitor =
    method === "GET" &&
    !request.headers.has("X-Desk-Session") &&
    !request.headers.has("Authorization") &&
    (preview || request.headers.has("oai-authenticated-user-id")) &&
    /^(lookups|found-items(\/\d+)?|images\/[a-f0-9-]+)$/.test(path);
  if (visitor && path === "lookups") await seed(db);
  if (path === "lookups") await ensureDesks(db);
  const user = visitor
    ? { id: 0, role: "visitor" }
    : await currentUser(db, request);
  if (method === "GET" && /^images\/[a-f0-9-]+$/.test(path))
    return readImage(db, bucket, path.slice(7), user);
  if (path === "auth/logout" && method === "POST") {
    await db
      .prepare("DELETE FROM sessions WHERE digest=?")
      .bind(await digestToken(sessionToken(request)))
      .run();
    return json({ ok: true });
  }
  if (path === "lookups" && method === "GET") {
    const locations = await campusDirectory(db);
    const [categories] = await db.batch([
      db.prepare("SELECT * FROM categories ORDER BY name"),
    ]);
    return json({
      categories: categories.results,
      locations,
    });
  }
  if (path.startsWith("admin/"))
    return json(
      await management(db, user, method, path, body, searchParams),
      method === "POST" ? 201 : 200,
    );
  if (path === "spatial-hotspots" && method === "GET")
    return json(await hotspots(db, user));
  const operation = /^operations(?:\/(\d+))?$/.exec(path);
  if (operation)
    return json(await operations(db, user, method, operation[1] ? id(operation[1]) : null, body));
  const inbox = /^notifications(?:\/(\d+))?$/.exec(path);
  if (inbox)
    return json(await notifications(db, user, method, inbox[1] || null));
  const match =
    /^(lost-reports|found-items|claims)(?:\/(\d+)(?:\/(decision|request|pickup|renew-pass))?)?$/.exec(
      path,
    );
  check(match, 404, "Route not found.");
  const [, resource, rawId, action] = match;
  const key = rawId ? id(rawId) : null;
  check(!action || resource === "claims", 404, "Route not found.");
  const result =
    resource === "claims"
      ? await claims(db, user, method, key, action, body)
      : await items(
          db,
          user,
          resource === "lost-reports",
          method,
          key,
          searchParams,
          body,
          bucket,
        );
  return json(result, method === "POST" && !key ? 201 : 200);
}

export async function handleDesk(request, db, bucket, preview = false) {
  try {
    return await route(request, db, bucket, preview);
  } catch (error) {
    if (error.status)
      return json(
        {
          error: error.message,
          ...(error.code ? { code: error.code } : {}),
          ...(error.duplicate ? { duplicate: error.duplicate } : {}),
        },
        error.status,
      );
    if (error instanceof SyntaxError)
      return json({ error: "Invalid JSON." }, 400);
    if (error.message.includes("UNIQUE constraint")) {
      return json(
        {
          error: error.message.includes("users.email")
            ? "Email already registered."
            : "A matching record already exists.",
        },
        409,
      );
    }
    if (error.message.includes("FOREIGN KEY constraint"))
      return json({ error: "Choose a listed category and location." }, 400);
    console.error(error.message);
    return json(
      { error: "Could not complete the request. Please retry." },
      500,
    );
  }
}
