// The environment of every build that `npm test` makes: the demo Firebase config and the emulator hosts.
// Vite lets the process environment win over .env.local, so these values hold whatever .env.local says.
// The project values are the demo defaults of src/firebase.ts; the emulator ports come from scripts/emulator-ports.mjs.
import { viteEmulatorEnv } from "./emulator-ports.mjs";

export const demoBuildEnv = {
  VITE_FIREBASE_API_KEY: "demo-api-key",
  VITE_FIREBASE_AUTH_DOMAIN: "demo-climbing-inc.firebaseapp.com",
  VITE_FIREBASE_PROJECT_ID: "demo-climbing-inc",
  VITE_FIREBASE_APP_ID: "demo-app-id",
  ...viteEmulatorEnv, // the emulator hosts of this machine (scripts/emulator-ports.mjs)
  VITE_TEST_SIGNIN: "1", // the test sign-in hook (A36); no other build sets it
};
