// The one rule for every port of the app. Scripts and checks import it; none copies a port.
// A machine sets CLIMBING_INC_PORT_OFFSET (README.md › Commands); the offset shifts every port below. Only this module reads it.
// Offset 0 (unset or empty) gives the base ports: firebase.json (dev and preview), firebase.test.json (check runs), Vite 5173,
// and `vite preview` on 4173 to 4179 (a check passes its own base to previewPort).
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const APP_DIR = fileURLToPath(new URL("..", import.meta.url));
export const VITE_BASE_PORT = 5173;
const PREVIEW_BASE_PORTS = [4173, 4179]; // lowest and highest base of `vite preview` in the checks
const MAX_PORT = 65535;
const emulatorBase = (file) => JSON.parse(readFileSync(`${APP_DIR}${file}`, "utf8"));
const kinds = { dev: "firebase.json", test: "firebase.test.json" };

// Every base port: Vite, the emulators of both config files, and the whole range of `vite preview`.
function baseSet() {
  const set = new Set([VITE_BASE_PORT]);
  for (let port = PREVIEW_BASE_PORTS[0]; port <= PREVIEW_BASE_PORTS[1]; port++) set.add(port);
  for (const file of Object.values(kinds)) for (const value of Object.values(emulatorBase(file).emulators)) if (typeof value?.port === "number") set.add(value.port);
  return set;
}

// The ports of one offset, as plain data. `raw` is the text of the variable; undefined or "" means 0.
export function portsFor(raw) {
  const text = raw === undefined ? "" : String(raw).trim();
  const offset = text === "" ? 0 : Number(text);
  if (!/^\d*$/.test(text) || !Number.isInteger(offset) || offset < 0) throw new Error(`CLIMBING_INC_PORT_OFFSET must be a whole number from 0 up, not "${raw}"`);
  const result = { offset, vite: VITE_BASE_PORT + offset, previewPort: (base) => base + offset };
  let highest = Math.max(VITE_BASE_PORT, ...PREVIEW_BASE_PORTS);
  for (const [kind, file] of Object.entries(kinds)) {
    const emulators = emulatorBase(file).emulators;
    result[kind] = {};
    for (const [name, value] of Object.entries(emulators)) {
      if (typeof value?.port !== "number") continue;
      highest = Math.max(highest, value.port);
      result[kind][name] = { host: value.host, port: value.port + offset };
    }
  }
  if (highest + offset > MAX_PORT) throw new Error(`CLIMBING_INC_PORT_OFFSET ${offset} is too large: the highest port would be ${highest + offset}, above ${MAX_PORT}`);
  // The shifted ports may not overlap the base ports (offset 0), or two machines would meet on one port.
  const base = baseSet();
  const hit = [...base].filter((port) => base.has(port + offset)).map((port) => port + offset).sort((a, b) => a - b);
  if (offset > 0 && hit.length) {
    let safe = offset + 1;
    while (safe + highest <= MAX_PORT && [...base].some((port) => base.has(port + safe))) safe++;
    throw new Error(`CLIMBING_INC_PORT_OFFSET ${offset} overlaps the ports of offset 0 on ${hit.join(", ")}. Choose another offset, for example ${safe}.`);
  }
  return result;
}

const ports = portsFor(process.env.CLIMBING_INC_PORT_OFFSET);
export const offset = ports.offset;
export const viteDevPort = ports.vite;
export const previewPort = ports.previewPort;
export const devPorts = ports.dev;
export const testPorts = ports.test;
export const hostOf = (emulator) => `${emulator.host}:${emulator.port}`;
// The hosts that a Vite build or dev server reads (src/firebase.ts).
export const viteEmulatorEnv = (kind) => ({ VITE_AUTH_EMULATOR_HOST: hostOf(ports[kind].auth), VITE_FIRESTORE_EMULATOR_HOST: hostOf(ports[kind].firestore) });
// The environment of the dev server (npm run dev, the preview): the demo project and the dev emulator hosts. A value in the
// process environment wins over .env.local in Vite, so the real web config there feeds the deploy build only.
export const devEnv = { VITE_FIREBASE_PROJECT_ID: "demo-climbing-inc", ...viteEmulatorEnv("dev") };
export const devUrl = `http://localhost:${viteDevPort}`;

// The `firebase emulators:exec` arguments that choose the config of a kind. Offset 0: the file itself. Otherwise a copy with
// shifted ports in .emulators/ (ignored by git), with the rules path made absolute.
export function configArgs(kind) {
  if (offset === 0) return ["--config", kinds[kind]];
  const base = emulatorBase(kinds[kind]);
  const config = {
    firestore: { ...base.firestore, rules: `${APP_DIR}${base.firestore.rules}` },
    emulators: { ...base.emulators, ...Object.fromEntries(Object.entries(ports[kind]).map(([name, p]) => [name, { ...base.emulators[name], port: p.port }])) },
  };
  mkdirSync(`${APP_DIR}.emulators`, { recursive: true });
  const file = `${APP_DIR}.emulators/firebase.${kind}.json`;
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  return ["--config", file];
}

// Run a command inside the Auth and Firestore emulators of a kind. Returns the exit status.
export function runInEmulators(kind, command, env = {}) {
  const args = ["emulators:exec", ...configArgs(kind), "--only", "auth,firestore", "--project", "demo-climbing-inc", command];
  return spawnSync("firebase", args, { stdio: "inherit", env: { ...process.env, ...env } }).status ?? 1;
}

// The dev server (npm run dev, the preview): the dev seed, then Vite on its port, inside the dev emulators.
export const devCommand = `node scripts/seed-dev.mjs && vite --port ${viteDevPort} --strictPort`;

// Command line: `node scripts/ports.mjs dev` (npm run dev).
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === "dev") {
    console.log(`Dev server: ${devUrl}; Auth ${hostOf(devPorts.auth)}, Firestore ${hostOf(devPorts.firestore)}`);
    process.exit(runInEmulators("dev", devCommand, devEnv));
  }
  console.error("usage: node scripts/ports.mjs dev");
  process.exit(2);
}
