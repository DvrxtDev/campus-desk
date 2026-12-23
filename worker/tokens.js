import { SignJWT, jwtVerify, base64url } from "jose";

const issuer = "t13-campus-desk";
const audience = "t13-campus-desk-api";
const ttl = 8 * 60 * 60;
const encoder = new TextEncoder();
export const digestToken = async (value) =>
  base64url.encode(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));

// A deployment-local, randomly generated 256-bit key, stored only in the
// private D1 database. INSERT OR IGNORE is safe across simultaneous first requests.
// Never expose this table through a route, export or client bundle.
async function signingKey(db) {
  let row = await db.prepare("SELECT secret FROM auth_signing_keys WHERE id=1").first();
  if (!row) {
    const secret = base64url.encode(crypto.getRandomValues(new Uint8Array(32)));
    await db.prepare("INSERT OR IGNORE INTO auth_signing_keys(id,secret) VALUES(1,?)").bind(secret).run();
    row = await db.prepare("SELECT secret FROM auth_signing_keys WHERE id=1").first();
  }
  return base64url.decode(row.secret);
}

export async function issueToken(db, userId) {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + ttl;
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(issuer).setAudience(audience).setSubject(String(userId))
    .setJti(crypto.randomUUID()).setIssuedAt(now).setExpirationTime(exp)
    .sign(await signingKey(db));
  return { token, expires: exp * 1000 };
}

export async function verifyToken(db, token) {
  if (typeof token !== "string" || token.length > 2048 || token.split(".").length !== 3) return null;
  try {
    const { payload } = await jwtVerify(token, await signingKey(db), {
      issuer, audience, algorithms: ["HS256"], typ: "JWT",
      requiredClaims: ["sub", "iat", "exp", "jti"],
      maxTokenAge: ttl,
    });
    if (typeof payload.sub !== "string" || !/^[1-9]\d*$/.test(payload.sub)) return null;
    const userId = Number(payload.sub);
    return Number.isSafeInteger(userId) ? userId : null;
  } catch {
    return null;
  }
}

export function sessionToken(request) {
  const auth = request.headers.get("Authorization");
  return auth === null ? request.headers.get("X-Desk-Session") :
    /^Bearer ([^\s]+)$/i.exec(auth)?.[1] ?? null;
}
