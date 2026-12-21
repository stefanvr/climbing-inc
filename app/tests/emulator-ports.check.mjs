// The port rule (scripts/emulator-ports.mjs): defaults 8080 and 9099, the two machine variables, no SDK variables read.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const probe = (env) => {
  const clean = { ...process.env };
  for (const k of ["CLIMBING_INC_FIRESTORE_PORT", "CLIMBING_INC_AUTH_PORT", "FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"]) delete clean[k];
  const code = 'import("./scripts/emulator-ports.mjs").then((m) => console.log(JSON.stringify({ f: m.firestorePort, a: m.authPort, c: m.customPorts, args: m.configArgs().length, h: m.viteEmulatorEnv })))';
  const r = spawnSync("node", ["-e", code], { encoding: "utf8", env: { ...clean, ...env } });
  return r.status === 0 ? JSON.parse(r.stdout) : { error: r.stderr };
};
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
};

const d = probe({});
check("PORT1 defaults are 8080 and 9099 with no config argument", d.f === 8080 && d.a === 9099 && !d.c && d.args === 0, JSON.stringify(d));
const c = probe({ CLIMBING_INC_FIRESTORE_PORT: "8180", CLIMBING_INC_AUTH_PORT: "9199" });
check("PORT2 the two variables set the ports and the build hosts", c.f === 8180 && c.a === 9199 && c.c && c.args === 2 && c.h.VITE_FIRESTORE_EMULATOR_HOST === "127.0.0.1:8180" && c.h.VITE_AUTH_EMULATOR_HOST === "127.0.0.1:9199", JSON.stringify(c));
const s = probe({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:1", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:2" });
check("PORT3 the Firebase SDK variables do not set the ports", s.f === 8080 && s.a === 9099, JSON.stringify(s));
const bad = probe({ CLIMBING_INC_AUTH_PORT: "abc" });
check("PORT4 a bad port value stops with a message", typeof bad.error === "string" && bad.error.includes("CLIMBING_INC_AUTH_PORT"));
const json = JSON.parse(readFileSync(new URL("../firebase.json", import.meta.url), "utf8"));
check("PORT5 firebase.json holds the default ports", json.emulators.firestore.port === 8080 && json.emulators.auth.port === 9099);
process.exit(failed ? 1 : 0);
