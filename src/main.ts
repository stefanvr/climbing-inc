import "./style.css";
import { GoogleAuthProvider, getRedirectResult, onAuthStateChanged, signInWithRedirect, signOut, type User } from "firebase/auth";
import { auth } from "./firebase";
import { GROUPS, firstRoute, groupOf, routeFromHash, viewLabel } from "./routes";
import { describeSignInError, type SignInProblem } from "./signin-error";
import { registerSW } from "virtual:pwa-register";

registerSW({ immediate: true });

// PROVISIONAL: app name
const APP_NAME = "climbing-inc";
// PROVISIONAL: the one line on what the app does (from concept/00.training-inc.md in the inbox)
const TAGLINE = "A climbing training companion that helps you build, follow and understand your training.";

const bar = document.getElementById("bar")!;
const app = document.getElementById("app")!;

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

// The state of the sign-in screens. The app shows S1 until both flags are true.
const state = {
  authKnown: false,
  redirectKnown: false,
  user: null as User | null,
  opening: false, // S3: the page is leaving for Google
  problem: null as SignInProblem, // S4
  signedOutNote: false, // S6: "You are signed out."
  signOutError: false, // S6: the sign-out failed, the user stays signed in
};

// The alert and the status line are live regions. They stay in the page and receive their text after
// they are in place, so a screen reader announces the text. Each screen moves them to the place it needs.
const alertEl = el("div", { class: "alert", role: "alert", tabindex: "-1" });
const statusEl = el("p", { class: "status-line", role: "status" });

type Focus = "heading" | "alert" | null;
let pendingFocus: Focus = null;

function applyLive(): void {
  const showUser = !!state.user;
  const alertKids: El[] = showUser
    ? (state.signOutError ? [el("p", {}, ["Sign-out did not work. Try again."])] : [])
    : (state.problem ? [el("p", {}, [state.problem.message]), el("small", {}, [state.problem.code])] : []);
  alertEl.replaceChildren(...alertKids);
  const loading = !state.authKnown || !state.redirectKnown;
  statusEl.textContent = loading ? "Signing in…" : (!showUser && state.signedOutNote ? "You are signed out." : "");
  if (pendingFocus === "alert" && alertKids.length) alertEl.focus();
  else if (pendingFocus === "heading") {
    const h = app.querySelector("h1");
    if (h) { h.setAttribute("tabindex", "-1"); h.focus(); }
  }
  pendingFocus = null;
}

function startSignIn(): void {
  state.opening = true;
  state.problem = null;
  state.signedOutNote = false;
  render();
  signInWithRedirect(auth, new GoogleAuthProvider()).catch((e) => {
    console.error("Sign-in failed:", e);
    state.opening = false;
    state.problem = describeSignInError(e);
    render(state.problem ? "alert" : null);
  });
}

function startSignOut(): void {
  state.signOutError = false;
  signOut(auth).then(
    () => { state.problem = null; state.signedOutNote = true; render("heading"); },
    (e) => { console.error("Sign-out failed:", e); state.signOutError = true; render("alert"); },
  );
}

function renderBarPlain(): void {
  bar.replaceChildren(el("header", { class: "top" }, [el("span", { class: "brand" }, [APP_NAME])]));
}

function renderNav(route: string): void {
  const cur = groupOf(route);
  const main = el("div", { class: "row main" }, GROUPS.map((g) => {
    const a = el("a", { href: "#" + firstRoute(g) }, [g.label]);
    if (g === cur) a.className = "in-group";
    return a;
  }));
  const sub = el("div", { class: "row sub" }, cur.views.map((v) => {
    const a = el("a", { href: "#" + v.id }, [v.label]);
    if (v.id === route) a.setAttribute("aria-current", "page");
    return a;
  }));
  bar.replaceChildren(el("nav", { class: "top", "aria-label": "Views" }, [main, sub]));
}

function viewProfile(user: User): El[] {
  return [
    el("h1", { class: "view-title" }, ["Profile"]),
    el("div", { class: "profile" }, [
      el("p", {}, [`Signed in as ${user.displayName || user.email}`]),
      el("p", { class: "email" }, [user.email ?? ""]),
      alertEl,
      statusEl,
      Object.assign(el("button", {}, ["Sign out"]), { onclick: startSignOut }),
    ]),
  ];
}

function viewEmpty(label: string): El[] {
  return [el("h1", { class: "view-title" }, [label]), el("p", { class: "empty" }, [`${label} comes in a later version.`])];
}

function renderSignedIn(user: User): void {
  const route = routeFromHash(location.hash);
  renderNav(route);
  app.replaceChildren(...(route === "profile" ? viewProfile(user) : viewEmpty(viewLabel(route))));
  document.title = `${viewLabel(route)} · ${APP_NAME}`;
}

function render(focus: Focus = null): void {
  document.title = APP_NAME;
  if (focus) pendingFocus = focus;
  setTimeout(applyLive, 0);
  if (!state.authKnown || !state.redirectKnown) {
    // S1
    renderBarPlain();
    app.replaceChildren(el("div", { class: "loading" }, [el("span", { class: "spinner", "aria-hidden": "true" }), statusEl]));
    return;
  }
  if (state.user) return renderSignedIn(state.user);
  // S2, S3, S4, S6
  renderBarPlain();
  const b = el("button", { class: "primary" }, [state.opening ? "Opening Google…" : "Sign in with Google"]) as HTMLButtonElement;
  b.disabled = state.opening;
  b.onclick = startSignIn;
  app.replaceChildren(el("h1", {}, [APP_NAME]), el("p", { class: "tagline" }, [TAGLINE]), statusEl, alertEl, b);
}

window.addEventListener("hashchange", () => {
  if (!state.user) return;
  state.signOutError = false;
  render("heading");
});

// Back from Google can restore this page from the back-forward cache with the button still disabled.
window.addEventListener("pageshow", (e) => {
  if (e.persisted && state.opening) { state.opening = false; render(); }
});

// After the return from Google, getRedirectResult reports a failure, and onAuthStateChanged reports the user.
// A failure shows only while the user is signed out: it never outlives a sign-in.
let focusAfter: Focus = null;
getRedirectResult(auth)
  .catch((e) => {
    console.error("Sign-in by redirect failed:", e);
    if (!state.user) { state.problem = describeSignInError(e); if (state.problem) focusAfter = "alert"; }
  })
  .finally(() => { state.redirectKnown = true; render(focusAfter); });

onAuthStateChanged(auth, (user) => {
  state.authKnown = true;
  state.user = user;
  if (user) { state.problem = null; state.signedOutNote = false; state.signOutError = false; state.opening = false; focusAfter = null; }
  render();
});

render();
