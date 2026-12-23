// The port rule (scripts/ports.mjs): CLIMBING_INC_PORT_OFFSET shifts every port; offset 0 gives the base ports.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { portsFor } from "../scripts/ports.mjs";

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
};
const flat = (p) => [p.vite, ...Object.values(p.dev).map((e) => e.port), ...Object.values(p.test).map((e) => e.port), ...[4173, 4174, 4175, 4176, 4177, 4178, 4179].map(p.previewPort)];
const base = flat(portsFor(undefined));
const o200 = flat(portsFor("200"));

check("PORT1 unset, empty and 0 give today's ports",
  JSON.stringify(portsFor(undefined)) === JSON.stringify(portsFor("")) && JSON.stringify(flat(portsFor("0"))) === JSON.stringify(base)
    && JSON.stringify(base) === JSON.stringify([5173, 9099, 8080, 4400, 4500, 9199, 8180, 4410, 4510, 4173, 4174, 4175, 4176, 4177, 4178, 4179]), JSON.stringify(base));
check("PORT2 offset 200 shifts every port by 200", o200.length === base.length && o200.every((p, i) => p === base[i] + 200), JSON.stringify(o200));
check("PORT3 offset 0 and offset 200 share no port, so two machines run side by side", new Set([...base, ...o200]).size === base.length * 2);
const bads = ["abc", "-1", "1.5", "1e3", "0x10", "60000"];
let overlap = "";
try { portsFor("100"); } catch (e) { overlap = e.message; }
check("PORT11 offset 100 overlaps offset 0: the message names the offset, the port and a safe value", /overlaps/.test(overlap) && overlap.includes("100") && overlap.includes("9199") && /for example \d+/.test(overlap), overlap);
const safe = Number(/for example (\d+)/.exec(overlap)?.[1]);
check("PORT12 the suggested value is valid", safe > 0 && portsFor(String(safe)).offset === safe, String(safe));
check("PORT13 offset 200 passes", portsFor("200").offset === 200);
for (const bad of bads) {
  let message = "";
  try { portsFor(bad); } catch (e) { message = e.message; }
  check(`PORT4 the value "${bad}" stops with a message`, message.includes("CLIMBING_INC_PORT_OFFSET"), message);
}
check("PORT5 the highest port may reach 65535", portsFor(String(65535 - 9199)).test.auth.port === 65535);
check("PORT6 the shifted preview port", portsFor("200").previewPort(4175) === 4375);

// The module reads the variable, and nothing else sets the ports: the old variables and the SDK variables do not.
const probe = (env) => {
  const clean = { ...process.env };
  for (const k of ["CLIMBING_INC_PORT_OFFSET", "CLIMBING_INC_FIRESTORE_PORT", "CLIMBING_INC_AUTH_PORT", "FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"]) delete clean[k];
  const code = 'import("./scripts/ports.mjs").then((m) => console.log(JSON.stringify({ o: m.offset, v: m.viteDevPort, a: m.devPorts.auth.port, t: m.testPorts.firestore.port, h: m.viteEmulatorEnv("test"), p: m.previewPort(4173), d: m.devEnv })))';
  const r = spawnSync("node", ["-e", code], { encoding: "utf8", env: { ...clean, ...env } });
  return r.status === 0 ? JSON.parse(r.stdout) : { error: r.stderr };
};
const e0 = probe({ CLIMBING_INC_FIRESTORE_PORT: "8280", CLIMBING_INC_AUTH_PORT: "9299", FIRESTORE_EMULATOR_HOST: "127.0.0.1:1", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:2" });
check("PORT7 the old variables and the SDK variables do not set the ports", e0.o === 0 && e0.v === 5173 && e0.a === 9099 && e0.t === 8180, JSON.stringify(e0));
const e2 = probe({ CLIMBING_INC_PORT_OFFSET: "200" });
check("PORT8 the variable shifts the dev, check, preview and build-host ports", e2.o === 200 && e2.v === 5373 && e2.a === 9299 && e2.t === 8380 && e2.p === 4373
  && e2.h.VITE_AUTH_EMULATOR_HOST === "127.0.0.1:9399" && e2.h.VITE_FIRESTORE_EMULATOR_HOST === "127.0.0.1:8380", JSON.stringify(e2));
const bad = probe({ CLIMBING_INC_PORT_OFFSET: "abc" });
check("PORT9 a bad value stops the module with a message", typeof bad.error === "string" && bad.error.includes("CLIMBING_INC_PORT_OFFSET"));
const json = JSON.parse(readFileSync(new URL("../firebase.json", import.meta.url), "utf8"));
check("PORT10 firebase.json holds the dev ports, hub and logging included", json.emulators.firestore.port === 8080 && json.emulators.auth.port === 9099 && json.emulators.hub.port === 4400 && json.emulators.logging.port === 4500);
// The dev server always uses the demo project, whatever .env.local holds (README.md › Dev server).
const devEnv = probe({}).d;
check("PORT11 the dev environment sets the demo project id and the dev emulator hosts", devEnv?.VITE_FIREBASE_PROJECT_ID === "demo-climbing-inc" && devEnv?.VITE_AUTH_EMULATOR_HOST === "127.0.0.1:9099", JSON.stringify(devEnv));
process.exit(failed ? 1 : 0);
