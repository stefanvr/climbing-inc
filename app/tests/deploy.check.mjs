// Check of `npm run deploy`: .firebaserc, the demo-config guard, and the
// deploy call. A stub `firebase` on PATH records calls; nothing is deployed.
// Run from app/ in the firebase-web devshell (direnv loads it): node tests/deploy.check.mjs
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { authHost, firestoreHost } from "../scripts/emulator-ports.mjs";

let failed = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
  if (!ok) failed++;
};

// (1) .firebaserc
let rc = {};
try { rc = JSON.parse(readFileSync(".firebaserc", "utf8")); } catch {}
check("D1 .firebaserc default project is climbing-inc", rc.projects?.default === "climbing-inc");

// Stub firebase
const dir = mkdtempSync(join(tmpdir(), "deploy-check-"));
const log = join(dir, "calls.log");
writeFileSync(join(dir, "firebase"), `#!/bin/sh\necho "$@" >> "${log}"\n`);
chmodSync(join(dir, "firebase"), 0o755);

// The deploy runs in a temp copy of the project, so the check controls the
// .env.local that the script sees and never touches the real one.
const root = join(dir, "project");
const work = join(root, "app");
const src = resolve(".");
mkdirSync(join(work, "scripts"), { recursive: true });
cpSync(join(src, "..", "data"), join(root, "data"), { recursive: true });
for (const f of ["src", "public", "index.html", "package.json", "tsconfig.json", "vite.config.ts", "firebase.json", ".firebaserc"])
  cpSync(join(src, f), join(work, f), { recursive: true });
for (const f of ["deploy.mjs", "check-catalog.mjs", "catalog-rules.mjs", "check-basecamp.mjs", "basecamp-rules.mjs", "check-plan.mjs", "plan-rules.mjs"]) cpSync(join(src, "scripts", f), join(work, "scripts", f));
symlinkSync(join(src, "node_modules"), join(work, "node_modules"));

const deploy = (extra, envLocal) => {
  rmSync(log, { force: true });
  rmSync(join(work, "dist"), { recursive: true, force: true });
  rmSync(join(work, ".env.local"), { force: true });
  if (envLocal !== undefined) writeFileSync(join(work, ".env.local"), envLocal);
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH}` };
  for (const k of Object.keys(env)) if (k.startsWith("VITE_")) delete env[k];
  const r = spawnSync("node", ["scripts/deploy.mjs"], { cwd: work, encoding: "utf8", env: { ...env, ...extra } });
  const calls = existsSync(log) ? readFileSync(log, "utf8") : "";
  return { ...r, calls };
};

// (2) guard
for (const [name, extra] of [
  ["missing project id", {}],
  ["demo project id", { VITE_FIREBASE_PROJECT_ID: "demo-climbing-inc" }],
  ["other project id", { VITE_FIREBASE_PROJECT_ID: "other-project" }],
]) {
  const r = deploy(extra);
  check(`D2 refuses with ${name}`, r.status !== 0 && r.calls === "", `status=${r.status} calls=${r.calls}`);
}

// (2b) the .env.local path
const e1 = deploy({}, "VITE_FIREBASE_PROJECT_ID=demo-climbing-inc\n");
check("D2 refuses with a demo id in .env.local", e1.status !== 0 && e1.calls === "", `status=${e1.status} calls=${e1.calls}`);
const e2 = deploy({}, "VITE_FIREBASE_PROJECT_ID=climbing-inc\nVITE_FIREBASE_API_KEY=k\n");
check("D2 deploys with climbing-inc in .env.local and no env var",
  e2.status === 0 && e2.calls.trim() === "deploy --only hosting --project climbing-inc", `status=${e2.status} calls=${e2.calls}\n${e2.stderr}`);

// (3) deploy with matching id; the emulator host of the caller is ignored
const ok = deploy({
  VITE_FIREBASE_PROJECT_ID: "climbing-inc",
  VITE_FIREBASE_API_KEY: "test-key",
  VITE_FIREBASE_AUTH_DOMAIN: "climbing-inc.firebaseapp.com",
  VITE_FIREBASE_APP_ID: "test-app",
  VITE_AUTH_EMULATOR_HOST: authHost,
  VITE_FIRESTORE_EMULATOR_HOST: firestoreHost,
  VITE_TEST_SIGNIN: "1", // A36: the deploy build ignores the flag of the caller
});
check("D3 deploy exits 0", ok.status === 0, `status=${ok.status}\n${ok.stdout}${ok.stderr}`);
check("D3 firebase called once with deploy --only hosting and the project",
  ok.calls.trim() === "deploy --only hosting --project climbing-inc", JSON.stringify(ok.calls));
const assets = existsSync(join(work, "dist/assets")) ? readdirSync(join(work, "dist/assets")).filter((f) => f.endsWith(".js")) : [];
const bundle = assets.map((f) => readFileSync(join(work, "dist/assets", f), "utf8")).join("\n");
check("D3 bundle exists", bundle.length > 0);
// The build inlines the env object of the app; the emulator host must be empty.
check("D3 bundle sets no emulator host", bundle.includes("VITE_AUTH_EMULATOR_HOST:``") && !bundle.includes(`${authHost}\`,V`));
check("D3 bundle sets no Firestore emulator host", bundle.includes("VITE_FIRESTORE_EMULATOR_HOST:``") && !bundle.includes(`VITE_FIRESTORE_EMULATOR_HOST:\`${firestoreHost}\``));

// (4) the Basecamp data check stops the deploy
const goodEnv = { VITE_FIREBASE_PROJECT_ID: "climbing-inc", VITE_FIREBASE_API_KEY: "test-key", VITE_FIREBASE_AUTH_DOMAIN: "climbing-inc.firebaseapp.com", VITE_FIREBASE_APP_ID: "test-app" };
const bcFile = join(root, "data/basecamp/basecamp.json");
const bcGood = readFileSync(bcFile, "utf8");
writeFileSync(bcFile, JSON.stringify({ ...JSON.parse(bcGood), setup: { base_location_id: "none", locations: [] } }));
const bad = deploy(goodEnv);
check("D4 refuses when the Basecamp data check fails", bad.status !== 0 && bad.calls === "", `status=${bad.status} calls=${bad.calls}`);
writeFileSync(bcFile, bcGood);
// (5) the plan data check stops the deploy
const planFile = join(root, "data/plan/plan.json");
const planGood = readFileSync(planFile, "utf8");
writeFileSync(planFile, JSON.stringify({ strategy: { ...JSON.parse(planGood).strategy, how_it_works: [] } }));
const badPlan = deploy(goodEnv);
check("D5 refuses when the plan data check fails", badPlan.status !== 0 && badPlan.calls === "", `status=${badPlan.status} calls=${badPlan.calls}`);
writeFileSync(planFile, planGood);
check("A36 the deploy bundle holds no test sign-in hook", !bundle.includes("__testSignIn"));
check("D3 bundle holds the real web config", bundle.includes("VITE_FIREBASE_PROJECT_ID:`climbing-inc`") && bundle.includes("VITE_FIREBASE_API_KEY:`test-key`"));

rmSync(dir, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
