// The environment of every build that `npm test` makes: the demo Firebase config and the emulator hosts.
// Vite lets the process environment win over .env.local, so these values hold whatever .env.local says.
// The emulator hosts are the check ports of firebase.test.json (scripts/test-ports.mjs).
import { testAuthHost, testFirestoreHost } from "./test-ports.mjs";

export const demoBuildEnv = {
  VITE_FIREBASE_API_KEY: "demo-api-key",
  VITE_FIREBASE_AUTH_DOMAIN: "demo-climbing-inc.firebaseapp.com",
  VITE_FIREBASE_PROJECT_ID: "demo-climbing-inc",
  VITE_FIREBASE_APP_ID: "demo-app-id",
  VITE_AUTH_EMULATOR_HOST: testAuthHost,
  VITE_FIRESTORE_EMULATOR_HOST: testFirestoreHost,
  VITE_TEST_SIGNIN: "1", // the test sign-in hook (A36); no other build sets it
};
