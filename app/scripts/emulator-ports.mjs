// The one rule for the ports of the Firebase emulators. Scripts and checks import it; none copies a default.
// A machine sets the ports with CLIMBING_INC_FIRESTORE_PORT and CLIMBING_INC_AUTH_PORT (README.md › Commands).
// Without them the ports are 8080 and 9099, the values of firebase.json. Only this module reads the two variables.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DEFAULT_FIRESTORE_PORT = 8080;
const DEFAULT_AUTH_PORT = 9099;
const HOST = "127.0.0.1";

const port = (name, fallback) => {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error(`${name} must be a port number from 1 to 65535, not "${raw}"`);
  return n;
};

export const firestorePort = port("CLIMBING_INC_FIRESTORE_PORT", DEFAULT_FIRESTORE_PORT);
export const authPort = port("CLIMBING_INC_AUTH_PORT", DEFAULT_AUTH_PORT);
export const firestoreHost = `${HOST}:${firestorePort}`;
export const authHost = `${HOST}:${authPort}`;
// True when a variable moves a port away from firebase.json.
export const customPorts = firestorePort !== DEFAULT_FIRESTORE_PORT || authPort !== DEFAULT_AUTH_PORT;

// The hosts that a Vite build or dev server reads (src/firebase.ts).
export const viteEmulatorEnv = { VITE_AUTH_EMULATOR_HOST: authHost, VITE_FIRESTORE_EMULATOR_HOST: firestoreHost };


// The arguments for `firebase emulators:exec` that set the ports: none for the defaults, otherwise --config
// with a temporary copy of firebase.json in .emulators/ (ignored by git). The rules path is made absolute.
export function configArgs(appDir = fileURLToPath(new URL("..", import.meta.url))) {
  if (!customPorts) return [];
  const base = JSON.parse(readFileSync(`${appDir}/firebase.json`, "utf8"));
  const config = {
    firestore: { ...base.firestore, rules: `${appDir}/${base.firestore.rules}` },
    emulators: { ...base.emulators, auth: { host: HOST, port: authPort }, firestore: { host: HOST, port: firestorePort } },
  };
  const dir = `${appDir}/.emulators`;
  mkdirSync(dir, { recursive: true });
  const file = `${dir}/firebase.ports.json`;
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  return ["--config", file];
}

// Run `firebase emulators:exec` for Auth and Firestore on these ports. Returns the exit status.
export function runInEmulators(command, env = {}) {
  const args = ["emulators:exec", ...configArgs(), "--only", "auth,firestore", "--project", "demo-climbing-inc", command];
  return spawnSync("firebase", args, { stdio: "inherit", env: { ...process.env, ...env } }).status ?? 1;
}

// Command line: node scripts/emulator-ports.mjs exec "<command>" (used by npm run dev).
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] !== "exec" || !process.argv[3]) {
    console.error('usage: node scripts/emulator-ports.mjs exec "<command>"');
    process.exit(2);
  }
  process.exit(runInEmulators(process.argv[3], viteEmulatorEnv));
}
