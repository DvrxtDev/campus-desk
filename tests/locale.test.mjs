import test from "node:test";
import assert from "node:assert/strict";
import { chinese, auditDetail } from "../app/translate.js";
import { day, time } from "../app/client.js";
import messages from "../app/zh.js";
test("every localized label is nonempty and stable on a second pass", () => {
  for (const [key, label] of Object.entries(messages)) {
    assert.ok(key.trim() && label.trim());
    assert.equal(chinese(key), label, key);
    assert.equal(chinese(label), label, key);
  }
});
test("validation messages and desk events retain their values", () => {
  assert.equal(
    chinese("Title must contain 3 to 80 characters."),
    chinese("Title") + "的长度须为 3 至 80 个字符。",
  );
  assert.equal(auditDetail("Approved claim #412", chinese), "已通过申请 #412");
  assert.equal(auditDetail("Competing approved claim #7", chinese), "已批准的其他申请 #7");
  assert.equal(auditDetail("A-03 · Staff #4", chinese), "A-03 · " + chinese("Staff") + " #4");
  assert.equal(
    auditDetail("Main campus · Jinniuhu", chinese),
    "校本部 · 金牛湖校区",
  );
  assert.equal(chinese("C201"), "C201");
  assert.equal(chinese("constructor"), "constructor");
  assert.equal(chinese(null), null);
});
test("both date formats use campus local time near midnight", () => {
  const timestamp = "2026-12-14T16:05:00Z";
  assert.match(day(timestamp), /Dec 15, 2026/);
  assert.match(day(timestamp, "zh-CN"), /2026年12月15日/);
  assert.match(time(timestamp, "zh-CN"), /12月15日/);
});
