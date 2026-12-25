// The Session view (scenarios/track/session.md, S1 to S14, S16): the form of the climbing session of one date. Pure DOM
// functions: the plan record, the Basecamp record, the gym list, the session store and the unsaved input come in as
// arguments. The date bar is the one of Today (date-bar.ts). A render that comes from another read gives the same nodes back
// (showSession), so that the form, the focus and the typed note stay.
import type { Basecamp } from "./basecamp";
import { dateBar } from "./date-bar";
import type { Gym } from "./gym";
import { fullDayLabel, isLaterDate } from "./plan-logic";
import type { Plan } from "./plan";
import {
  ADDITIONS, FOCI, INTENSITIES, LEVELS, SYMPTOMS, chooseGym, climbingLocations, defaultForm, gymGroups, gymSelectValue, noteProblem, pressLocation, readSession,
  sameForm, sectionStartsOpen, sessionSummary, summaryKind, toStored, unknownGym, type SessionForm, type SessionStore,
} from "./session";
import { dayActivity } from "./today";
import { describeSaveError } from "./today-log";
import { READ_FAILED as ROUTES_READ_FAILED, type RouteDraft, type RouteStore } from "./route-log";
import { renderRoutes } from "./route-log-view";
import type { ImportMaps } from "./route-import";
import type { AutoTarget } from "./training-notes";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export interface SessionOptions {
  plan: Plan | null; // for the default focus; null gives none
  basecamp: Basecamp | null; // for the Location chips; null leaves the select alone
  gyms: Gym[]; // the gym list of the Catalog
  date: string; // the date to show
  now: string; // the current date (YYYY-MM-DD)
  store: SessionStore;
  drafts: Map<string, SessionForm>; // the unsaved input by date: it lives as long as the app
  routes: RouteStore; // the logged routes of the date, below the form (concept/04-track/routes.md)
  routeDrafts: Map<string, RouteDraft>; // the unsaved input of the route form by date
  onDate: (date: string) => void;
  autoNotes?: AutoTarget; // where a saved day import writes the automatic training notes (concept/04-track/training.md); without it none is written
  importMaps?: ImportMaps; // the mapping files of the day import (concept/05-import.md); without them Routes shows no tabs
}

export interface SessionInstance { plan: Plan | null; basecamp: Basecamp | null; store: SessionStore; routes: RouteStore; now: string; kids: El[] }
// S13: a render that comes from another read asks again with the same records and store and gets the same nodes.
export function showSession(prev: SessionInstance | null, o: SessionOptions): SessionInstance {
  if (prev && prev.plan === o.plan && prev.basecamp === o.basecamp && prev.store === o.store && prev.routes === o.routes && prev.now === o.now) return prev;
  return { plan: o.plan, basecamp: o.basecamp, store: o.store, routes: o.routes, now: o.now, kids: renderSession(o) };
}

const READ_FAILED = "The session of this day did not load. Try again later.";
const LATER = "A session can be logged on its date or later."; // PROVISIONAL: the wording of this line
const UNSAVED = "Not saved yet."; // PROVISIONAL: the wording of this line

export function renderSession(o: SessionOptions): El[] {
  let date = o.date;
  let shown = 0; // counts the dates that showed: a read, a save or a message that ends for an older one is dropped
  let alertDate: string | null = null;
  const alertBox = el("div", { class: "alert s-alert", role: "alert" });
  const { bar, live, show: showDate } = dateBar({ date, now: o.now, onStep: (d) => { show(d); o.onDate(d); } });
  const body = el("div", { class: "s-body" });
  // S22: the state of the section by date. The state of a date is kept while the view lives. Not set: closed on an earlier date, open otherwise.
  const foldOpen = new Map<string, boolean>();
  // A failed read of the session or of the routes stands in the alert at the top, one message for each; an empty alert shows them
  // again, so that a save does not hide a failed read (R16).
  const readFails = { session: false, routes: false };
  const readText = () => [readFails.session ? READ_FAILED : "", readFails.routes ? ROUTES_READ_FAILED : ""].filter(Boolean).join(" ");
  const setAlert = (text: string, forDate: string | null) => {
    const t = text || readText();
    alertBox.textContent = t; alertDate = t ? forDate ?? date : null;
  };
  // R1: the routes of the date stand below the form. They follow the gym that the form shows and never touch the session record.
  const routesPart = renderRoutes({ store: o.routes, gyms: o.gyms, now: o.now, drafts: o.routeDrafts, alert: setAlert, readFailed: (f) => { readFails.routes = f; setAlert("", null); },
    importMaps: o.importMaps, autoNotes: o.autoNotes, goTo: (d) => { showDate(d); show(d); o.onDate(d); } });
  // R21: the visited gyms (the gyms of the stored sessions and routes) are read once for each run of the app. The form does not
  // wait for them: the groups of the select fill when they arrive.
  let visitedNow: string[] | null = null;
  let visitedLoad: Promise<void> | null = null;
  let fillVisited: ((v: string[]) => void) | null = null;
  const ensureVisited = () => {
    if (visitedNow || visitedLoad) return;
    visitedLoad = Promise.allSettled([o.store.visited(), o.routes.gyms()]).then((rs) => {
      const lists = rs.filter((r): r is PromiseFulfilledResult<string[]> => r.status === "fulfilled").map((r) => r.value);
      for (const r of rs) if (r.status === "rejected") console.error("Reading the visited gyms failed:", r.reason);
      visitedLoad = null;
      if (lists.length === 0) return;
      const all = [...new Set(lists.flat())];
      if (rs.every((r) => r.status === "fulfilled")) visitedNow = all;
      fillVisited?.(all);
    });
  };
  const locations = climbingLocations(o.basecamp);

  // The form of one date. `base` is the form that the stored session (or the defaults) gives; `cur` is what the climber means.
  // `enabled` false shows the form disabled, while the session loads.
  function buildForm(forDate: string, mine: number, base: SessionForm, start: SessionForm, visited: string[], enabled: boolean, hadStored: boolean): El {
    let saved = base;
    let stored = hadStored; // a good Save stores the session
    const cur: SessionForm = structuredClone(start);
    let saving = false;
    const groups: { sync(): void }[] = [];

    const unsaved = el("p", { class: "hint s-unsaved", id: "s-unsaved" });
    // S23, S24: the summary line of the closed section. The domain gives the text; the form is what the climber means.
    // S7: after a good Save the section closes and the summary line ends with "Saved." in a live region.
    const sumText = document.createTextNode("");
    const savedEl = el("span", { class: "fold-saved", role: "status" });
    const sumEl = el("span", { class: "fold-sum", id: "s-summary" });
    sumEl.append(sumText, savedEl);
    const refreshSum = () => { sumEl.classList.toggle("none", !sumText.data && !savedEl.textContent); };
    const names = { location: (id: string) => locations.find((l) => l.id === id)?.name ?? null, gym: (slug: string) => o.gyms.find((g) => g.slug === slug)?.name ?? null };
    // While the session of an earlier date loads, the summary shows no text: it is not yet known whether a session is stored.
    const summarise = () => { sumText.data = !enabled && forDate < o.now ? "" : sessionSummary(cur, summaryKind(forDate, o.now, stored), names); refreshSum(); };
    const clearSaved = () => { savedEl.textContent = ""; refreshSum(); };
    const status = el("p", { id: "s-status", role: "status" });
    const noteMsg = el("p", { class: "err", id: "s-notemsg" });
    const say = (text: string, bad = false) => { status.textContent = text; status.className = bad ? "err" : "good"; };
    // S13: input that differs from the stored session (or the defaults) stays in memory by date, and the form says so.
    const changed = () => {
      const dirty = !enabled ? false : !sameForm(cur, saved);
      if (enabled) { if (dirty) o.drafts.set(forDate, structuredClone(cur)); else o.drafts.delete(forDate); }
      unsaved.textContent = dirty ? UNSAVED : "";
      status.textContent = "";
      clearSaved();
      summarise();
      if (enabled) routesPart.setGym(cur.gym); // R2: the routes follow the location that the form shows, also before its Save
    };
    // The select shows the gym when no Location chip is pressed (also for a stored location that Basecamp lacks).
    const sync = () => { for (const g of groups) g.sync(); sel.value = gymSelectValue(o.basecamp, cur); };
    const press = (after: () => void) => () => { after(); sync(); changed(); };

    // A chip group: one button for each option, with a group name and a pressed state. The buttons change in place, so the
    // pressed one keeps the keyboard focus.
    const chipGroup = (label: string, options: string[], isOn: (v: string) => boolean, onPress: (v: string) => void): El => {
      const group = el("div", { class: "chips", role: "group", "aria-label": label }, options.map((v) => {
        const c = el("button", { type: "button", class: "chip", "data-value": v, "aria-pressed": "false" }, [v]);
        c.addEventListener("click", press(() => onPress(v)));
        return c;
      }));
      groups.push({ sync: () => { for (const c of group.children) c.setAttribute("aria-pressed", isOn(c.getAttribute("data-value")!) ? "true" : "false"); } });
      return group;
    };
    const single = (key: "focus" | "intensity") => (v: string) => { cur[key] = cur[key] === v ? null : v; };

    // A feel scale: the values 1 to 5 as radios. A second press on the checked value clears it; so do Space and Enter. The key
    // up of Space must not check it again.
    const scale = (label: string, key: "feel" | "lead", name: string, ends: boolean): El[] => {
      const inputs = [1, 2, 3, 4, 5].map((n) => {
        const input = el("input", { type: "radio", name, value: String(n) }) as HTMLInputElement;
        if (ends && (n === 1 || n === 5)) input.setAttribute("aria-label", `${n} (${n === 1 ? "bad" : "great"})`);
        input.checked = cur[key] === n;
        input.addEventListener("click", () => {
          if (cur[key] === n) { cur[key] = null; input.checked = false; } else cur[key] = n;
          changed();
        });
        let cleared = false;
        input.addEventListener("keydown", (e) => {
          if ((e.key === " " || e.key === "Enter") && cur[key] === n) { e.preventDefault(); cur[key] = null; input.checked = false; cleared = e.key === " "; changed(); }
        });
        input.addEventListener("keyup", (e) => { if (e.key === " " && cleared) { e.preventDefault(); cleared = false; } });
        return input;
      });
      const kids: El[] = [el("fieldset", { class: "feel", "aria-label": label }, inputs.map((input, i) => el("label", {}, [input, String(i + 1)])))];
      if (ends) kids.push(el("p", { class: "scale-ends", "aria-hidden": "true" }, [el("span", {}, ["bad"]), el("span", {}, ["great"])]));
      return kids;
    };

    // Location: the chips are the Basecamp locations with climbing; the select is the other gym.
    const gymSel = el("select", { id: "s-gym" }) as HTMLSelectElement;
    const sel = gymSel;
    const optgroup = (label: string, gs: Gym[]) => el("optgroup", { label }, gs.map((g) => el("option", { value: g.slug }, [g.name])));
    // S15: a stored gym that the gym list lacks shows as one extra option with the slug as its text.
    const unknown = unknownGym(o.gyms, start.gym);
    gymSel.append(el("option", { value: "" }, [""]), ...(unknown !== null ? [el("option", { value: unknown }, [unknown])] : []));
    // The groups fill now, and again when the visited gyms arrive. The select stays, so the choice and the focus stay.
    const fillGroups = (v: string[]) => {
      const parts = gymGroups(o.gyms, v);
      for (const g of [...gymSel.querySelectorAll("optgroup")]) g.remove();
      gymSel.append(...(parts.visited.length ? [optgroup("Visited gyms", parts.visited)] : []), ...(parts.more.length ? [optgroup("More gyms", parts.more)] : []));
      sel.value = gymSelectValue(o.basecamp, cur);
    };
    if (enabled) fillVisited = fillGroups;
    fillGroups(visited);
    gymSel.addEventListener("change", press(() => { Object.assign(cur, chooseGym(o.basecamp, cur, gymSel.value)); }));
    const locGroup = chipGroup("Location", locations.map((l) => l.id), (v) => cur.location === v, (v) => { Object.assign(cur, pressLocation(o.basecamp, v)); });
    // The chip shows the name of the location; its id is the value.
    for (const c of locGroup.children) c.textContent = locations.find((l) => l.id === c.getAttribute("data-value"))?.name ?? "";

    const focusGroup = chipGroup("Focus", FOCI, (v) => cur.focus === v, single("focus"));
    const intGroup = chipGroup("Intensity", INTENSITIES, (v) => cur.intensity === v, single("intensity"));
    const addGroup = chipGroup("Additions", ADDITIONS, (v) => cur.additions.includes(v), (v) => {
      cur.additions = cur.additions.includes(v) ? cur.additions.filter((x) => x !== v) : ADDITIONS.filter((x) => x === v || cur.additions.includes(x));
    });
    const symRows = SYMPTOMS.map((k) => el("div", { class: "symrow" }, [
      el("span", { class: "lab" }, [cap(k)]),
      chipGroup(cap(k), [...LEVELS], (v) => cur.symptoms[k] === v, (v) => { cur.symptoms[k] = v as typeof LEVELS[number]; }),
    ]));

    const note = el("textarea", { id: "s-note", rows: "2", "aria-describedby": "s-notemsg" }) as HTMLTextAreaElement;
    note.value = cur.note;
    // S14: the limit of the rules, with a message in plain words.
    const noteCheck = () => { noteMsg.textContent = noteProblem(cur.note) ?? ""; };
    note.addEventListener("input", () => { cur.note = note.value; noteCheck(); changed(); });
    noteCheck();

    const save = el("button", { type: "button", id: "s-save" }, ["Save"]);
    const finish = (snapshot: SessionForm) => {
      const d = o.drafts.get(forDate);
      if (d && sameForm(d, snapshot)) o.drafts.delete(forDate); // a draft that the climber changed during the save stays
      if (alertDate === forDate) setAlert("", null);
      if (mine !== shown) return;
      saved = snapshot;
      stored = true;
      const dirty = !sameForm(cur, saved);
      unsaved.textContent = dirty ? UNSAVED : "";
      say("");
      foldOpen.set(forDate, false);
      card.open = false;
      savedEl.textContent = " Saved.";
      summarise(); // the session is stored now: the summary shows its fields
      (card.querySelector("summary") as HTMLElement).focus();
    };
    // S9: a press does nothing while a save runs. The button stays enabled for the keyboard: `aria-disabled` keeps the focus.
    save.addEventListener("click", () => {
      if (saving || !enabled) return;
      const problem = noteProblem(cur.note);
      if (problem) { noteMsg.textContent = problem; say(problem, true); return; } // S14: the message stands at the button too
      saving = true;
      save.setAttribute("aria-disabled", "true");
      setAlert("", null);
      say("");
      const snapshot = structuredClone(cur);
      o.store.save(forDate, toStored(snapshot, forDate, o.basecamp)).then(() => {
        saving = false; save.removeAttribute("aria-disabled");
        finish(snapshot);
      }, (e) => {
        saving = false; save.removeAttribute("aria-disabled");
        console.error("Saving the session failed:", e);
        // S10: when the view is gone, the store keeps the failure for the next view.
        if (!alertBox.isConnected) { o.store.reportFailure?.(forDate, e); return; }
        // S10: with the form of this date on the page the message stands in the status line at the button (the top alert stays
        // empty, so that a screen reader announces it once). Otherwise the alert shows it, with the date.
        if (forDate === date && mine === shown) say(describeSaveError(e), true);
        else setAlert(`${fullDayLabel(forDate)}: ${describeSaveError(e)}`, forDate);
      });
    });

    const field = (cls: string, label: string, kids: El[]) => el("div", { class: `field ${cls}`.trim() }, [el("span", { class: "lab" }, [label]), ...kids]);
    const form = el("fieldset", { class: "s-form" }, [
      el("legend", {}, ["Climbing session"]),
      el("div", { class: "fields session" }, [
        field("wide loc", "Location", [locGroup, el("div", { class: "gymrow" }, [el("label", { for: "s-gym" }, ["Other gym"]), gymSel])]),
        field("wide", "Focus", [focusGroup]),
        field("wide", "Intensity", [intGroup]),
        field("wide", "Additions", [addGroup]),
        field("", "Feel", scale("Feel", "feel", "s-feel", true)),
        field("", "Lead confidence", scale("Lead confidence", "lead", "s-lead", false)),
        field("wide", "Symptoms", symRows),
        el("div", { class: "field wide" }, [el("label", { for: "s-note" }, ["Note (optional)"]), note, noteMsg]),
      ]),
      el("div", { class: "actions" }, [save, status]),
      unsaved,
    ]);
    (form as HTMLFieldSetElement).disabled = !enabled;
    sync();
    if (enabled) routesPart.setGym(cur.gym);
    unsaved.textContent = enabled && !sameForm(cur, saved) ? UNSAVED : "";
    summarise();
    const card = el("details", { class: "fold-card s-fold" }, [el("summary", {}, ["Climbing session", sumEl]), form]) as HTMLDetailsElement;
    card.open = foldOpen.get(forDate) ?? sectionStartsOpen(forDate, o.now, dayActivity(o.plan, forDate));
    card.addEventListener("toggle", () => { foldOpen.set(forDate, card.open); if (card.open) clearSaved(); });
    refreshSum();
    return card;
  }

  function show(d: string): void {
    date = d;
    readFails.session = false; readFails.routes = false;
    const mine = ++shown;
    showDate(d);
    setAlert("", null);
    fillVisited = null;
    routesPart.setGym(undefined);
    routesPart.show(d);
    const set = (s: "none" | "loading" | "failed" | "ready") => { bar.dataset.log = s; };
    if (isLaterDate(d, o.now)) { // S12: a later date has no form, no read and no save
      set("none");
      body.replaceChildren(el("p", { class: "empty s-later" }, [LATER]));
      return;
    }
    // S11: the form shows at once, disabled, with the unsaved input or the defaults; the session comes from the server.
    set("loading");
    const defaults = defaultForm(d, o.plan, o.basecamp);
    body.replaceChildren(buildForm(d, mine, defaults, o.drafts.get(d) ?? defaults, visitedNow ?? [], false, true));
    ensureVisited();
    o.store.read(d).then((raw) => {
      if (mine !== shown) return;
      const stored = readSession(raw, d);
      const base = stored ?? defaults;
      set("ready");
      body.replaceChildren(buildForm(d, mine, base, o.drafts.get(d) ?? base, visitedNow ?? [], true, stored !== null));
    }, (e) => {
      if (mine !== shown) return;
      console.error("Reading the session failed:", e);
      set("failed");
      readFails.session = true; setAlert("", null);
      body.replaceChildren();
      routesPart.setGym(defaults.gym); // R16: the routes work without the session; the gym is the one of the default location
    });
  }
  show(date);
  // S10: a save that failed after its view left shows its alert in this view. The subscription waits one turn, until the caller
  // has put the nodes in the page: a view that is not in the page cannot show an alert.
  Promise.resolve().then(() => {
    let off: (() => void) | undefined;
    off = o.store.onFailure?.((d, e) => {
      if (!alertBox.isConnected) { off?.(); return false; }
      setAlert(`${fullDayLabel(d)}: ${describeSaveError(e)}`, d);
      return true;
    });
  });
  return [bar, alertBox, live, body, routesPart.node];
}
