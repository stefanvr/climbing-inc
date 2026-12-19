// The test build uses the demo Firebase config, whatever .env.local or the environment holds.
// Needs `vite build` first, made with scripts/demo-env.mjs. Reads the inlined env values of dist/ with node only.
import { readdirSync, readFileSync } from "node:fs";

const js = readdirSync("dist/assets").filter((f) => f.endsWith(".js")).map((f) => readFileSync(`dist/assets/${f}`, "utf8")).join("\n");
const inlined = (key) => [...js.matchAll(new RegExp(`${key}:\`([^\`]*)\``, "g"))].map((m) => m[1]);
let failed = 0;
for (const [key, demo] of [
  ["VITE_FIREBASE_PROJECT_ID", "demo-climbing-inc"],
  ["VITE_FIREBASE_API_KEY", "demo-api-key"],
  ["VITE_FIREBASE_APP_ID", "demo-app-id"],
]) {
  const values = inlined(key);
  const ok = values.length > 0 && values.every((v) => v === demo);
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} the test build inlines ${key}=${demo} (found: ${JSON.stringify(values)})`);
}
process.exit(failed ? 1 : 0);
