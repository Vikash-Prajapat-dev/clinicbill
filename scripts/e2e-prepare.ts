/** Empties the end-to-end database and loads the demo data, so every run starts the same. */
import { spawnSync } from "node:child_process";
import { e2eDatabaseUrl } from "../e2e/database";

const url = e2eDatabaseUrl();
console.log(`Preparing ${new URL(url).pathname.slice(1)} for the end-to-end tests...`);
const result = spawnSync("npx", ["prisma", "migrate", "reset", "--force"], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, DATABASE_URL: url },
});
process.exit(result.status ?? 1);
