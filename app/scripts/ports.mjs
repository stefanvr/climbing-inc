// The one rule for every port of the app. Scripts and checks import it; none copies a port.
// A machine sets CLIMBING_INC_PORT_OFFSET (README.md › Commands); the offset shifts every port below. Only this module reads it.
// Offset 0 (unset or empty) gives the base ports: firebase.json (dev and preview), firebase.test.json (check runs), Vite 5173,
// and `vite preview` on 4173 to 4179 (a check passes its own base to previewPort).
// A check run has one port block for each worker (`npm test` runs workers side by side). Block n shifts the check ports (emulators
// of firebase.test.json and `vite preview`) by 10 * n on top of the offset. Block 0 is the plain check ports. A worker reads its
// block from CLIMBING_INC_PORT_BLOCK, which only the runner sets. Dev ports and Vite never move with a block. `pickBlocks` gives a
// run its blocks: it starts at a random block and takes the first blocks whose ports are free, so two runs on one machine meet no port.
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const APP_DIR = fileURLToPath(new URL("..", import.meta.url));
export const VITE_BASE_PORT = 5173;
const PREVIEW_BASE_PORTS = [4173, 4179]; // lowest and highest base of `vite preview` in the checks
const MAX_PORT = 65535;
export const BLOCK_STRIDE = 10;
export const MAX_BLOCKS = 40;
const emulatorBase = (file) => JSON.parse(readFileSync(`${APP_DIR}${file}`, "utf8"));
const kinds = { dev: "firebase.json", test: "firebase.test.json" };

// Every base port: Vite, the emulators of both config files, and the whole range of `vite preview`.
function baseSet() {
  const set = new Set([VITE_BASE_PORT]);
  for (let port = PREVIEW_BASE_PORTS[0]; port <= PREVIEW_BASE_PORTS[1]; port++) set.add(port);
  for (const file of Object.values(kinds)) for (const value of Object.values(emulatorBase(file).emulators)) if (typeof value?.port === "number") set.add(value.port);
  return set;
}

// The ports of the dev side (Vite and the emulators of firebase.json) at one shift.
function devSet(shift) {
  const set = new Set([VITE_BASE_PORT + shift]);
  for (const value of Object.values(emulatorBase(kinds.dev).emulators)) if (typeof value?.port === "number") set.add(value.port + shift);
  return set;
}

// The ports of one offset and one block, as plain data. `raw` is the text of the variable; undefined or "" means 0.
// `block` is the port block of a worker (a whole number from 0 to MAX_BLOCKS - 1); it moves the check ports only.
export function portsFor(raw, block = 0) {
  if (!Number.isInteger(block) || block < 0 || block >= MAX_BLOCKS) throw new Error(`The port block must be a whole number from 0 to ${MAX_BLOCKS - 1}, not "${block}"`);
  const text = raw === undefined ? "" : String(raw).trim();
  const offset = text === "" ? 0 : Number(text);
  if (!/^\d*$/.test(text) || !Number.isInteger(offset) || offset < 0) throw new Error(`CLIMBING_INC_PORT_OFFSET must be a whole number from 0 up, not "${raw}"`);
  const shift = offset + BLOCK_STRIDE * block; // the check ports (emulators of firebase.test.json, vite preview) move by the block as well
  const result = { offset, block, vite: VITE_BASE_PORT + offset, previewPort: (base) => base + shift };
  let highest = Math.max(VITE_BASE_PORT, ...PREVIEW_BASE_PORTS);
  for (const [kind, file] of Object.entries(kinds)) {
    const emulators = emulatorBase(file).emulators;
    result[kind] = {};
    for (const [name, value] of Object.entries(emulators)) {
      if (typeof value?.port !== "number") continue;
      highest = Math.max(highest, value.port);
      result[kind][name] = { host: value.host, port: value.port + (kind === "test" ? shift : offset) };
    }
  }
  if (highest + shift > MAX_PORT) throw new Error(`CLIMBING_INC_PORT_OFFSET ${offset} is too large: the highest port would be ${highest + shift}, above ${MAX_PORT}`);
  // The shifted ports may not overlap the base ports (offset 0), or two machines would meet on one port.
  const base = baseSet();
  const hit = [...base].filter((port) => base.has(port + offset)).map((port) => port + offset).sort((a, b) => a - b);
  if (offset > 0 && hit.length) {
    let safe = offset + 1;
    while (safe + highest <= MAX_PORT && [...base].some((port) => base.has(port + safe))) safe++;
    throw new Error(`CLIMBING_INC_PORT_OFFSET ${offset} overlaps the ports of offset 0 on ${hit.join(", ")}. Choose another offset, for example ${safe}.`);
  }
  // A block above 0 may not land on a dev port or Vite of this machine, or on a base port.
  if (block > 0) {
    const forbidden = new Set([...devSet(offset), ...base]);
    const hitBlock = blockPortList(result).find((port) => forbidden.has(port));
    if (hitBlock !== undefined) throw new Error(`Port block ${block} at offset ${offset} uses port ${hitBlock}, which a dev server, the preview or a base port holds`);
  }
  return result;
}

// Every port of a block: the emulators of the check config and the whole range of `vite preview`.
function blockPortList(result) {
  const list = Object.values(result.test).map((e) => e.port);
  for (let base = PREVIEW_BASE_PORTS[0]; base <= PREVIEW_BASE_PORTS[1]; base++) list.push(result.previewPort(base));
  return list;
}
export const blockPorts = (raw, block) => blockPortList(portsFor(raw, block));

// True when nothing listens on the port (127.0.0.1 and all addresses).
export const portIsFree = (port) =>
  new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen(port, () => server.close(() => resolve(true)));
  });

// The message for a port that stays busy.
export const busyPortMessage = (port) =>
  `Port ${port} is busy and the check run cannot use it. Find the program: ss -ltnp 'sport = :${port}'. Stop it, or run with another offset: CLIMBING_INC_PORT_OFFSET=<number> (README.md › Ports).`;

// The blocks for one run: `count` blocks with free ports, no two sharing a port. The scan starts at a random block (`start` in a
// check) and goes round, so two runs started together pick different blocks. Throws the busy message when too few blocks are free.
export async function pickBlocks(count, { raw = process.env.CLIMBING_INC_PORT_OFFSET, isFree = portIsFree, start = Math.floor(Math.random() * MAX_BLOCKS) } = {}) {
  const picked = [];
  const taken = new Set();
  let lastBusy;
  for (let i = 0; i < MAX_BLOCKS && picked.length < count; i++) {
    const block = (start + i) % MAX_BLOCKS;
    let list;
    try {
      list = blockPorts(raw, block);
    } catch {
      continue; // the block meets a dev or base port
    }
    if (list.some((port) => taken.has(port))) continue;
    let busy;
    for (const port of list) if (!(await isFree(port))) { busy = port; break; }
    if (busy !== undefined) { lastBusy = busy; continue; }
    picked.push(block);
    for (const port of list) taken.add(port);
  }
  if (picked.length < count) throw new Error(`Only ${picked.length} of ${count} port blocks are free.${lastBusy === undefined ? "" : ` ${busyPortMessage(lastBusy)}`}`);
  return picked;
}

const ports = portsFor(process.env.CLIMBING_INC_PORT_OFFSET, process.env.CLIMBING_INC_PORT_BLOCK ? Number(process.env.CLIMBING_INC_PORT_BLOCK) : 0);
export const offset = ports.offset;
export const block = ports.block;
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
export function configArgs(kind, blockNo = block) {
  if (offset === 0 && (kind !== "test" || blockNo === 0)) return ["--config", kinds[kind]];
  const shifted = blockNo === block ? ports : portsFor(process.env.CLIMBING_INC_PORT_OFFSET, blockNo);
  const base = emulatorBase(kinds[kind]);
  const config = {
    firestore: { ...base.firestore, rules: `${APP_DIR}${base.firestore.rules}` },
    emulators: { ...base.emulators, ...Object.fromEntries(Object.entries(shifted[kind]).map(([name, p]) => [name, { ...base.emulators[name], port: p.port }])) },
  };
  mkdirSync(`${APP_DIR}.emulators`, { recursive: true });
  const file = `${APP_DIR}.emulators/firebase.${kind}${kind === "test" && blockNo !== 0 ? `.b${blockNo}` : ""}.json`;
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  return ["--config", file];
}

// Run a command inside the Auth and Firestore emulators of a kind. Returns a promise of the exit status. `onOutput` gets the text of
// the emulators and the command; without it the output goes to this process. NO_UPDATE_NOTIFIER stops the firebase-tools update
// check, which exits 2 inside the sandbox.
export function runInEmulators(kind, command, env = {}, onOutput = null, blockNo = block) {
  const args = ["emulators:exec", ...configArgs(kind, blockNo), "--only", "auth,firestore", "--project", "demo-climbing-inc", command];
  return new Promise((resolve) => {
    const child = spawn("firebase", args, { stdio: onOutput ? ["ignore", "pipe", "pipe"] : "inherit", env: { ...process.env, NO_UPDATE_NOTIFIER: "1", ...env } });
    if (onOutput) for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => onOutput(String(chunk)));
    child.on("error", () => resolve(1));
    child.on("close", (status) => resolve(status ?? 1));
  });
}

// The dev server (npm run dev, the preview): the dev seed, then Vite on its port, inside the dev emulators.
export const devCommand = `node scripts/seed-dev.mjs && vite --port ${viteDevPort} --strictPort`;

// Command line: `node scripts/ports.mjs dev` (npm run dev).
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === "dev") {
    console.log(`Dev server: ${devUrl}; Auth ${hostOf(devPorts.auth)}, Firestore ${hostOf(devPorts.firestore)}`);
    process.exit(await runInEmulators("dev", devCommand, devEnv));
  }
  console.error("usage: node scripts/ports.mjs dev");
  process.exit(2);
}
