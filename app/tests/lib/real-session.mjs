// The signed-in Session check runs on the real plan and Basecamp records, because the app bundles the real Catalog (P1, architecture.md).
// It names no item: this helper works out the defaults of a date and an "other" gym from the data, with the pure functions of src/session.ts
// (bundled with vite; their rules have literal rows on the fixture in session-data.check.mjs).
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SRC = new URL("../../src/", import.meta.url).pathname;
const json = (p) => JSON.parse(readFileSync(new URL(`../../../${p}`, import.meta.url), "utf8"));

export async function realSession() {
  const { build } = await import("vite");
  const out = mkdtempSync(join(tmpdir(), "real-session-"));
  await build({ configFile: false, logLevel: "silent", build: { outDir: out, emptyOutDir: true, minify: false, lib: { entry: SRC + "session.ts", formats: ["es"], fileName: "s" } } });
  const S = await import(pathToFileURL(join(out, "s.js")).href);
  const plan = json("data/maintained/plan.json"), basecamp = json("data/maintained/basecamp.json"), gyms = json("data/catalog/gyms.json");
  const form = (date) => S.defaultForm(date, plan, basecamp);
  const base = form("2026-12-17");
  const locationName = basecamp.setup.locations.find((l) => l.id === base.location).name;
  // A gym that no Basecamp location holds, and the two groups of the select after a session at that gym.
  const other = gyms.find((g) => !basecamp.setup.locations.some((l) => l.gym === g.slug));
  // The sessions of the check are at the base gym and at the other gym, so both are visited.
  const groups = S.gymGroups(gyms, [other.slug, base.gym]);
  const gymName = gyms.find((g) => g.slug === base.gym).name;
  return { form, base, locationName, gymName, other, firstVisited: groups.visited[0].name, firstMore: groups.more[0].name };
}
