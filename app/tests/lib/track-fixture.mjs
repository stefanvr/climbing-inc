// The small data of the Session, Routes and Training checks (P1, architecture.md): generic items only, no content of data/.
// The plan, the Basecamp record and the training catalog are those of the Plan, Basecamp and Catalog fixtures. Location A holds climbing and
// the gym A; Location B holds no climbing. The gyms are six generic gyms, in a data order that is not the name order.
import { readFileSync } from "node:fs";
import { fixturePlan } from "./plan-fixture.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(`../fixtures/${p}`, import.meta.url), "utf8"));

// A fresh copy on each call: a check may change it.
export { fixturePlan };
export const fixtureBasecamp = () => read("basecamp/record.json");
export const trackGyms = () => read("track/gyms.json");
export const trackTraining = () => read("track/training-catalog.json");
