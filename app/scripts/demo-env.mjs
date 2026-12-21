// The environment of every build that `npm test` makes: the demo Firebase config and the emulator hosts.
// Vite lets the process environment win over .env.local, so these values hold whatever .env.local says.
// The values are the demo defaults of src/firebase.ts.
export const demoBuildEnv = {
  VITE_FIREBASE_API_KEY: "demo-api-key",
  VITE_FIREBASE_AUTH_DOMAIN: "demo-climbing-inc.firebaseapp.com",
  VITE_FIREBASE_PROJECT_ID: "demo-climbing-inc",
  VITE_FIREBASE_APP_ID: "demo-app-id",
  VITE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  VITE_FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  VITE_TEST_SIGNIN: "1", // the test sign-in hook (A36); no other build sets it
};
