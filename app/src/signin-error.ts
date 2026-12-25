// Maps a Firebase Auth error code to what the sign-in screen shows.
export type SignInProblem = { message: string; code: string | null } | null;

// The user closed Google without signing in: no error is shown.
const CANCEL = new Set([
  "auth/user-cancelled",
  "auth/popup-closed-by-user",
  "auth/cancelled-popup-request",
  "auth/redirect-cancelled-by-user",
]);

// The browser blocks the storage or cookies that the redirect flow needs.
const STORAGE = new Set([
  "auth/web-storage-unsupported",
  "auth/operation-not-supported-in-this-environment",
  "auth/missing-initial-state",
]);

export const MSG_NETWORK = "No internet connection. Check it and try again.";
export const MSG_STORAGE = "This browser blocks the storage that sign-in needs. Allow cookies for this site, or use another browser.";
// The redirect came back with no result and no error, after a sign-in that this tab started (A39).
export const MSG_EMPTY = "Sign-in did not finish. Try again, or allow cookies for this site.";
export const MSG_OTHER = "Sign-in did not work. Try again later.";

export function describeSignInError(e: unknown): SignInProblem {
  const code = typeof (e as { code?: unknown })?.code === "string" ? (e as { code: string }).code : "unknown";
  if (CANCEL.has(code)) return null;
  if (code === "auth/network-request-failed") return { message: MSG_NETWORK, code };
  if (STORAGE.has(code)) return { message: MSG_STORAGE, code };
  return { message: MSG_OTHER, code };
}

// A39: an empty redirect result shows a message only after a sign-in that this tab started, and only for a signed-out visitor.
export function describeEmptyResult(started: boolean, signedIn: boolean): SignInProblem {
  return started && !signedIn ? { message: MSG_EMPTY, code: null } : null;
}
