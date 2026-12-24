// The routes of one date, below the session form (scenarios/track/routes.md, R1 to R19). Pure DOM functions: the route store,
// the gym list, the unsaved input and the alert of the Session view come in as arguments. The part shows a date, takes the gym of
// the session form (`setGym`), and keeps its input by date. It never touches the session record.
import { fullDayLabel, isLaterDate } from "./plan-logic";
import { noteOf, type ImportMaps } from "./route-import";
import { renderImport, type ImportPart } from "./route-import-view";
import type { AutoTarget } from "./training-notes";
import type { Gym } from "./gym";
import {
  COLOURS, LETTERS, MORE_COLOURS, NO_GYM, NUMBERS, READ_FAILED, RESULTS, ROPES, applyChanges, changesOf, describeRouteError, emptyRouteForm,
  firstProblem, formOf, gradeOf, isStartForm, newRoute, nextNumber, readRoutes, ropeOf, routeProblems, sameRouteForm, withRow, type RouteFailure, type RouteDraft, type RouteForm, type RouteRow,
  type RouteStore, type StoredRoute, readRoute,
} from "./route-log";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

export interface RoutesOptions {
  store: RouteStore;
  gyms: Gym[]; // the gym list of the Catalog, for the name of a gym
  now: string; // the current date (YYYY-MM-DD)
  drafts: Map<string, RouteDraft>; // the unsaved input by date: it lives as long as the app
  alert: (text: string, date: string | null) => void; // the alert at the top of Session
  readFailed: (failed: boolean) => void; // a failed read of the routes of the shown date shows in the alert at the top too
  autoNotes?: AutoTarget; // where a saved day import writes the automatic training notes
  importMaps?: ImportMaps; // the mapping files of the day import; without them the part shows no tabs
  goTo?: (date: string) => void; // "Go to <date>" of the day import: Session shows that date
}
export interface RoutesPart {
  node: El;
  show(date: string): void;
  // The gym of the session form: a slug, null for a location without a gym, undefined while the session form has not shown its location.
  setGym(gym: string | null | undefined): void;
}

const DOT_CLASS: Record<string, string> = { attempt: "attempt", redpoint: "RP", flash: "FL", onsight: "OS" };
const ROPE_TEXT: Record<string, string> = { top_rope: "top-rope", lead: "lead" };
const COLOUR_HEX: Record<string, string> = { yellow: "#FFFF00", blue: "#0000FF", white: "#FFFFFF", red: "#FF0000", pink: "#FF69B4", purple: "#9400D3", green: "#32CD32", black: "#000000", orange: "#FFA500", grey: "#808080", mint: "#76D2B6" };
// The swatch of a hold colour chip; a pair such as "white/yellow" is split. No hex for a part: no swatch.
function swatch(name: string): El | null {
  const parts = name.split("/");
  const hex = parts.map((p) => COLOUR_HEX[p]);
  if (parts.length > 2 || hex.some((h) => h === undefined)) return null;
  const dot = el("span", { class: `swatch${hex.length === 2 ? " split" : ""}`, "aria-hidden": "true" });
  dot.style.cssText = hex.length === 2 ? `--sw1:${hex[0]};--sw2:${hex[1]}` : `--sw:${hex[0]}`;
  return dot;
}

// The text of a route line (R6): the dot of the result and the rope, the grade and the rope, the repeat sign, a second line. The
// note cards of Training show the same text (training-view.ts).
export function routeSpans(r: RouteRow): El[] {
  const rope = r.kind === "boulder" ? "boulder" : r.rope ? ROPE_TEXT[r.rope] : null;
  const label = (r.result ?? "no result") + (r.result && rope ? `, ${rope}` : "");
  const dot = el("span", { class: `dot ${r.result ? DOT_CLASS[r.result] : "none"}${r.rope === "lead" && r.kind !== "boulder" ? " lead" : ""}`, role: "img", "aria-label": label });
  const l1 = [dot, el("span", { class: "rtitle" }, [[r.grade ?? "no grade", rope].filter(Boolean).join(" ")])];
  if (r.repeat) l1.push(el("span", { class: "rep", role: "img", "aria-label": "repeat" }, ["↻"]));
  // Line 2: name, wall and the hold colour as a colour dot (R28); a colour with no swatch keeps its word.
  const colour = r.colour?.trim() || r.hex || "";
  // (a hex colour has no swatch: it shows as text, R29)
  const sw = colour ? swatch(colour) : null;
  const words = [r.name.trim(), r.wall.trim(), sw ? "" : colour].filter(Boolean).join(" · ");
  const kids: (El | string)[] = words ? [words] : [];
  if (sw) {
    const c = el("span", { class: "rcolour", role: "img", "aria-label": `Hold colour: ${colour}`, title: colour }, [sw]);
    kids.push(...(words ? [" · "] : []), c);
  }
  const text = [el("span", { class: "rl1" }, l1)];
  if (kids.length) text.push(el("span", { class: "rl2" }, kids));
  return text;
}

// The score chips of a route (R26): "FFL 2", then "CL 3" (CL first with clFirst: the Session line), in a span that sits right-aligned. Null for a route with no valid score.
export function scoresOf(r: RouteRow, clFirst = false): El | null {
  const chips: El[] = [];
  if (r.ffl !== null) chips.push(el("span", { class: "mark", role: "img", "aria-label": `fall fear lead ${r.ffl}` }, [`FFL ${r.ffl}`]));
  if (r.cl !== null) chips.push(el("span", { class: "mark", role: "img", "aria-label": `confidence lead ${r.cl}` }, [`CL ${r.cl}`]));
  return chips.length ? el("span", { class: "rscores" }, clFirst ? chips.reverse() : chips) : null;
}
// The note line of a route (I71, R25, N28): the text colour, two lines at most with an ellipsis, the full text as its title. Null without a note.
export function noteLine(r: RouteRow): El | null {
  const note = noteOf(r.comment);
  return note ? el("span", { class: "rnote", title: note }, [note]) : null;
}

// One route line (R6): the text, and two buttons: the text of the line, which loads the route into the form, and "Delete". A note (I71) shows as a line under
// the name line of the text; the scores FFL and CL (R26) show as a right-aligned middle column between the text and "Delete".
function routeLine(r: RouteRow, select: () => void, remove: () => void): El {
  const li = el("li", { class: "routeli", "data-id": r.id });
  const nl = noteLine(r);
  const body = el("button", { type: "button", class: "routetext rsel" }, nl ? [...routeSpans(r), nl] : routeSpans(r));
  body.addEventListener("click", select);
  const del = el("button", { type: "button", class: "ghost rdel" }, ["Delete"]);
  del.addEventListener("click", remove);
  const col = scoresOf(r, true);
  if (col) li.append(body, col, del);
  else li.append(body, del);
  return li;
}

export function renderRoutes(o: RoutesOptions): RoutesPart {
  const node = el("section", { class: "routes" });
  let date = "";
  let shown = 0; // counts the dates that showed: a read, a save or a message that ends for an older one is dropped
  let gym: string | null | undefined;
  let phase: "none" | "loading" | "failed" | "ready" = "none";
  let rows: RouteRow[] = [];
  const busyDates = new Set<string>(); // the dates with an add, a change or a delete that runs: a step to another date keeps them
  let ui: Ui | null = null; // the form and the list that are on the page
  // The walls of a gym route list, by gym slug; null when the read failed. One read for each gym while the view lives.
  const walls = new Map<string, string[] | null>();
  const wallLoads = new Map<string, Promise<void>>();
  // The day import (concept/05-import.md, Day import): its state stays while the date changes.
  const imp: ImportPart | null = o.importMaps && o.goTo
    ? renderImport({ store: o.store, maps: o.importMaps, autoNotes: o.autoNotes, date: () => date, stored: () => rows, goTo: o.goTo, reload: () => part.show(date), close: () => setTab(null) })
    : null;
  // The tabs "Add" and "Import" of the card (L10): At the start no chip is pressed and no form shows; a press on the pressed chip unpresses it. PROVISIONAL: at the start no form shows; a press on the pressed chip unpresses it; a saved import returns to no chip pressed.
  let tab: "add" | "import" | null = null;
  let formNode: El | null = null;
  const tabs = el("div", { class: "chips r-tabs", id: "r-tabs", role: "group", "aria-label": "Route logging" });
  const tabButtons = (["add", "import"] as const).map((t) => {
    const b = el("button", { type: "button", class: "chip", id: `r-tab-${t}`, "data-value": t }, [t === "add" ? "Add" : "Import"]);
    b.addEventListener("click", () => setTab(tab === t ? null : t));
    return b;
  });
  tabs.append(...tabButtons);
  function setTab(t: "add" | "import" | null): void {
    tab = t;
    tabButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === t)));
    if (formNode) formNode.hidden = !!imp && t !== "add"; // without the tabs the form always shows
    imp?.setOpen(t === "import");
  }
  setTab(null);
  const gymName = (slug: string) => o.gyms.find((g) => g.slug === slug)?.name ?? slug;

  const loadWalls = (slug: string): Promise<void> => {
    let p = wallLoads.get(slug);
    if (!p) {
      p = o.store.walls(slug).then((w) => { walls.set(slug, w); }, (e) => { console.error("Reading the walls failed:", e); walls.set(slug, null); wallLoads.delete(slug); });
      wallLoads.set(slug, p);
    }
    return p;
  };

  interface Ui { setGym(slug: string): void; renderList(): void; syncBusy(): void; say(text: string, bad?: boolean): void; settle(snapshot: RouteForm, edit: boolean, rec: StoredRoute): void }

  const paintNode = (state: string, kids: El[]) => { node.dataset.state = state; node.replaceChildren(...kids); };
  function render(): void {
    if (phase === "none") { ui = null; paintNode("none", []); return; }
    const heading = el("h2", {}, ["Routes"]);
    if (phase === "loading" || gym === undefined) { ui = null; paintNode("loading", [heading]); return; }
    if (gym === null) { ui = null; paintNode("gym", [heading, el("p", { class: "empty", id: "r-nogym" }, [NO_GYM])]); return; }
    if (phase === "failed") { ui = null; paintNode("failed", [heading, el("p", { class: "err", id: "r-readfail" }, [READ_FAILED])]); return; }
    if (!walls.has(gym)) { // the first form of a date waits for the walls of its gym: a failed read gives the typed text
      ui = null; paintNode("loading", [heading]);
      const mine = shown;
      loadWalls(gym).then(() => { if (mine === shown) render(); });
      return;
    }
    if (ui) { ui.setGym(gym); return; }
    const b = buildRoutes(date, shown, gym);
    ui = b.ui;
    formNode = b.form;
    paintNode("ready", [heading, b.list, ...(imp ? [tabs, imp.node] : []), b.form]);
    setTab(tab);
  }

  // The list and the form of one date. `forDate` and `mine` tell which date showed when the form was built.
  function buildRoutes(forDate: string, mine: number, sessionGym: string): { ui: Ui; list: El; form: El } {
    const draft = o.drafts.get(forDate);
    let rf: RouteForm = structuredClone(draft?.form ?? emptyRouteForm());
    // A change that a draft restores starts from the row that it started from, not from the new read (R17).
    let editing: RouteRow | null = rf.editing && rows.some((r) => r.id === rf.editing) ? draft?.base ?? rows.find((r) => r.id === rf.editing) ?? null : null;
    const busyNow = () => busyDates.has(forDate);
    if (rf.editing && !editing) rf.editing = null; // the route is gone: the change turns into an add
    let more = !!rf.colour && MORE_COLOURS.includes(rf.colour);
    let sGym = sessionGym;
    const alive = () => mine === shown && ui !== null;

    const list = el("ul", { class: "recent", id: "r-list" });
    const status = el("p", { id: "r-status", role: "status" });
    const say = (text: string, bad = false) => { status.textContent = text; status.className = bad ? "err" : "good"; };
    const msg = (id: string) => el("p", { class: "err", id });
    const msgs = { tries: msg("r-triesmsg"), name: msg("r-namemsg"), wall: msg("r-wallmsg"), comment: msg("r-commentmsg") };
    const showProblems = () => { const p = routeProblems(rf); for (const k of Object.keys(msgs) as (keyof typeof msgs)[]) msgs[k].textContent = p[k] ?? ""; };

    // The draft: input that differs from the start stays in memory by date (R17).
    const changed = () => {
      if (isStartForm(rf)) o.drafts.delete(forDate); else o.drafts.set(forDate, { form: structuredClone(rf), base: editing });
      status.textContent = "";
    };

    // A chip group: one button for each option, with a group name and a pressed state. The buttons change in place, so the pressed
    // one keeps the keyboard focus.
    const chipGroup = (label: string, opts: { value: string; text: string; swatch?: El | null; expander?: boolean }[], isOn: (v: string) => boolean, onPress: (v: string) => void, cls = ""): El & { sync(): void } => {
      const group = el("div", { class: `chips${cls ? " " + cls : ""}`, role: "group", "aria-label": label }, opts.map((x) => {
        const c = el("button", { type: "button", class: "chip", "data-value": x.value }, x.swatch ? [x.swatch, x.text] : [x.text]);
        if (x.expander) c.setAttribute("aria-expanded", "false"); else c.setAttribute("aria-pressed", "false");
        c.addEventListener("click", () => { onPress(x.value); });
        return c;
      })) as El & { sync(): void };
      group.sync = () => { for (const c of group.children) if (c.hasAttribute("aria-pressed")) c.setAttribute("aria-pressed", isOn(c.getAttribute("data-value")!) ? "true" : "false"); };
      return group;
    };
    const after = () => { refresh(); changed(); };
    const toggle = (key: "num" | "letter" | "rope" | "result") => (v: string) => { rf[key] = rf[key] === v ? null : v; after(); };

    const kindG = chipGroup("Kind", ["route", "boulder"].map((v) => ({ value: v, text: v })), (v) => rf.kind === v, (v) => { rf.kind = v; rf.rope = ropeOf(rf); after(); });
    const numG = chipGroup("Grade number", NUMBERS.map((v) => ({ value: v, text: v })), (v) => rf.num === v, toggle("num"));
    const letG = chipGroup("Grade letter", LETTERS.map((v) => ({ value: v, text: v })), (v) => rf.letter === v, toggle("letter"));
    const gradeVal = el("p", { class: "gradeval num", id: "r-grade-val", "aria-live": "polite" });
    const ropeG = chipGroup("Rope", ROPES.map(([v, t]) => ({ value: v, text: t })), (v) => rf.rope === v, toggle("rope"));
    const resG = chipGroup("Result", RESULTS.map(([v, t]) => ({ value: v, text: t })), (v) => rf.result === v, toggle("result"), "results");
    const repG = chipGroup("Repeat", [{ value: "repeat", text: "Repeat" }], () => rf.repeat, () => { rf.repeat = !rf.repeat; after(); });
    const nameIn = el("input", { type: "text", id: "r-name", autocomplete: "off", "aria-describedby": "r-namemsg" }) as HTMLInputElement;
    const triesIn = el("input", { type: "text", id: "r-tries", inputmode: "numeric", autocomplete: "off", "aria-describedby": "r-triesmsg" }) as HTMLInputElement;
    const commentIn = el("input", { type: "text", id: "r-comment", autocomplete: "off", "aria-describedby": "r-commentmsg" }) as HTMLInputElement;
    const onType = (input: HTMLInputElement, key: "name" | "tries" | "comment") => input.addEventListener("input", () => { rf[key] = input.value; showProblems(); changed(); });
    onType(nameIn, "name"); onType(triesIn, "tries"); onType(commentIn, "comment");
    const readInputs = () => { rf.name = nameIn.value; rf.tries = triesIn.value; rf.comment = commentIn.value; if (wallIn) rf.wall = wallIn.value; }; // a value typed directly before the press

    // Wall: chips of the gym route list of the gym of the form; the typed text without a list. A stored wall that no chip offers is
    // one extra chip.
    const wallField = el("div", { class: "field wide" });
    let wallSync: (() => void) | null = null;
    let wallIn: HTMLInputElement | null = null;
    const formGym = () => (editing ? editing.gym_slug ?? sGym : sGym);
    const renderWall = () => {
      const g = formGym();
      const list = walls.get(g);
      wallSync = null; wallIn = null;
      if (list === undefined) { // the walls of this gym are on their way: a disabled field, until they arrive
        const input = el("input", { type: "text", id: "r-wall", autocomplete: "off", disabled: "" }) as HTMLInputElement;
        input.value = rf.wall;
        wallField.replaceChildren(el("label", { for: "r-wall" }, ["Wall (optional)"]), input);
        loadWalls(g).then(() => { if (alive() && formGym() === g) renderWall(); });
        return;
      }
      if (list && list.length > 0) {
        const opts = list.map((w) => ({ value: w, text: w }));
        if (rf.wall && !list.includes(rf.wall)) opts.push({ value: rf.wall, text: rf.wall });
        const g2 = chipGroup("Wall", opts, (v) => rf.wall === v, (v) => { rf.wall = rf.wall === v ? "" : v; after(); });
        wallField.replaceChildren(el("span", { class: "lab" }, ["Wall (optional)"]), g2);
        wallSync = g2.sync;
        g2.sync();
      } else {
        const input = el("input", { type: "text", id: "r-wall", autocomplete: "off", "aria-describedby": "r-wallmsg" }) as HTMLInputElement;
        input.value = rf.wall;
        input.addEventListener("input", () => { rf.wall = input.value; showProblems(); changed(); });
        wallIn = input;
        wallField.replaceChildren(el("label", { for: "r-wall" }, ["Wall (optional)"]), input, msgs.wall);
      }
    };

    // Hold colour: the fixed list, then "More"; a stored colour that no chip offers is one extra chip, after the ten.
    const colourField = el("div", { class: "field wide" });
    let colourSync: (() => void) | null = null;
    const renderColour = () => {
      const known = [...COLOURS, ...MORE_COLOURS];
      const opts: { value: string; text: string; swatch?: El | null; expander?: boolean }[] = COLOURS.map((c) => ({ value: c, text: c, swatch: swatch(c) }));
      if (rf.colour && !known.includes(rf.colour)) opts.push({ value: rf.colour, text: rf.colour, swatch: swatch(rf.colour) });
      if (more) opts.push(...MORE_COLOURS.map((c) => ({ value: c, text: c, swatch: swatch(c) })));
      else opts.push({ value: "more", text: "More", expander: true });
      const g = chipGroup("Hold colour", opts, (v) => rf.colour === v, (v) => {
        if (v === "more") { more = true; renderColour(); (colourField.querySelector(`[data-value="${MORE_COLOURS[0]}"]`) as El | null)?.focus(); return; }
        rf.colour = rf.colour === v ? null : v; after();
      });
      colourField.replaceChildren(el("span", { class: "lab" }, ["Hold colour (optional)"]), g);
      colourSync = g.sync;
      g.sync();
    };

    const add = el("button", { type: "button", id: "r-add" }, ["Add"]);
    const cancel = el("button", { type: "button", class: "ghost", id: "r-cancel" }, ["Cancel"]);
    const actions = el("div", { class: "actions" }, [add, status]);
    const ropeField = el("div", { class: "field wide" }, [el("span", { class: "lab" }, ["Rope"]), ropeG]);
    const wide = (label: string, kids: El[]) => el("div", { class: "field wide" }, [el("span", { class: "lab" }, [label]), ...kids]);
    const fieldset = el("fieldset", { id: "r-form", class: "r-form" }, [
      el("legend", {}, ["Add route"]),
      el("div", { class: "fields session" }, [
        wide("Kind", [kindG]),
        el("div", { class: "field wide" }, [el("label", { for: "r-name" }, ["Name (optional)"]), nameIn, msgs.name]),
        wide("Grade", [numG, letG, gradeVal]),
        ropeField,
        wide("Result", [resG, el("div", { class: "tryrow" }, [
          el("div", { class: "field" }, [el("span", { class: "lab" }, ["Repeat"]), repG]),
          el("div", { class: "field" }, [el("label", { for: "r-tries" }, ["Tries"]), triesIn, msgs.tries]),
        ])]),
        wallField,
        colourField,
        el("div", { class: "field wide" }, [el("label", { for: "r-comment" }, ["Comment (optional)"]), commentIn, msgs.comment]),
      ]),
      actions,
    ]);
    // The form shows under the pressed tab "Add" (I68); a route line that the climber presses to change it presses "Add".
    const form = el("div", { class: "r-card" }, [fieldset]);

    function refresh(): void {
      rf.rope = ropeOf(rf); // a boulder has no rope
      for (const g of [kindG, numG, letG, ropeG, resG, repG]) g.sync();
      wallSync?.(); colourSync?.();
      ropeField.hidden = rf.kind === "boulder";
      gradeVal.textContent = gradeOf(rf) ?? "";
      add.textContent = rf.editing ? "Save" : "Add";
      if (rf.editing && !cancel.parentNode) actions.insertBefore(cancel, status);
      if (!rf.editing && cancel.parentNode) cancel.remove();
      showProblems();
    }
    // Everything that the form shows follows `rf`.
    const paint = () => {
      nameIn.value = rf.name; triesIn.value = rf.tries; commentIn.value = rf.comment;
      renderWall(); renderColour(); refresh();
    };
    const reset = () => { rf = emptyRouteForm(); editing = null; more = false; o.drafts.delete(forDate); paint(); };

    const syncBusy = () => {
      for (const b of [add, cancel, ...list.querySelectorAll("button")]) { if (busyNow()) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled"); }
    };
    const renderList = () => {
      if (!rows.length) { list.replaceChildren(el("li", { class: "empty" }, ["No routes on this date."])); return; }
      list.replaceChildren(...rows.map((r) => routeLine(r, () => load(r), () => remove(r))));
      syncBusy();
    };

    function load(r: RouteRow): void {
      if (busyNow()) return;
      rf = formOf(r); editing = r; more = !!r.colour && MORE_COLOURS.includes(r.colour);
      setTab("add");
      paint(); changed();
    }
    cancel.addEventListener("click", () => {
      if (busyNow()) return;
      const held = rf.editing;
      reset(); say("");
      (list.querySelector(`li[data-id="${CSS.escape(held ?? "")}"] button.rsel`) as El | null)?.focus();
    });

    // R6, R12: Add stores a new route; Save changes the route that the form holds.
    add.addEventListener("click", () => {
      if (busyNow()) return;
      readInputs();
      if (!rf.num) { say("Choose a grade.", true); return; }
      showProblems();
      const problem = firstProblem(routeProblems(rf));
      if (problem) { say(problem, true); return; }
      busyDates.add(forDate); syncBusy(); say("");
      const snapshot = structuredClone(rf);
      const edit = snapshot.editing !== null;
      const base = editing;
      const slug = sGym;
      const run: Promise<StoredRoute> = edit && base
        ? (() => { const ch = changesOf(snapshot, base); const id = base.id; return o.store.change(forDate, id, (old) => applyChanges(old, ch, id, forDate)); })()
        : o.store.add(forDate, nextNumber(rows.map((r) => r.id)), (id) => newRoute(snapshot, forDate, id, { slug, name: gymName(slug) }));
      run.then((rec) => {
        busyDates.delete(forDate);
        const d = o.drafts.get(forDate);
        if (d && sameRouteForm(d.form, snapshot)) o.drafts.delete(forDate); // input that the climber changed during the save stays
        const row = readRoute(rec.id, rec);
        if (mine === shown && row) rows = withRow(rows, row);
        if (mine === shown) ui?.settle(snapshot, edit, rec);
      }, (e) => {
        busyDates.delete(forDate);
        console.error("Saving the route failed:", e);
        if (mine === shown) ui?.syncBusy();
        fail(forDate, mine, { what: "save", error: e }, say);
      });
    });

    function remove(r: RouteRow): void {
      if (busyNow()) return;
      busyDates.add(forDate); syncBusy();
      const li = list.querySelector(`li[data-id="${CSS.escape(r.id)}"]`);
      li?.querySelector(".rmsg")?.remove();
      o.store.remove(forDate, r.id).then(() => {
        busyDates.delete(forDate);
        if (mine !== shown) return;
        const at = rows.findIndex((x) => x.id === r.id);
        const target = rows[at + 1]?.id ?? rows[at - 1]?.id ?? null; // the next line, else the previous one
        rows = rows.filter((x) => x.id !== r.id);
        if (rf.editing === r.id) reset();
        renderList();
        const next = target && (list.querySelector(`li[data-id="${CSS.escape(target)}"] button.rsel`) as El | null);
        (next || (kindG.querySelector(".chip") as El)).focus();
      }, (e) => {
        busyDates.delete(forDate);
        console.error("Deleting the route failed:", e);
        if (mine === shown) ui?.syncBusy();
        fail(forDate, mine, { what: "delete", error: e }, (text) => {
          const line = list.querySelector(`li[data-id="${CSS.escape(r.id)}"]`);
          if (!line) { say(text, true); return; }
          line.querySelector(".rmsg")?.remove();
          line.append(el("p", { class: "err rmsg", role: "status" }, [text]));
        });
      });
    }

    const out: Ui = {
      setGym(slug) {
        const prev = sGym;
        sGym = slug;
        if (slug === prev || editing) return;
        const old = walls.get(prev);
        if (old && old.includes(rf.wall)) { rf.wall = ""; changed(); } // a chip of the old gym is no wall of the new one
        renderWall(); refresh();
      },
      renderList, syncBusy, say,
      // A good add or change: the list shows it, and the form returns to its start unless the climber went on typing.
      settle(snapshot, edit, rec) {
        renderList(); syncBusy();
        say(edit ? "Saved." : "Added.");
        if (sameRouteForm(rf, snapshot)) reset();
        else if (edit) { editing = rows.find((r) => r.id === rec.id) ?? editing; }
      },
    };
    paint(); renderList(); syncBusy();
    return { ui: out, list, form };
  }

  // A failed save or delete (R11, R14, R18): with the form of this date on the page the message stands at the button (or in
  // the line); a failure after the climber left shows in the alert at the top, with the date and the word route; with no view,
  // the store keeps it for the next view.
  function fail(forDate: string, mine: number, failure: RouteFailure, inPlace: (text: string, bad: boolean) => void): void {
    if (!node.isConnected) { o.store.reportFailure?.(forDate, failure); return; }
    const text = describeRouteError(failure.what, failure.error);
    if (mine === shown && ui && forDate === date) inPlace(text, true);
    else o.alert(`${fullDayLabel(forDate)}, route: ${text}`, forDate);
  }

  // The subscription waits one turn, until the caller has put the node in the page: a node that is not in the page cannot show
  // an alert.
  Promise.resolve().then(() => {
    let off: (() => void) | undefined;
    off = o.store.onFailure?.((d, f) => {
      if (!node.isConnected) { off?.(); return false; }
      o.alert(`${fullDayLabel(d)}, route: ${describeRouteError(f.what, f.error)}`, d);
      return true;
    });
  });

  const part: RoutesPart = {
    node,
    show(d) {
      date = d;
      const mine = ++shown;
      rows = []; ui = null; o.readFailed(false);
      if (isLaterDate(d, o.now)) { phase = "none"; render(); return; } // R2: a later date shows nothing
      phase = "loading"; render();
      o.store.read(d).then((items) => {
        if (mine !== shown) return;
        rows = readRoutes(items);
        imp?.sync();
        phase = "ready"; render();
      }, (e) => {
        if (mine !== shown) return;
        console.error("Reading the routes failed:", e);
        phase = "failed"; render(); o.readFailed(true);
      });
    },
    setGym(g) { if (g === gym) return; gym = g; if (phase !== "none") render(); },
  };
  return part;
}
