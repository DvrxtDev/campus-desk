import vinext from "vinext";
import { defineConfig } from "vite";
import { configureToolEnvironment } from "./scripts/tool-environment.mjs";

export default defineConfig(async () => {
  configureToolEnvironment(process.cwd());

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  return {
    server: { host: "127.0.0.1", strictPort: true },
    plugins: [
      vinext(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        inspectorPort: false,
        config: {
          main: "./worker/index.ts",
          compatibility_flags: ["nodejs_compat"],
          // Renaming these resources would hide existing local records and photos.
          d1_databases: [
            {
              binding: "DB",
              database_name: "site-creator-d1",
              database_id: "00000000-0000-4000-8000-000000000000",
            },
          ],
          r2_buckets: [{ binding: "BUCKET", bucket_name: "site-creator-r2" }],
        },
      }),
    ],
  };
});
