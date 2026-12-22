// The small program and catalog of the Measure checks (P1, architecture.md): generic items only, no content of data/.
// Five test values as in a real program: three ladders (test-a with four steps, test-b with two, test-c with five and a sided first step),
// an own measure per hand (test-d) and an own measure (test-e). Exercise A to D and exercise E, F, H to K have no side; exercise G has a side.
import { readFileSync } from "node:fs";

const read = (p) => JSON.parse(readFileSync(new URL(`../fixtures/track/${p}`, import.meta.url), "utf8"));

// A fresh copy on each call: a check may change it.
export const measureProgram = () => read("measure-program.json");
export const measureCatalog = () => read("measure-catalog.json");
