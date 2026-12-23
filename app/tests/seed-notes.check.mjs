// I50 (scenarios/import.md): the seed load of the notes stores the automatic note of each route date, with the text of the historic notes of that date,
// on the emulator, and a second load changes nothing. Runs against the Auth and Firestore emulators.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { checkSeedLoad } from "./lib/seed-load-check.mjs";

const seedDir = new URL("../../data/seed/track/", import.meta.url).pathname;
const seed = (f) => JSON.parse(readFileSync(join(seedDir, f), "utf8"));
const HISTORIC = "Observatie: moeite lange armen te houden en best vermoeide handen gekregen.\nMogelijke oorzaak:  druk op voeten niet goed";

await checkSeedLoad({
  id: "I50", script: "seed-notes", collection: "notes", keyOf: (n) => n.id, change: (n) => ({ ...n, text: "my own text" }),
  records: async () => (await import("../scripts/notes-seed.mjs")).buildNotes(seedDir),
  extra: async ({ test, eq, seed: run, user, col, email }) => {
    await test("the note of 13 Dec is the automatic note with the historic text, its routes and tags; no manual note is written", async () => {
      run(email, "--overwrite");
      const n = (await col(user.uid).doc("2026-12-13-auto").get()).data();
      eq([n.origin, n.text, n.routes.length, n.tags, n.chips], ["auto", HISTORIC, 7, ["FOOT-001", "FOOT-002", "DRILL-001", "DRILL-004"], ["warmup"]], "13 Dec note");
      eq((await col(user.uid).doc("2026-12-13-app-1").get()).exists, false, "no manual note");
      eq((await col(user.uid).get()).docs.map((d) => d.id).sort(), ["2026-12-13-auto", "2026-12-15-auto", "2026-12-17-auto", "2026-12-19-auto", "2026-12-22-auto"], "ids");
    });
    await test("several texts of one date join with a blank line, in the order of creation; a text of a date without routes stops the seed", async () => {
      const dir = mkdtempSync(join(tmpdir(), "seed-notes-"));
      const routes = seed("routes.json").filter((r) => r.date === "2026-12-15");
      writeFileSync(join(dir, "routes.json"), JSON.stringify(routes));
      const note = (id, created, text, date = "2026-12-15") => ({ id, date, text, tags: [], routes: [], created, skill: null, origin: "app", chips: [] });
      writeFileSync(join(dir, "notes-source.json"), JSON.stringify([note("2026-12-15-app-2", "2026-12-15T10:00:00.000Z", "second"), note("2026-12-15-app-1", "2026-12-15T09:00:00.000Z", "first"), note("2026-12-15-auto", "2026-12-15T11:00:00.000Z", ""), note("2026-12-15-app-3", "2026-12-15T12:00:00.000Z", "third")]));
      const r = spawnSync("node", ["scripts/seed-notes.mjs", email, "--dir", dir, "--overwrite"], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
      if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
      eq((await col(user.uid).doc("2026-12-15-auto").get()).data().text, "first\n\nsecond\n\nthird", "joined text");
      writeFileSync(join(dir, "notes-source.json"), JSON.stringify([note("2026-12-16-app-1", "2026-12-16T09:00:00.000Z", "lost", "2026-12-16")]));
      const bad = spawnSync("node", ["scripts/seed-notes.mjs", email, "--dir", dir, "--overwrite"], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
      if (bad.status !== 1 || !bad.stderr.includes("2026-12-16")) throw new Error(`exit ${bad.status}: ${bad.stderr}`);
    });
  },
});
