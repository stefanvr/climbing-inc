import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";

// The web config of a real Firebase project replaces these demo defaults
// through VITE_FIREBASE_* variables (see README.md). No code change is needed.
const env = import.meta.env;
const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY ?? "demo-api-key",
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? "demo-climbing-inc.firebaseapp.com",
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? "demo-climbing-inc",
  appId: env.VITE_FIREBASE_APP_ID ?? "demo-app-id",
});

export const auth = getAuth(app);

// The dev server uses the Auth emulator. A build uses it only when
// VITE_AUTH_EMULATOR_HOST is set (the check sets it).
const emulatorHost: string | undefined =
  env.VITE_AUTH_EMULATOR_HOST ?? (env.DEV ? "127.0.0.1:9099" : undefined);
if (emulatorHost) connectAuthEmulator(auth, `http://${emulatorHost}`, { disableWarnings: true });
