import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInWithCustomToken } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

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
// The dev server talks to the emulators on the host name of the page (localhost or 127.0.0.1), so the sign-in
// redirect frame is same-site with the page; the port stays as configured. A build keeps its explicit host.
const emulatorAt = (configured: string | undefined, fallback: string): string | undefined => {
  if (!env.DEV) return configured;
  return `${location.hostname}:${(configured ?? fallback).split(":")[1]}`;
};
const emulatorHost = emulatorAt(env.VITE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
if (emulatorHost) connectAuthEmulator(auth, `http://${emulatorHost}`, { disableWarnings: true });

// A36: the build that `npm test` makes (scripts/demo-env.mjs sets the flag) holds one test sign-in hook. The checks
// pass it a custom token of the Auth emulator. Vite removes this block from every other build.
if (import.meta.env.VITE_TEST_SIGNIN === "1") {
  (window as unknown as { __testSignIn: (token: string) => Promise<unknown> }).__testSignIn = (token) =>
    signInWithCustomToken(auth, token);
}

// Cloud Firestore holds the record of the climber. The dev server and the
// check use the Firestore emulator, as with Auth.
export const db = getFirestore(app);
const firestoreHost = emulatorAt(env.VITE_FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080");
if (firestoreHost) {
  const [host, port] = firestoreHost.split(":");
  connectFirestoreEmulator(db, host, Number(port));
}
