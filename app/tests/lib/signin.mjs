// Sign-in of the browser checks other than app-shell (A36). The check makes a custom token of the Auth emulator
// with firebase-admin and hands it to the test hook of the app (src/firebase.ts), which only the build of
// `npm test` holds. The user record carries the display name and the email, as after the Google sign-in.
// Needs FIREBASE_AUTH_EMULATOR_HOST (set by `firebase emulators:exec`) and a page that shows the app.
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const adminAuth = getAuth(initializeApp({ projectId: "demo-climbing-inc" }, "signin-helper"));

export const signIn = async (page, name, email, timeout = 8000) => {
  const user = await adminAuth.getUserByEmail(email).then(
    (u) => adminAuth.updateUser(u.uid, { displayName: name }),
    () => adminAuth.createUser({ email, displayName: name, emailVerified: true }),
  );
  const token = await adminAuth.createCustomToken(user.uid);
  await page.waitForFunction(() => typeof window.__testSignIn === "function", null, { timeout });
  await page.evaluate((t) => window.__testSignIn(t), token);
  await page.getByRole("heading", { name: "Profile", level: 1 }).waitFor({ timeout });
};
