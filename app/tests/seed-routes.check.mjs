// I9 and I45 (scenarios/import.md): the seed load of the routes stores the records of data/seed/track/routes-history.json and of the snapshot
// data/seed/track/routes.json on the emulator, and a second load changes nothing. A route id that is in both files stops the load, which
// writes nothing and names the id. Runs against the Auth and Firestore emulators.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkSeedLoad } from "./lib/seed-load-check.mjs";

await checkSeedLoad({
  id: "I9", script: "seed-routes", collection: "routes", files: ["routes-history.json", "routes.json"], keyOf: (r) => r.id, change: (r) => ({ ...r, comment: "my own comment" }),
  extra: async ({ test, eq, seed, other, col, records }) => {
    await test("I45 a route id that is in both route files stops the load, writes nothing and names the id", async () => {
      const dir = mkdtempSync(join(tmpdir(), "seed-dup-"));
      try {
        const [a, b] = [records[0], records[records.length - 1]];
        writeFileSync(join(dir, "routes-history.json"), JSON.stringify([a, b]));
        writeFileSync(join(dir, "routes.json"), JSON.stringify([{ ...b, comment: "the same id again" }]));
        const r = seed("seed-routes-other@example.com", "--dir", dir);
        if (r.status !== 1 || !r.stderr.includes(b.id)) throw new Error(`exit ${r.status}: ${r.stderr}`);
        eq((await col(other.uid).get()).size, 0, "no document written");
      } finally { rmSync(dir, { recursive: true, force: true }); }
    });
  },
});
