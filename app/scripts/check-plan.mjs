// Build step: stops the build (exit code 1) with a message when the plan data breaks a rule of P8 or P9.
// Usage: node scripts/check-plan.mjs [plan.json]; the default is data/plan/plan.json.
import { readFileSync } from "node:fs";
import { validatePlan } from "./plan-rules.mjs";

const file = process.argv[2] ?? new URL("../../data/plan/plan.json", import.meta.url).pathname;
let problems;
try {
  problems = validatePlan(JSON.parse(readFileSync(file, "utf8")));
} catch (e) {
  problems = [`cannot read the plan data: ${e.message}`];
}
if (problems.length) {
  console.error(`Plan data is invalid (scenarios/plan.md, P8 and P9):\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("Plan data ok.");
