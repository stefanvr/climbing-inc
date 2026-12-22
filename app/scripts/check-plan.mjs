// Build step: stops the build (exit code 1) with a message when the plan data breaks a rule of P8, P9, P20 to P22, P30 to P32 or P39 to P42.
// Usage: node scripts/check-plan.mjs [plan.json]; the default is data/maintained/plan.json.
import { readFileSync } from "node:fs";
import { validatePlan } from "./plan-rules.mjs";

const file = process.argv[2] ?? new URL("../../data/maintained/plan.json", import.meta.url).pathname;
let problems;
try {
  const fitness = JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));
  const training = JSON.parse(readFileSync(new URL("../../data/catalog/training-catalog.json", import.meta.url), "utf8"));
  problems = validatePlan(JSON.parse(readFileSync(file, "utf8")), fitness, training);
} catch (e) {
  problems = [`cannot read the plan data: ${e.message}`];
}
if (problems.length) {
  console.error(`Plan data is invalid (scenarios/plan.md, P8, P9, P20 to P22, P30 to P32 and P39 to P42):\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("Plan data ok.");
