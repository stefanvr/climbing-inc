// T48 (scenarios/track/today.md): the seed script of the days writes the day records of data/seed/track/days.json as they are, as the
// day records of one climber. Runs against the Auth and Firestore emulators (emulators:exec sets the hosts).
import { readFileSync } from "node:fs";
import { checkSeedLoad } from "./lib/seed-load-check.mjs";

const days = JSON.parse(readFileSync(new URL("../../data/seed/track/days.json", import.meta.url), "utf8"));
await checkSeedLoad({
  id: "T48", script: "seed-days", collection: "days", file: "days.json", keyOf: (d) => d.date,
  change: (d) => ({ ...d, items: {} }),
  extra: async ({ test, eq, seed, user, col, email }) => {
    await test("each day reads back as its record of the file: the date and the items, nothing else, no mapping", async () => {
      seed(email, "--overwrite");
      for (const d of days) {
        const snap = await col(user.uid).doc(d.date).get();
        eq(snap.data(), d, d.date);
        eq(Object.keys(snap.data()).sort(), ["date", "items"], "keys");
      }
    });
  },
});
