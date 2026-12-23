import bcrypt from "bcryptjs";

const encoder = new TextEncoder();
const encode = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const BCRYPT_COST = 10;
const BCRYPT_FORMAT = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const LEGACY_FORMAT = /^[A-Za-z0-9+/]{43}=\.[A-Za-z0-9+/]{43}=$/;
// Valid bcrypt hash used only to avoid a shortcut for unknown accounts.
const DUMMY_HASH = "$2b$10$bwVSv5rFCJ7UL9H8olA4..0AkEWVIQ6ZHGThheKpa9K0pnCrwZLq.";

export async function passwordHash(password) {
  if (typeof password !== "string" || encoder.encode(password).length > 72)
    throw new TypeError("Password exceeds bcrypt's 72-byte limit.");
  return bcrypt.hash(password, BCRYPT_COST);
}

export const isBcryptHash = (hash) => typeof hash === "string" && BCRYPT_FORMAT.test(hash);

async function legacyHash(password, salt) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations: 100000,
  }, key, 256);
  return salt + "." + encode(bits);
}

export async function verifyPassword(password, stored) {
  if (typeof password !== "string" || encoder.encode(password).length > 72) return false;
  if (isBcryptHash(stored)) return bcrypt.compare(password, stored);
  if (typeof stored !== "string" || !LEGACY_FORMAT.test(stored)) {
    await bcrypt.compare(password, DUMMY_HASH);
    return false;
  }
  // Legacy accounts are upgraded only after successful authentication.
  const actual = await legacyHash(password, stored.split(".")[0]);
  let diff = actual.length ^ stored.length;
  for (let i = 0; i < stored.length; i++) diff |= actual.charCodeAt(i) ^ stored.charCodeAt(i);
  return diff === 0;
}
