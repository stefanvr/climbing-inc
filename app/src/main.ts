import "./style.css";
import { GoogleAuthProvider, getRedirectResult, onAuthStateChanged, signInWithRedirect, signOut, type User } from "firebase/auth";
import { auth, db } from "./firebase";
import { GROUPS, firstRoute, groupOf, isPublic, namesView, routeFromHash, viewLabel } from "./routes";
import { describeEmptyResult, describeSignInError, type SignInProblem } from "./signin-error";
import type { FitnessCatalog, TrainingCatalog } from "./catalog";
import { renderFitness, renderTraining } from "./catalog-view";
import { visitedSlugs, type Gym } from "./gym";
import { renderGyms } from "./gym-view";
import { todayOf, type Basecamp } from "./basecamp";
import { renderNoRecord, renderProfile, renderSetup } from "./basecamp-view";
import { renderNoPlan, renderNoPlanning, renderNoProgram, renderNoSchedule, renderPlanning, renderProgram, renderSchedule, renderStrategy, renderWarmupRoutines } from "./plan-view";
import type { Plan } from "./plan";
import { renderProgress } from "./progression-view";
import { renderAvailableRoutes, renderAvailableRoutesFailed } from "./gym-routes-view";
import { todayGate } from "./today";
import { renderNoToday, showToday, type TodayInstance } from "./today-view";
import { dayStore } from "./today-store";
import type { DayStore } from "./today-log";
import { showSession, type SessionInstance } from "./session-view";
import { sessionStore } from "./session-store";
import { routeStore } from "./route-log-store";
import { showMeasure, type MeasureInstance } from "./measure-view";
import { showStats, type StatsInstance } from "./stats-view";
import { statsStore } from "./stats-store";
import type { StatsStore } from "./stats";
import { showEffort, type EffortInstance } from "./effort-view";
import { effortStore } from "./effort-store";
import { showTrends, type TrendsInstance } from "./trends-view";
import { trendsStore } from "./trends-store";
import type { TrendsStore } from "./trends";
import type { EffortStore } from "./effort";
import { newChoice, type PeriodChoice } from "./period";
import { measureStore } from "./measure-store";
import { measureGate, type MeasureForm, type MeasureStore } from "./measure";
import { showNotes, type NotesInstance } from "./training-view";
import { noteStore } from "./training-store";
import type { AutoTarget, DateDraft, NoteStore } from "./training-notes";
import type { RouteDraft, RouteStore } from "./route-log";
import { sessionRecords, type SessionForm, type SessionStore } from "./session";
import { replaceKeepingFocus } from "./keep-focus";
import { LAST_WALL_KEY, STORED_NEWER, gymLogs, type GymLog, type GymRouteList } from "./gym-routes";
import { collection, doc, getDoc, getDocsFromServer, runTransaction } from "firebase/firestore";
import trainingCatalog from "../../data/catalog/training-catalog.json";
import fitnessCatalog from "../../data/catalog/fitness-catalog.json";
import gymList from "../../data/catalog/gyms.json";
// The mapping files of the day import (concept/05-import.md): the same files as the seed import.
import map8a from "../../data/import/mapping/8a.json";
import mapToplogger from "../../data/import/mapping/toplogger.json";
import mapExercises from "../../data/import/mapping/exercises.json";
import mapCommentTags from "../../data/import/mapping/comment-tags.json";
import type { ImportMaps } from "./route-import";
// The catalog that the automatic notes of a saved import use (concept/04-track/training.md, Automatic notes): the skills with their drills.
const autoCatalog = trainingCatalog as { skills: { id: string; drills: string[] }[]; drills: { id: string }[] };
const autoNotesOf = (notes: NoteStore): AutoTarget => ({ notes, skills: autoCatalog.skills.map((s) => ({ id: s.id, drills: s.drills })), order: [...autoCatalog.skills, ...autoCatalog.drills].map((x) => x.id) });
const importMaps = { m8a: map8a, mtl: mapToplogger, exercises: mapExercises, commentTags: mapCommentTags } as unknown as ImportMaps;
// The exercise pictures (data/catalog/pictures/<exercise-id>.webp) are served read-only as hashed files of the build (C32).
const pictureUrls = import.meta.glob("../../data/catalog/pictures/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const pictureUrl = (id: string): string => pictureUrls[`../../data/catalog/pictures/${id}.webp`];
import { startUpdates } from "./update";
import { mountStopwatch } from "./stopwatch-view";
import { mountHelpers } from "./helpers-view";
import { cheatSheet } from "./cheat-sheet";
import { renderCheatSheet } from "./cheat-sheet-view";

startUpdates();

// The dock with the stopwatch (concept/04-track/index.md, Stopwatch): one for the whole app, outside the views. It shows on Today and Measure.
const stopwatch = mountStopwatch();

// The dock of helpers (concept/04-track/helpers.md): Warm-up, Available routes and Cheat sheet. It shows on Session and Training. Each dialog is built
// when it opens and again after each render that comes from a read, so a dialog that opened while the data loaded fills in.
const helpers = mountHelpers({
  build: (id) => (id === "warmup" ? warmupDialog() : id === "cheat" ? cheatSheetDialog() : state.user ? availableRoutesDialog(state.user) : []),
  // G31: Available routes reads the logs each time it opens; a close drops them.
  opened: (id) => { if (id === "routes") { state.gymLogs = undefined; state.gymLogsAsked = false; } },
  closed: (id) => { if (id === "routes") { state.gymLogs = undefined; state.gymLogsAsked = false; } },
});

const APP_NAME = "climbing-inc";
const TAGLINE = "A climbing training companion that helps you build, follow and understand your training.";

const bar = document.getElementById("bar")!;
// The sticky date bar and period picker stick 12 px below the top bar, whose height changes with the width (style.css, --topbar-h).
// #bar has display: contents, so the top bar element inside it is measured; a render replaces that element.
const topBarSize = new ResizeObserver(() => {
  document.documentElement.style.setProperty("--topbar-h", `${bar.firstElementChild?.getBoundingClientRect().height ?? 0}px`);
});
const watchTopBar = (): void => {
  topBarSize.disconnect();
  if (bar.firstElementChild) topBarSize.observe(bar.firstElementChild);
};
new MutationObserver(watchTopBar).observe(bar, { childList: true });
watchTopBar();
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
  // The climber's record (B8, B12): undefined while it loads, null when none exists, "failed" when the read failed.
  record: undefined as Basecamp | null | "failed" | undefined,
  recordUid: null as string | null,
  // The climber's plan record (P5, P6): the same states as the Basecamp record.
  plan: undefined as Plan | null | "failed" | undefined,
  // The climber's gym route lists (G3, G8): undefined while they load, "failed" when the read failed.
  gymLists: undefined as GymRouteList[] | "failed" | undefined,
  // The climber's logs for Available routes (G31): read each time the dialog opens. undefined while they load or when the dialog is closed, "failed" when
  // the read failed. `gymLogsAsked` keeps one read for one show.
  gymLogs: undefined as GymLog[] | "failed" | undefined,
  gymLogsAsked: false,
  // The Track date (concept/04-track/index.md): the date that the climber browsed to on Today or Session. null shows the current
  // date. It stays inside the group Track; leaving the group resets it.
  trackDate: null as string | null,
  // The nodes of Today and the day store of the signed-in user. A render that comes from another read gets the same nodes (T10).
  today: null as TodayInstance | null,
  dayStore: null as { uid: string; store: DayStore } | null,
  // The same for Session: its nodes, the session store of the signed-in user, and the unsaved input by date (S13), which lives
  // as long as the app and is not kept for another account.
  session: null as SessionInstance | null,
  // The routes below the session form: their store and their unsaved input by date, with the same life.
  // The training notes (Track › Training) share the route store (the notes read the routes of the date, and a route delete unlinks them)
  // and have their store and unsaved input with the same life.
  sessionStore: null as { uid: string; store: SessionStore; drafts: Map<string, SessionForm>; routes: RouteStore; routeDrafts: Map<string, RouteDraft>; notes: NoteStore; noteDrafts: Map<string, DateDraft>; measures: MeasureStore; measureDrafts: Map<string, MeasureForm> } | null,
  training: null as NotesInstance | null,
  measure: null as MeasureInstance | null,
  // Analyse › Stats: its nodes and the store of the signed-in user. The nodes live while the view shows.
  stats: null as StatsInstance | null,
  statsStore: null as { uid: string; store: StatsStore } | null,
  // Analyse › Effort: the same.
  effort: null as EffortInstance | null,
  effortStore: null as { uid: string; store: EffortStore } | null,
  // Analyse › Trends: the same.
  trends: null as TrendsInstance | null,
  trendsStore: null as { uid: string; store: TrendsStore } | null,
  // The period choice that Stats, Effort and Trends share (concept/06-analyse.md, The shared choice). It lives while the route is in the group Analyse.
  period: null as PeriodChoice | null,
};

// Reads climbers/{uid} of the signed-in user, once per sign-in. The view shows only its heading until the read ends.
function loadRecord(user: User | null): void {
  if (!user) { state.record = undefined; state.plan = undefined; state.gymLists = undefined; state.gymLogs = undefined; state.gymLogsAsked = false; state.recordUid = null; state.today = null; state.dayStore = null; state.session = null; state.training = null; state.measure = null; state.stats = null; state.statsStore = null; state.effort = null; state.effortStore = null; state.trends = null; state.trendsStore = null; state.period = null; state.sessionStore = null; state.trackDate = null; return; }
  if (state.recordUid === user.uid) return;
  state.recordUid = user.uid;
  state.record = undefined;
  state.plan = undefined;
  state.gymLists = undefined;
  // getDocsFromServer: without a network, getDocs would answer from the cache with an empty list.
  getDocsFromServer(collection(db, "climbers", user.uid, "gymRouteLists")).then(
    (snap) => { if (state.recordUid !== user.uid) return; state.gymLists = snap.docs.map((d) => d.data() as GymRouteList); render(); },
    (e) => { console.error("Reading the gym route lists failed:", e); if (state.recordUid === user.uid) { state.gymLists = "failed"; render(); } },
  );
  getDoc(doc(db, "plans", user.uid)).then(
    (snap) => { if (state.recordUid !== user.uid) return; state.plan = snap.exists() ? (snap.data() as Plan) : null; render(); },
    (e) => { console.error("Reading the plan record failed:", e); if (state.recordUid === user.uid) { state.plan = "failed"; render(); } },
  );
  getDoc(doc(db, "climbers", user.uid)).then(
    (snap) => { if (state.recordUid !== user.uid) return; state.record = snap.exists() ? (snap.data() as Basecamp) : null; render(); },
    (e) => { console.error("Reading the Basecamp record failed:", e); if (state.recordUid === user.uid) { state.record = "failed"; render(); } },
  );
}

// The shell reads the clock once here and passes the date on. The check sets the date with ?today=YYYY-MM-DD (the test hook of B2).
const today = (): string => todayOf(new URLSearchParams(location.search).get("today"), new Date());

// The record part of Profile and Setup: nothing while loading or after a failed read.
function recordView(route: string): El[] {
  const r = state.record;
  if (r === undefined || r === "failed") return [];
  if (r === null) return [renderNoRecord()];
  return route === "profile" ? renderProfile(r, today()) : renderSetup(r);
}

// The record part of Strategy: nothing while loading or after a failed read.
function planView(): El[] {
  const p = state.plan;
  if (p === undefined || p === "failed") return [];
  if (p === null) return [renderNoPlan()];
  return renderStrategy(p);
}

// The record part of Program: nothing while loading or after a failed read.
function programView(): El[] {
  const p = state.plan;
  if (p === undefined || p === "failed") return [];
  if (p === null || !p.program) return [renderNoProgram()];
  return renderProgram(p.program, fitnessCatalog as FitnessCatalog, p.planning, today());
}

// The record part of Schedule: nothing while loading or after a failed read.
function scheduleView(): El[] {
  const p = state.plan;
  if (p === undefined || p === "failed") return [];
  if (p === null || !p.schedule) return [renderNoSchedule()];
  return renderSchedule(p.schedule, p.program, fitnessCatalog as FitnessCatalog, p.planning, today());
}

// The record part of Planning: nothing while loading or after a failed read. Planning reads Program and the Catalog.
function planningView(): El[] {
  const p = state.plan;
  if (p === undefined || p === "failed") return [];
  if (p === null || !p.planning || !p.program) return [renderNoPlanning()];
  return renderPlanning(p.planning, p.program, fitnessCatalog as FitnessCatalog, today(), trainingCatalog as TrainingCatalog);
}

// The record part of Progress: nothing while loading or after a failed read. Progress reads the plan record and the two catalogs.
function progressView(): El[] {
  const p = state.plan;
  if (p === undefined || p === "failed") return [];
  return renderProgress(p, fitnessCatalog as FitnessCatalog, trainingCatalog as TrainingCatalog, today());
}

// The record part of Today: nothing while the plan loads or after a failed read. Today reads the plan record and the Catalog.
function todayView(user: User): El[] {
  const gate = todayGate(state.plan);
  if (gate.show === "nothing") return [];
  if (gate.show === "no-data") return [renderNoToday()];
  const now = today();
  if (state.dayStore?.uid !== user.uid) state.dayStore = { uid: user.uid, store: dayStore(db, user.uid) };
  state.today = showToday(state.today, { plan: gate.plan, cat: fitnessCatalog as FitnessCatalog, date: state.trackDate ?? now, now, store: state.dayStore.store, onDate: (d) => { state.trackDate = d; } });
  return state.today.kids;
}

// The record part of Session: nothing while the plan record or the Basecamp record loads. A failed or missing record gives no
// default focus, or no Location chip: the form still works (concept/04-track/session.md, States).
function sessionView(user: User): El[] {
  const records = sessionRecords(state.plan, state.record);
  if (!records) return [];
  const stores = userStores(user);
  const now = today();
  state.session = showSession(state.session, {
    plan: records.plan, basecamp: records.basecamp, gyms: gymList as Gym[], date: state.trackDate ?? now, now,
    store: stores.store, drafts: stores.drafts,
    routes: stores.routes, routeDrafts: stores.routeDrafts, onDate: (d) => { state.trackDate = d; }, importMaps, autoNotes: autoNotesOf(stores.notes),
  });
  return state.session.kids;
}

// The stores of the signed-in user for Session, Routes, Training and Measure: they live as long as the sign-in.
function userStores(user: User): NonNullable<typeof state.sessionStore> {
  if (state.sessionStore?.uid !== user.uid) {
    state.sessionStore = {
      uid: user.uid, store: sessionStore(db, user.uid), drafts: new Map(), routes: routeStore(db, user.uid), routeDrafts: new Map(),
      notes: noteStore(db, user.uid), noteDrafts: new Map(), measures: measureStore(db, user.uid), measureDrafts: new Map(),
    };
  }
  return state.sessionStore;
}

// Training: the notes of the Track date. It needs no plan and no Basecamp record.
function trainingNotesView(user: User): El[] {
  const stores = userStores(user);
  const now = today();
  state.training = showNotes(state.training, {
    catalog: trainingCatalog as { skills: { id: string; title: string; drills: string[] }[]; drills: { id: string; title: string }[] }, date: state.trackDate ?? now, now,
    store: stores.notes, routes: stores.routes, drafts: stores.noteDrafts, onDate: (d) => { state.trackDate = d; }, maps: importMaps,
  });
  return state.training.kids;
}

// Measure: the test values of the Track date. It reads the program of the plan record and the Catalog: nothing while the plan loads or
// after a failed read; a plan without a Program shows the line of Program.
function measureView(user: User): El[] {
  const gate = measureGate(state.plan);
  if (gate.show === "nothing") return [];
  if (gate.show === "no-program") return [renderNoProgram()];
  const now = today();
  state.measure = showMeasure(state.measure, { program: gate.program, cat: fitnessCatalog as FitnessCatalog, date: state.trackDate ?? now, now, store: userStores(user).measures, drafts: userStores(user).measureDrafts, onDate: (d) => { state.trackDate = d; } });
  return state.measure.kids;
}

const analysePeriod = (): PeriodChoice => (state.period ??= newChoice());

// Effort: the plan record and the day records of the chosen period, which Effort reads itself, and the Catalog.
function effortView(user: User): El[] {
  if (state.effortStore?.uid !== user.uid) state.effortStore = { uid: user.uid, store: effortStore(db, user.uid) };
  state.effort = showEffort(state.effort, { store: state.effortStore.store, cat: fitnessCatalog as FitnessCatalog, now: today(), choice: analysePeriod() });
  return state.effort.kids;
}
// Trends: the plan record and the measures of the chosen period, which Trends reads itself, and the Catalog.
function trendsView(user: User): El[] {
  if (state.trendsStore?.uid !== user.uid) state.trendsStore = { uid: user.uid, store: trendsStore(db, user.uid) };
  state.trends = showTrends(state.trends, { store: state.trendsStore.store, cat: fitnessCatalog as FitnessCatalog, now: today(), choice: analysePeriod() });
  return state.trends.kids;
}

// Stats: the logged routes of the climber, across all dates, and the test dates of the plan record, which Stats reads itself.
function statsView(user: User): El[] {
  if (state.statsStore?.uid !== user.uid) state.statsStore = { uid: user.uid, store: statsStore(db, user.uid) };
  state.stats = showStats(state.stats, { store: state.statsStore.store, now: today(), choice: analysePeriod() });
  return state.stats.kids;
}

// The content of Available routes: nothing while the lists or the logs load (the dialog shows "Loading…"). The import is the one client write of the app (G4).
function availableRoutesDialog(user: User): El[] {
  const lists = state.gymLists;
  if (lists === undefined) return [];
  if (lists === "failed") return renderAvailableRoutesFailed();
  // G31: the logs are read each time the dialog opens. A render that comes from another read finds them in the state.
  if (!state.gymLogsAsked) {
    state.gymLogsAsked = true;
    getDocsFromServer(collection(db, "climbers", user.uid, "routes")).then(
      (snap) => { if (state.recordUid !== user.uid || !state.gymLogsAsked) return; state.gymLogs = gymLogs(snap.docs.map((d) => ({ id: d.id, data: d.data() as unknown }))); render(); },
      (e) => { console.error("Reading the logs for Available routes failed:", e); if (state.recordUid === user.uid && state.gymLogsAsked) { state.gymLogs = "failed"; render(); } },
    );
  }
  if (state.gymLogs === undefined) return [];
  const save = async (list: GymRouteList): Promise<void> => {
    // A transaction, not setDoc: without a server setDoc stays pending and the write lands later, but a transaction
    // rejects and writes nothing. It also reads the stored list, so an older import never replaces a newer one.
    const ref = doc(db, "climbers", user.uid, "gymRouteLists", list.gym);
    await runTransaction(db, async (tx) => {
      const stored = await tx.get(ref);
      // The same compare as the rules: both dates have one form (whole seconds and Z), so a text compare is a time compare.
      if (stored.exists() && (stored.data() as GymRouteList).extracted_at > list.extracted_at) throw Object.assign(new Error("The stored list is newer."), { code: STORED_NEWER });
      tx.set(ref, list);
    }, { maxAttempts: 2 });
    if (state.recordUid !== user.uid || !Array.isArray(state.gymLists)) return;
    // In place: the array is the key of the view (renderAvailableRoutes), and a new array would start a new view.
    const at = state.gymLists.findIndex((l) => l.gym === list.gym);
    if (at >= 0) state.gymLists[at] = list; else state.gymLists.push(list);
  };
  return renderAvailableRoutes({ lists, gyms: gymList as Gym[], now: today(), logs: state.gymLogs === "failed" ? null : state.gymLogs, save, lastWall: readLastWall(), onWall: keepLastWall });
}

// H7: the wall chosen last stays on this device (the browser storage), not in the database. A release keeps "no wall". A blocked storage keeps nothing.
function readLastWall(): string | null {
  try { return localStorage.getItem(LAST_WALL_KEY); } catch { return null; }
}
function keepLastWall(wall: string | null): void {
  try { if (wall === null) localStorage.removeItem(LAST_WALL_KEY); else localStorage.setItem(LAST_WALL_KEY, wall); } catch { /* storage blocked: the wall is not kept */ }
}

// The content of Warm-up (H4, H5): the warm-up routines of Program with the dose of the Track date, as Program shows them for today. Nothing
// while the plan record loads (the dialog shows "Loading…").
function warmupDialog(): El[] {
  const p = state.plan;
  if (p === undefined) return [];
  if (p === "failed") return [el("p", { class: "empty" }, ["The plan did not load. Try again later."])]; // PROVISIONAL: the wording (helpers.md)
  if (p === null || !p.program) return [renderNoProgram()];
  return renderWarmupRoutines(p.program, fitnessCatalog as FitnessCatalog, p.planning, state.trackDate ?? today(), "h3");
}

// The content of Cheat sheet (H11, H12): the words of a route comment from the mapping of the import, with the drills of the Training catalog. It
// reads no record, so it needs no loading state.
function cheatSheetDialog(): El[] {
  return renderCheatSheet(cheatSheet(importMaps, trainingCatalog as unknown as TrainingCatalog));
}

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
    : (state.problem ? [el("p", {}, [state.problem.message]), ...(state.problem.code ? [el("small", {}, [state.problem.code])] : [])] : []);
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

// The hash of the view picked while signed out survives the trip to Google.
const RETURN_KEY = "climbing-inc.returnHash";
function rememberHash(): void {
  try {
    if (namesView(location.hash)) sessionStorage.setItem(RETURN_KEY, location.hash);
    else sessionStorage.removeItem(RETURN_KEY);
  } catch { /* storage blocked: the user lands on the default view */ }
}
function forgetHash(): void {
  try { sessionStorage.removeItem(RETURN_KEY); } catch { /* storage blocked */ }
}
function restoreHash(): void {
  try {
    const h = sessionStorage.getItem(RETURN_KEY);
    if (h === null) return;
    sessionStorage.removeItem(RETURN_KEY);
    if (!namesView(location.hash)) history.replaceState(null, "", location.pathname + location.search + h);
  } catch { /* storage blocked */ }
}

// A39: the tab remembers that it started a sign-in, until the page reads it after the return.
const STARTED_KEY = "climbing-inc.signInStarted";
function markStarted(on: boolean): void {
  try { if (on) sessionStorage.setItem(STARTED_KEY, "1"); else sessionStorage.removeItem(STARTED_KEY); } catch { /* storage blocked: nothing shows */ }
}
function takeStarted(): boolean {
  try {
    const started = sessionStorage.getItem(STARTED_KEY) !== null;
    sessionStorage.removeItem(STARTED_KEY);
    return started;
  } catch { return false; }
}

function startSignIn(): void {
  rememberHash();
  markStarted(true);
  state.opening = true;
  state.problem = null;
  state.signedOutNote = false;
  render();
  signInWithRedirect(auth, new GoogleAuthProvider()).catch((e) => {
    console.error("Sign-in failed:", e);
    markStarted(false);
    state.opening = false;
    state.problem = describeSignInError(e);
    render(state.problem ? "alert" : null);
  });
}

function startSignOut(): void {
  state.signOutError = false;
  const hash = location.hash;
  history.replaceState(null, "", location.pathname + location.search); // the start page is the first signed-out screen
  signOut(auth).then(
    () => { state.problem = null; state.signedOutNote = true;
      render("heading"); },
    (e) => { console.error("Sign-out failed:", e); state.signOutError = true;
      history.replaceState(null, "", location.pathname + location.search + hash); // the user stays on the view with the alert, not on Today
      render("alert"); },
  );
}

function renderBarPlain(): void {
  bar.replaceChildren(el("header", { class: "top" }, [el("span", { class: "brand" }, [APP_NAME])]));
}

// A null route marks nothing and shows no sub-row: the signed-out start page.
// emptySub: the sub-row shows with no items (a private group, signed out).
function renderNav(route: string | null, emptySub = false): void {
  const cur = route === null ? null : groupOf(route);
  const main = el("div", { class: "row main" }, GROUPS.map((g) => {
    const a = el("a", { href: "#" + firstRoute(g) }, [g.label]);
    if (g === cur) a.className = "in-group";
    return a;
  }));
  const sub = el("div", { class: emptySub ? "row sub no-items" : "row sub" }, (emptySub ? [] : cur?.views ?? []).map((v) => {
    const a = el("a", { href: "#" + v.id }, [v.label]);
    if (v.id === route) a.setAttribute("aria-current", "page");
    return a;
  }));
  bar.replaceChildren(el("nav", { class: "top", "aria-label": "Views" }, cur ? [main, sub] : [main]));
}

function viewProfile(user: User): El[] {
  return [
    el("h1", { class: "view-title" }, ["Profile"]),
    // B7, B23: the heading "User", then the account block as a card; the record parts follow.
    el("h2", {}, ["User"]),
    el("div", { class: "profile ex" }, [
      el("p", {}, [`Signed in as ${user.displayName || user.email}`]),
      el("p", { class: "email" }, [user.email ?? ""]),
      alertEl,
      statusEl,
      Object.assign(el("button", {}, ["Sign out"]), { onclick: startSignOut }),
    ]),
    ...recordView("profile"),
  ];
}


// C38: the visited gyms of the signed-in climber, read from the stored sessions and the stored routes.
function visitedReader(user: User): () => Promise<string[]> {
  const s = userStores(user);
  return () => Promise.all([s.store.visited(), s.routes.gyms()]).then((lists) => visitedSlugs(...lists));
}

// The catalog data is bundled into the build (scenarios/catalog.md). The Basecamp and Plan records come from Firestore.
function viewFor(route: string, user: User | null = null): El[] {
  if (route === "training") return [el("h1", { class: "view-title" }, ["Training"]), ...renderTraining(trainingCatalog as TrainingCatalog)];
  // Fitness brings its own h1, the hero title (C27); the name Fitness stays in the tab title.
  if (route === "fitness") return renderFitness(fitnessCatalog as FitnessCatalog, pictureUrl);
  if (route === "setup") return [el("h1", { class: "view-title" }, ["Setup"]), ...recordView("setup")];
  if (route === "strategy") return [el("h1", { class: "view-title" }, ["Strategy"]), ...planView()];
  if (route === "program") return [el("h1", { class: "view-title" }, ["Program"]), ...programView()];
  if (route === "schedule") return [el("h1", { class: "view-title" }, ["Schedule"]), ...scheduleView()];
  if (route === "planning") return [el("h1", { class: "view-title" }, ["Planning"]), ...planningView()];
  if (route === "progress") return [el("h1", { class: "view-title" }, ["Progress"]), ...progressView()];
  if (route === "today" && user) return [el("h1", { class: "view-title" }, ["Today"]), ...todayView(user)];
  if (route === "session" && user) return [el("h1", { class: "view-title" }, ["Session"]), ...sessionView(user)];
  if (route === "training-log" && user) return [el("h1", { class: "view-title" }, ["Training"]), ...trainingNotesView(user)];
  if (route === "measure" && user) return [el("h1", { class: "view-title" }, ["Measure"]), ...measureView(user)];
  if (route === "stats" && user) return [el("h1", { class: "view-title" }, ["Stats"]), ...statsView(user)];
  if (route === "effort" && user) return [el("h1", { class: "view-title" }, ["Effort"]), ...effortView(user)];
  if (route === "trends" && user) return [el("h1", { class: "view-title" }, ["Trends"]), ...trendsView(user)];
  if (route === "location") return [el("h1", { class: "view-title" }, ["Location"]), ...renderGyms(gymList as Gym[], user ? visitedReader(user) : undefined)];
  return [el("h1", { class: "view-title" }, [viewLabel(route)])];
}

function renderSignedIn(user: User): void {
  const route = routeFromHash(location.hash);
  renderNav(route);
  // Leaving Today, Session, Training or Measure drops its nodes: the view reads again when it shows. Leaving the group Track resets the Track date.
  if (route !== "today") state.today = null;
  if (route !== "session") state.session = null;
  if (route !== "training-log") state.training = null;
  if (route !== "measure") state.measure = null;
  if (route !== "stats") state.stats = null;
  if (route !== "effort") state.effort = null;
  if (route !== "trends") state.trends = null;
  if (groupOf(route).id !== "track") state.trackDate = null;
  if (groupOf(route).id !== "analyse") state.period = null; // leaving Analyse resets the period choice
  // Available routes keeps its nodes across a render (renderAvailableRoutes): a node that comes back keeps the keyboard focus. Today builds new
  // nodes: the date control with the same data-keep takes the focus.
  replaceKeepingFocus(app, route === "profile" ? viewProfile(user) : viewFor(route, user));
  document.title = `${viewLabel(route)} · ${APP_NAME}`;
  stopwatch.show(route === "today" || route === "measure");
  helpers.show(route === "session" || route === "training-log" ? route : null);
  helpers.refresh();
}

function render(focus: Focus = null): void {
  document.title = APP_NAME;
  if (focus) pendingFocus = focus;
  setTimeout(applyLive, 0);
  if (!(state.authKnown && state.redirectKnown && state.user)) { stopwatch.show(false); helpers.show(null); } // renderSignedIn shows them on their views
  if (!state.authKnown || !state.redirectKnown) {
    // S1
    renderBarPlain();
    app.replaceChildren(el("div", { class: "loading" }, [el("span", { class: "spinner", "aria-hidden": "true" }), statusEl]));
    return;
  }
  statusEl.textContent = ""; // the text comes back through applyLive, after the screen is in place
  if (state.user) return renderSignedIn(state.user);
  const route = routeFromHash(location.hash);
  renderNav(namesView(location.hash) ? route : null, namesView(location.hash) && !isPublic(route));
  if (isPublic(route)) {
    app.replaceChildren(...viewFor(route));
    document.title = `${viewLabel(route)} · ${APP_NAME}`;
    return;
  }
  // S2, S3, S4, S6; a private view adds the line for it
  const see = namesView(location.hash) ? [el("p", { class: "see" }, [`Sign in to see ${groupOf(route).label}.`])] : [];
  const b = el("button", { class: "primary" }, [state.opening ? "Opening Google…" : "Sign in with Google"]) as HTMLButtonElement;
  b.disabled = state.opening;
  b.onclick = startSignIn;
  app.replaceChildren(el("h1", {}, [APP_NAME]), el("p", { class: "tagline" }, [TAGLINE]), ...see, statusEl, alertEl, b);
}

window.addEventListener("hashchange", () => {
  state.signOutError = false;
  state.signedOutNote = false; // "You are signed out." shows once
  render("heading");
});

// Back from Google can restore this page from the back-forward cache with the button still disabled.
window.addEventListener("pageshow", (e) => {
  if (e.persisted && state.opening) { markStarted(false); state.opening = false; render(); }
});

// After the return from Google, getRedirectResult reports a failure, and onAuthStateChanged reports the user.
// A failure shows only while the user is signed out: it never outlives a sign-in.
let focusAfter: Focus = null;
// A39: an empty result after a started sign-in is a problem once the auth state is known and no user is signed in.
let emptyAfterStart = false;
function settleEmpty(): boolean {
  if (!emptyAfterStart || !state.redirectKnown || !state.authKnown) return false;
  emptyAfterStart = false;
  const problem = describeEmptyResult(true, !!state.user);
  if (problem) { state.problem = problem; focusAfter = "alert"; }
  return !!problem;
}
const startedBeforeReturn = takeStarted();
getRedirectResult(auth)
  .then((result) => { if (!result) { forgetHash(); emptyAfterStart = startedBeforeReturn; } }) // no result: no sign-in came back (a cancel), the picked view is forgotten
  .catch((e) => {
    forgetHash();
    console.error("Sign-in by redirect failed:", e);
    if (!state.user) { state.problem = describeSignInError(e); if (state.problem) focusAfter = "alert"; }
  })
  .finally(() => { state.redirectKnown = true; settleEmpty(); render(focusAfter); });

onAuthStateChanged(auth, (user) => {
  state.authKnown = true;
  state.user = user;
  loadRecord(user);
  if (user) { restoreHash(); state.problem = null; state.signedOutNote = false; state.signOutError = false; state.opening = false; focusAfter = null; emptyAfterStart = false; }
  render(settleEmpty() ? "alert" : null);
});

render();
