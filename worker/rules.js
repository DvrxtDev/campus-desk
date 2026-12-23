export function check(condition, status, message) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
export function id(value) {
  check(
    !Array.isArray(value) &&
      /^[1-9]\d*$/.test(String(value)) &&
      Number(value) <= 2147483647,
    400,
    "Invalid record ID.",
  );
  return Number(value);
}
export function clean(value, label, min = 1, max = 800) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  check(
    trimmed.length >= min && trimmed.length <= max && !trimmed.includes("\0"),
    400,
    label + " must contain " + min + " to " + max + " characters.",
  );
  return trimmed;
}
export const evidence = (value) => clean(value, "Evidence", 3, 600);
export const owns = (user, owner) => user.id === owner;
export const canClaim = (user, item) =>
  user.role === "student" &&
  !owns(user, item.reporter_id) &&
  item.status === "Open";
export const canDecide = (state, next) =>
  state === "Pending" && ["Approved", "Rejected"].includes(next);
export const canPickup = (claim) =>
  claim.decision === "Approved" && !claim.collected_at;
export function date(value) {
  const today = new Date(Date.now() + 28800000).toISOString().slice(0, 10);
  check(
    typeof value === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(value) &&
      value >= "1900-01-01" &&
      value <= today,
    400,
    "Choose a valid date up to today.",
  );
  const iso = new Date(value + "T00:00:00Z");
  check(
    Number.isFinite(+iso) && iso.toISOString().slice(0, 10) === value,
    400,
    "Choose a valid calendar date.",
  );
  return value;
}
