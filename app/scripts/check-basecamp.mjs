// Build step: stops the build (exit code 1) with a message when the Basecamp data breaks a rule of B13 to B17.
// Usage: node scripts/check-basecamp.mjs [basecamp.json]; the default is data/maintained/basecamp.json. The gym list is data/catalog/gyms.json.
import { readFileSync } from "node:fs";
import { validateBasecamp } from "./basecamp-rules.mjs";

const data = new URL("../../data/", import.meta.url).pathname;
const file = process.argv[2] ?? `${data}maintained/basecamp.json`;
let problems;
try {
  problems = validateBasecamp(JSON.parse(readFileSync(file, "utf8")), JSON.parse(readFileSync(`${data}catalog/gyms.json`, "utf8")));
} catch (e) {
  problems = [`cannot read the Basecamp data: ${e.message}`];
}
if (problems.length) {
  console.error(`Basecamp data is invalid (scenarios/basecamp.md, B13 to B17):\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("Basecamp data ok.");
