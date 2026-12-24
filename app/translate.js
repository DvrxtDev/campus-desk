import messages from "./zh.js";

// Called for UI labels and server messages only. User content stays verbatim.
export function chinese(text) {
  if (typeof text !== "string") return text;
  const key = text.trim().replace(/\s+/g, " ");
  if (Object.hasOwn(messages, key))
    return text.replace(text.trim(), () => messages[key]);
  const length = key.match(/^(.+) must contain (\d+) to (\d+) characters\.$/);
  if (length)
    return (
      chinese(length[1]) +
      "的长度须为 " +
      length[2] +
      " 至 " +
      length[3] +
      " 个字符。"
    );
  return text;
}
export function auditDetail(text, t) {
  return text
    .split(" · ")
    .map((part) => {
      const [, label, id] =
        /^(Approved claim|Competing approved claim|Staff) #(\d+)$/.exec(part) || [];
      return label ? t(label) + " #" + id : t(part);
    })
    .join(" · ");
}
