// The port rule (scripts/ports.mjs): CLIMBING_INC_PORT_OFFSET shifts every port; offset 0 gives the base ports.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { MAX_BLOCKS, blockPorts, busyPortMessage, pickBlocks, portsFor } from "../scripts/ports.mjs";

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
  for (const k of ["CLIMBING_INC_PORT_OFFSET", "CLIMBING_INC_PORT_BLOCK", "CLIMBING_INC_FIRESTORE_PORT", "CLIMBING_INC_AUTH_PORT", "FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"]) delete clean[k];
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

// Port blocks: each worker of `npm test` has its own block of check ports (README.md › Commands).
const devPorts = (raw) => { const p = portsFor(raw); return new Set([p.vite, ...Object.values(p.dev).map((e) => e.port)]); };
const blocksOf = (raw, n) => { const out = []; for (let b = 0; b < MAX_BLOCKS && out.length < n; b++) { try { out.push([b, blockPorts(raw, b)]); } catch { /* block meets a dev or base port */ } } return out; };
for (const raw of [undefined, "200"]) {
  const blocks = blocksOf(raw, 8);
  const all = blocks.flatMap(([, list]) => list);
  check(`PORT14 offset ${raw ?? 0}: 8 blocks share no port`, blocks.length === 8 && new Set(all).size === all.length, JSON.stringify(blocks));
  const dev = devPorts(raw);
  check(`PORT15 offset ${raw ?? 0}: no block holds a dev port or Vite`, all.every((port) => !dev.has(port)), JSON.stringify(all.filter((port) => dev.has(port))));
}
check("PORT16 block 0 holds the plain check ports", JSON.stringify(blockPorts(undefined, 0)) === JSON.stringify([9199, 8180, 4410, 4510, 4173, 4174, 4175, 4176, 4177, 4178, 4179]), JSON.stringify(blockPorts(undefined, 0)));
check("PORT17 a block moves the check ports and the preview ports, not the dev ports", portsFor(undefined, 2).test.auth.port === 9219 && portsFor(undefined, 2).previewPort(4175) === 4195 && portsFor(undefined, 2).dev.auth.port === 9099 && portsFor(undefined, 2).vite === 5173);
let hit = "";
try { portsFor(undefined, 9); } catch (e) { hit = e.message; }
check("PORT18 a block that meets a dev port stops with a message naming the port", hit.includes("4500"), hit);
check("PORT19 the busy message names the port and what to do", busyPortMessage(8190).includes("8190") && /CLIMBING_INC_PORT_OFFSET/.test(busyPortMessage(8190)) && /ss -ltnp/.test(busyPortMessage(8190)));
const busy = new Set(blockPorts(undefined, 3));
const taken = await pickBlocks(4, { raw: undefined, start: 2, isFree: async (port) => !busy.has(port) });
check("PORT20 a run takes free blocks only, round from its start, and meets no dev port", taken.length === 4 && !taken.includes(3) && taken[0] === 2, JSON.stringify(taken));
const first = await pickBlocks(4, { raw: undefined, start: 5, isFree: async () => true });
const claimed = new Set(first.flatMap((b) => blockPorts(undefined, b)));
const second = await pickBlocks(4, { raw: undefined, start: 5, isFree: async (port) => !claimed.has(port) });
check("PORT21 two runs side by side take blocks with no common port", second.every((b) => !first.includes(b)) && new Set([...first, ...second]).size === 8, JSON.stringify([first, second]));
let none = "";
try { await pickBlocks(2, { raw: undefined, start: 0, isFree: async () => false }); } catch (e) { none = e.message; }
check("PORT22 when no block is free the run stops with the busy message", /Only 0 of 2 port blocks are free/.test(none) && /is busy/.test(none), none);
const probeBlock = spawnSync("node", ["-e", 'import("./scripts/ports.mjs").then((m) => console.log(JSON.stringify({ b: m.block, t: m.testPorts.auth.port, p: m.previewPort(4175), h: m.viteEmulatorEnv("test").VITE_FIRESTORE_EMULATOR_HOST })))'], { encoding: "utf8", env: { ...process.env, CLIMBING_INC_PORT_OFFSET: "", CLIMBING_INC_PORT_BLOCK: "3" } });
check("PORT23 the variable CLIMBING_INC_PORT_BLOCK sets the block of a worker", probeBlock.status === 0 && JSON.stringify(JSON.parse(probeBlock.stdout)) === JSON.stringify({ b: 3, t: 9229, p: 4205, h: "127.0.0.1:8210" }), probeBlock.stdout + probeBlock.stderr);
process.exit(failed ? 1 : 0);
