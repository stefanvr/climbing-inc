// One command to deploy: guard, catalog, Basecamp and plan data checks, type check, production build, Firebase Hosting.
// Run inside the firebase devshell: nix develop /etc/nixos#firebase -c npm run deploy
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const fail = (reason) => {
  console.error(`deploy refused: ${reason}`);
  process.exit(1);
};
const run = (cmd, args, env = process.env) =>
  spawnSync(cmd, args, { stdio: "inherit", env }).status ?? 1;

const project = JSON.parse(readFileSync(".firebaserc", "utf8")).projects?.default;
if (!project) fail(".firebaserc has no default project");

// The project id of the build: the environment wins over .env.local, as in Vite.
let projectId = process.env.VITE_FIREBASE_PROJECT_ID;
if (!projectId && existsSync(".env.local")) {
  const line = readFileSync(".env.local", "utf8")
    .split("\n")
    .find((l) => /^\s*VITE_FIREBASE_PROJECT_ID\s*=/.test(l));
  projectId = line?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");
}
if (!projectId) fail("VITE_FIREBASE_PROJECT_ID is missing (the build would use the demo config)");
if (projectId !== project) fail(`VITE_FIREBASE_PROJECT_ID is "${projectId}", not "${project}"`);

// An empty value overrides the caller's value and any value of .env.local.
const env = { ...process.env, VITE_AUTH_EMULATOR_HOST: "", VITE_FIRESTORE_EMULATOR_HOST: "", VITE_TEST_SIGNIN: "" }; // A36: the deploy build never holds the test sign-in hook

if (run("node", ["scripts/check-catalog.mjs"], env) !== 0) process.exit(1);
if (run("node", ["scripts/check-basecamp.mjs"], env) !== 0) process.exit(1);
if (run("node", ["scripts/check-plan.mjs"], env) !== 0) process.exit(1);
if (run("npx", ["tsc", "--noEmit"], env) !== 0) process.exit(1);
if (run("npx", ["vite", "build"], env) !== 0) process.exit(1);
process.exit(run("firebase", ["deploy", "--only", "hosting", "--project", project], env));
