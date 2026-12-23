import { check } from "./rules.js";

export async function readImage(db, bucket, key, user) {
  const found = await db
    .prepare("SELECT id FROM found_items WHERE image_key=?")
    .bind(key)
    .first();
  if (!found) {
    const owned = await db
      .prepare("SELECT id FROM lost_reports WHERE image_key=? AND owner_id=?")
      .bind(key, user.id)
      .first();
    check(owned, 404, "Photo not found.");
  }
  const file = await bucket.get(key);
  check(file, 404, "Photo not found.");
  return new Response(file.body, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function discard(bucket, key) {
  try {
    await bucket.delete(key);
  } catch {
    console.error("Photo cleanup failed.");
  }
}

// Store each revision separately. A failed database write cannot overwrite
// an existing image, and a discarded object can no longer be requested by key.
export async function saveImage(bucket, data, prior, write) {
  if (data === undefined) return write(prior);
  let key = null;
  if (data !== null) {
    const prefix = "data:image/jpeg;base64,";
    check(
      typeof data === "string" &&
        data.startsWith(prefix) &&
        data.length < 1450000,
      400,
      "Choose a smaller photo.",
    );
    let bytes;
    try {
      bytes = Uint8Array.from(atob(data.slice(prefix.length)), (c) =>
        c.charCodeAt(0),
      );
    } catch {
      check(false, 400, "This image could not be read.");
    }
    check(
      bytes.length > 64 &&
        bytes[0] === 255 &&
        bytes[1] === 216 &&
        bytes[2] === 255 &&
        bytes.at(-2) === 255 &&
        bytes.at(-1) === 217,
      400,
      "Choose a valid photo.",
    );
    key = crypto.randomUUID();
    await bucket.put(key, bytes, {
      httpMetadata: { contentType: "image/jpeg" },
    });
  }
  let result;
  try {
    result = await write(key);
  } catch (error) {
    if (key) await discard(bucket, key);
    throw error;
  }
  if (prior) await discard(bucket, prior);
  return result;
}
