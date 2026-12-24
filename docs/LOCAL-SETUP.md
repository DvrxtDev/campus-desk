# Local setup, builds and database upgrades

The project runs on one computer. It needs no cloud account. Wrangler and Miniflare provide the Worker, the D1 database and the R2 photo storage locally. All local records are kept in `.wrangler/state`, which Git ignores.

## Requirements

- Node.js 22.13 or later. Version 24 was used for the recorded test runs.
- npm, which comes with Node.js.
- An internet connection for the first `npm ci`.
- About 1.5 GB of free disk space.
- A current browser. The recorded checks used Microsoft Edge.

## Commands

| Command | Use |
|---|---|
| `npm ci` | Install the exact versions in `package-lock.json` |
| `npm run db:local` | Create or upgrade the local database |
| `npm test` | Run the 50 automated tests |
| `npm run dev` | Start the application at `http://localhost:5173` |
| `npm run build` | Create the production build in `dist` |
| `npm start` | Run the production build at `http://127.0.0.1:8787` |
| `npm run lint` | Run the lint rules. The known findings are in [Validation](VALIDATION.md) |
| `npm run db:generate` | Create a migration after a schema change |

Run `npm run db:local` and `npm run build` before `npm start`. Both servers use the same local records.

`npm run dev` is the version for the demonstration. Visitors can browse the catalog there without an account. The production build asks for sign-in first.

## Start a rehearsal with fresh records

Stop the server and rename the `.wrangler` folder, for example to `.wrangler-old`. Then run `npm run db:local` again. The demo accounts and sample items are created on first use. Keep the renamed folder until you are sure you no longer need its records.

## Upgrade an existing local database

Stop the server and copy the `.wrangler` folder before you upgrade. `npm run db:local` applies only the missing migrations, so it is safe to run again.

If the migrations were applied by hand, Wrangler has no record of them. In this case do not use `npm run db:local`. Apply only the missing files from `drizzle/`, in order:

```sh
node --import ./scripts/local-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config scripts/wrangler.local.json --persist-to .wrangler/state --file drizzle/0009_lean_punisher.sql
```

Replace the file name with the missing migration. After 0010, run `scripts/backfill-locations.sql` with the same command, then apply 0011. Migration 0011 stops if any old location list has not been copied.

## If something does not start

| Message | What to do |
|---|---|
| Port 5173 is already in use | Close the other development server, then run `npm run dev` again |
| `EACCES` on port 5173 | Another program, such as a VPN application, can hold the port. Try again or use `npm run dev -- --port 5300` |
| `no such table` | Run `npm run db:local`, then restart the server |
| `EPERM` during a build on Windows | Stop `npm start` and run the build again |
| Node.js version error | Install Node.js 22.13 or later |
