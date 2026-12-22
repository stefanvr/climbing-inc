// The signed-in Training check runs on the real Catalog, because the app bundles it (P1, architecture.md).
// It names no item: this helper picks the first skill and the first drill from the data.
import { readFileSync } from "node:fs";

export function realTraining() {
  const cat = JSON.parse(readFileSync(new URL("../../../data/catalog/training-catalog.json", import.meta.url), "utf8"));
  return { skill: cat.skills[0], drill: cat.drills[0] };
}
