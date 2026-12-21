// Build step: stops the build (exit code 1) with a message when the catalog data breaks a rule of C11.
// Usage: node scripts/check-catalog.mjs [data folder]; the default folder is ../data/catalog (data/catalog at the repo root).
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { validateCatalog, validateGyms } from "./catalog-rules.mjs";

const dir = process.argv[2] ?? new URL("../../data/catalog/", import.meta.url).pathname;
const read = (f) => JSON.parse(readFileSync(`${dir.replace(/\/$/, "")}/${f}`, "utf8"));
let problems;
try {
  problems = [...validateCatalog(read("training-catalog.json"), read("fitness-catalog.json"), existsSync(`${dir}/pictures`) ? readdirSync(`${dir}/pictures`) : []), ...validateGyms(read("gyms.json"))];
} catch (e) {
  problems = [`cannot read the catalog data: ${e.message}`];
}
if (problems.length) {
  console.error(`Catalog data is invalid (scenarios/catalog.md, C11):\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("Catalog data ok.");
