// Keep Wrangler's normal migration ledger. Only upgrades from a schema with
// the legacy column need the intermediate stop and the separate data copy.
import "./local-env.mjs";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";

const config = "scripts/wrangler.local.json";
function run(command, flags, file = config, capture = false) {
  return execFileSync(process.execPath, [
    "node_modules/wrangler/bin/wrangler.js", "d1", ...command, "DB", "--local",
    "--config", file, "--persist-to", ".wrangler/state", ...flags,
  ], { stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit", encoding: "utf8" });
}
const [columns] = JSON.parse(run(["execute"], ["--json", "--command",
  "PRAGMA table_info(lost_reports)"], config, true));
if (columns.results.some(col => col.name === "alternatives")) {
  const dir = mkdtempSync(".wrangler/runtime/location-upgrade-");
  try {
    const stage = JSON.parse(readFileSync(config, "utf8"));
    stage.d1_databases[0].migrations_dir = ".";
    writeFileSync(dir + "/wrangler.json", JSON.stringify(stage));
    for (const name of readdirSync("drizzle")) {
      if (name.endsWith(".sql") && name < "0011")
        copyFileSync("drizzle/" + name, dir + "/" + name);
    }
    run(["migrations", "apply"], [], dir + "/wrangler.json");
    run(["execute"], ["--file", "scripts/backfill-locations.sql"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
run(["migrations", "apply"], []);
