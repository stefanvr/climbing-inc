// The Today view (scenarios/track/, T1 to T29): the planned work of one date, and its log. Pure DOM functions: the plan
// record, the Catalog and the day store come in as arguments. The date bar changes the date in place, so the pressed
// button keeps the keyboard focus. `onDate` tells the caller which date the climber browsed to.
// A render that comes from another read gives the same nodes back (showToday), so that the browsed date, the focus
// and a half-typed value stay (T10).
import type { FitnessCatalog } from "./catalog";
import { dateBar } from "./date-bar";
import { fullDayLabel, isLaterDate } from "./plan-logic";
import type { Plan } from "./plan";
import { addChoices, plannedWork, type AddChoice, type AddChoices, type TodayPlan } from "./today";
import {
  NOT_SAVED, UNIT_NAME, UNIT_SHORT, addedRow, clearsNotSaved, describeSaveError, emptyItem, exerciseLog, fieldsFor, mergeLog, needsCommit, newAddedItem, notSavedFields, parseValue, partOfKey,
  isEarlierDate, logWindowStart, plannedValue, rowFolds, setTick, setValue, showsFoldArrow, showsSessionLink, startsClosed, startsClosedOnDate, storedValue, valueSummary, valueText,
  type DayStore, type FieldSpec, type ItemChange, type LogRow, type StoredDay, type StoredItem,
} from "./today-log";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

export interface TodayOptions {
  plan: Plan & TodayPlan;
  cat: FitnessCatalog;
  date: string; // the date to show
  now: string; // the current date (YYYY-MM-DD)
  store?: DayStore | null; // without a store Today shows the plan only
  onDate: (date: string) => void;
}

// T11: a climber without a plan record, or with a record that lacks Schedule, Program or Planning.
export function renderNoToday(): El {
  return el("p", { class: "empty" }, ["No Plan data yet."]);
}

// T10: the view with its nodes. A render that comes from another read (the plan or the record ends) asks again with the
// same plan, store and current date and gets the same nodes: the date, the focus and a half-typed value stay.
export interface TodayInstance { plan: Plan; store: DayStore | null; now: string; kids: El[] }
export function showToday(prev: TodayInstance | null, o: TodayOptions): TodayInstance {
  const store = o.store ?? null;
  if (prev && prev.plan === o.plan && prev.store === store && prev.now === o.now) return prev;
  return { plan: o.plan, store, now: o.now, kids: renderToday(o) };
}

const NOT_PLANNED = "Not in the plan on this date.";
const ADDED_MARK = "Added";
const READ_FAILED = "The log of this day did not load. Try again later.";
const LOG_LOADING = "Loading\u2026";
const LOG_NONE = "No log in the last 3 months.";
const LOG_FAILED = "The log did not load. Try again later.";
type LogState = "none" | "loading" | "failed" | "ready"; // none: a later date, or no store

// T1 to T6, T12, T17 to T26: the date bar, the alert, the live region and the three parts. The parts keep their nodes;
// a change of the date fills them again.
export function renderToday(o: TodayOptions): El[] {
  let date = o.date;
  let shown = 0; // counts the dates that showed: a read, a save or a message that ends for an older one is dropped
  let alertDate: string | null = null;
  const alertBox = el("div", { class: "alert t-alert", role: "alert" });
  const { bar, live, show: showDate } = dateBar({ date, now: o.now, onStep: (d) => { show(d); o.onDate(d); } });
  const part = (title: string, none: string | null, addLabel: string) => {
    const list = el("ul", { class: "ticks" });
    const empty = el("p", { class: "empty" }, [none ?? ""]);
    // The add button and its choice (concept/04-track/today.md, Added items). The panel is filled again when the date shows.
    const button = el("button", { type: "button", class: "ghost", "aria-expanded": "false" }, [addLabel]) as HTMLButtonElement;
    const panel = el("div", { class: "add-panel", hidden: "" });
    panel.id = `t-add-${++counter}`;
    button.setAttribute("aria-controls", panel.id);
    const add = el("div", { class: "addbox", hidden: "" }, [button, panel]);
    return { h: el("h2", {}, [title]), list, empty, add, button, panel };
  };
  type Part = ReturnType<typeof part>;
  const activity = part("Activity", null, "Add activity"), habits = part("Habits", "No habits.", "Add habit"), micro = part("Micro exercises", "No micro exercises.", "Add micro exercise");
  const partOf = (key: string): Part => ({ activity, habits, micro })[partOfKey(key)];
  const fill = (p: Part, rows: El[]) => { p.list.replaceChildren(...rows); p.list.hidden = rows.length === 0; p.empty.hidden = rows.length > 0; };
  const setAlert = (text: string, forDate: string | null) => { alertBox.textContent = text; alertDate = text ? forDate : null; };

  // T34: when the view is gone, the store keeps the failure for the next view. Returns whether this view showed it.
  function saveFailed(e: unknown, forDate: string, mine: number): boolean {
    if (!alertBox.isConnected) { o.store!.reportFailure?.(forDate, e); return false; }
    setAlert((forDate === date && mine === shown ? "" : `${fullDayLabel(forDate)}: `) + describeSaveError(e), forDate);
    return true;
  }

  // The added items of the shown date, by key, and the keys with an add that has not ended.
  const addedKeys = new Set<string>(), adding = new Set<string>();
  let choices: AddChoices | null = null, addMode: "plain" | "loading" | "live" = "plain";
  let shownModel: ReturnType<typeof plannedWork> | null = null;
  // A row. `mode` "live" has a tick and fields that save; "loading" has them disabled; "plain" has neither.
  function row(r: LogRow, mode: "plain" | "loading" | "live", forDate: string, mine: number): El {
    const name = el("span", { class: "t-name" }, [r.title]);
    const item = el("span", { class: "t-item" }, [name, ...(r.note ? [el("span", { class: "t-note" }, [r.note])] : []), ...(r.added ? [el("span", { class: "tag added" }, [ADDED_MARK])] : r.planned ? [] : [el("span", { class: "t-note" }, [NOT_PLANNED])])]);
    const dose = r.dose ? [el("span", { class: "t-dose" }, [r.dose])] : [];
    const li = el("li", r.key ? { "data-key": r.key } : {});
    // S19: the row of a climbing activity links to Session on the same date. The link is no part of the tick label.
    const link = showsSessionLink(r.key) ? [el("a", { href: "#session", class: "session-link" }, ["Session"])] : [];
    if (mode === "plain" || !r.key) { li.append(item, ...dose, ...link); return li; }
    const key = r.key;
    const enabled = mode === "live";
    const box = el("input", { type: "checkbox" }) as HTMLInputElement;
    box.disabled = !enabled;
    // The summary of the values of a closed ticked row stands in the label, in the place of the dose (T59). It is aria-hidden, so that it is no part of
    // the tick name; the tick describes itself by it (aria-describedby).
    const sum = el("span", { class: "t-sum", id: `t-sum-${++counter}`, "aria-hidden": "true", hidden: "" });
    const label = el("label", { class: "t-check" }, [box, item, ...dose, sum]); // the dose is in the label: it wraps under the title, never left of it
    box.setAttribute("aria-describedby", sum.id);
    li.append(label, ...link);
    // T63: the information button of a row with an exercise, on the current date only. It sits after the tick label, on the title line.
    if (r.exercise && forDate === o.now && o.store?.readRange) {
      const info = el("button", { type: "button", class: "info t-info", "aria-label": `Log of ${r.title}`, "aria-haspopup": "dialog" }, ["i"]) as HTMLButtonElement;
      info.addEventListener("click", () => openExerciseLog(info, r.title, r.exercise!));
      label.after(info);
    }
    // An added row has a remove button, outside the tick label. The row leaves the date when the remove has saved.
    if (r.added && enabled) {
      const rm = el("button", { type: "button", class: "rm t-rm", "aria-label": `Remove ${r.title}` }, ["✕"]) as HTMLButtonElement;
      rm.addEventListener("click", () => {
        if (rm.disabled) return;
        // While the remove runs, no save starts for the row: a save after the remove must not bring the item back.
        const controls = [box, ...inputs.values()];
        const was = controls.map((c) => c.disabled);
        rm.disabled = true;
        controls.forEach((c) => { c.disabled = true; });
        o.store!.remove(forDate, key).then(() => {
          if (mine !== shown) return;
          addedKeys.delete(key);
          const p = partOf(key);
          li.remove();
          fill(p, [...p.list.children] as El[]);
          showChoices();
          p.button.focus();
        }, (e) => { rm.disabled = false; controls.forEach((c, i) => { c.disabled = was[i]; }); saveFailed(e, forDate, mine); });
      });
      li.append(rm);
    }

    // The state of the item. `item` is what the climber means; `confirmed` is what the server holds.
    const ex = o.cat.exercises.find((e) => e.id === r.exercise);
    const specs = fieldsFor(r.title, ex, r.doseRaw ?? undefined, r.item?.values ?? []);
    let want: StoredItem = r.item ? { done: r.item.done, exercise: r.item.exercise, values: r.item.values.map((v) => ({ ...v })) } : emptyItem(r.exercise);
    let confirmed: StoredItem = structuredClone(want);
    let pending = 0;
    box.checked = want.done;
    const msg = el("div", { class: "err t-msg" }); // one line for each field that has a message, with its name when the row has several fields
    const inputs = new Map<string, HTMLInputElement>();
    const committed = new Map<string, string>(); // the text of a field at its last good commit
    const prefilled = new Set<string>(); // fields that start with the value of the dose and have not changed
    const problems = new Map<string, string>(); // the id of a field that is invalid or not saved, and why
    const showProblems = () => {
      msg.replaceChildren(...[...problems].map(([id, why]) => el("p", {}, [(specs.length > 1 ? `${specs.find((f) => f.id === id)!.short}: ` : "") + why])));
    };
    const problem = (id: string, why: string | null) => {
      const input = inputs.get(id)!;
      if (why) { setClosed(false); problems.set(id, why); input.setAttribute("aria-invalid", "true"); input.setAttribute("aria-describedby", msgId); }
      else { problems.delete(id); input.removeAttribute("aria-invalid"); input.removeAttribute("aria-describedby"); }
      showProblems();
    };
    const msgId = `t-msg-${++counter}`;
    msg.id = msgId;

    const group = (g: FieldSpec["group"]): El => {
      const fs = specs.filter((f) => f.group === g);
      const cells = fs.map((f) => {
        const input = el("input", { type: "text", inputmode: "decimal", enterkeyhint: "done", autocomplete: "off", class: "val", "aria-label": f.name, "data-field": f.id }) as HTMLInputElement;
        input.disabled = !enabled;
        const stored = storedValue(want, f);
        const planned = r.item ? null : plannedValue(r.doseRaw ?? undefined, f);
        input.value = stored !== undefined ? valueText(stored) : planned !== null ? valueText(planned) : "";
        if (stored === undefined && planned !== null) prefilled.add(f.id);
        committed.set(f.id, input.value);
        inputs.set(f.id, input);
        return { f, input };
      });
      const unit = (f: FieldSpec) => el("span", { class: "unit" }, [UNIT_SHORT[f.unit]]);
      // A line of fields names its unit in its label, so that a wrapped line never leaves a unit that belongs to nothing.
      const many = fs.length > 1;
      if (g === "whole") return el("div", { class: "vgroup", "data-side": g }, cells.map(({ f, input }) => el("span", { class: "vf" }, [el("span", { class: "side-label" }, [f.unit === "mm-edge" ? "Edge" : "Weight"]), input, unit(f)])));
      const sided = g === "left" || g === "right";
      const label = sided ? `${g === "left" ? "Left" : "Right"} (${UNIT_SHORT[fs[0].unit]})` : many ? UNIT_NAME[fs[0].unit] : null;
      return el("div", { class: "vgroup", "data-side": g }, [...(label ? [el("span", { class: "side-label" }, [label])] : []), ...cells.map((c) => c.input), ...(label ? [] : [unit(fs[0])])]);
    };
    const groups = (["left", "right", "reps", "whole"] as const).filter((g) => specs.some((f) => f.group === g)).map(group);
    const vals = el("div", { class: "vals" }, groups);
    if (groups.length) li.append(vals);
    li.append(msg);
    if (!enabled) return li;

    // T58, T59: a tick closes a row that has value fields and shows a summary of the values; the fold arrow opens it again while the item stays ticked.
    const folds = rowFolds(specs);
    const fold = el("button", { type: "button", class: "fold t-fold", "aria-label": `Values of ${r.title}`, "aria-expanded": "true", "aria-controls": `t-vals-${++counter}`, hidden: "" }) as HTMLButtonElement;
    vals.id = fold.getAttribute("aria-controls")!;
    fold.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    if (folds) (li.querySelector(":scope > .t-rm") ?? vals).before(fold);
    const earlier = isEarlierDate(forDate, o.now); // T62: a row of an earlier date with a stored value starts closed
    let closed = false;
    const setClosed = (c: boolean) => {
      closed = c && folds;
      li.classList.toggle("closed", closed);
      fold.hidden = !showsFoldArrow(box.checked, earlier, want.values);
      fold.setAttribute("aria-expanded", String(!closed));
      sum.textContent = closed ? valueSummary(specs, want.values) : "";
      sum.hidden = !sum.textContent;
      label.classList.toggle("has-sum", !sum.hidden); // the summary takes the place of the dose
    };
    setClosed(startsClosedOnDate(want.done, specs, earlier, want.values));
    fold.addEventListener("click", () => setClosed(!closed));

    const flushPrefill = () => { // a field that starts with the value of the dose is logged with the first save of the item
      const add: StoredItem["values"] = [];
      for (const f of specs) {
        if (!prefilled.has(f.id)) continue;
        const p = parseValue(inputs.get(f.id)!.value, f.unit);
        if (p.ok && p.value !== null && storedValue(want, f) === undefined) add.push({ unit: f.unit, rep: f.rep, side: f.side, value: p.value });
        prefilled.delete(f.id);
      }
      return add;
    };
    // The change goes to the store, which applies it to the item that the server holds (T23). The order of the saves
    // of one date, and the wait of a read for them, are the work of the store (T32).
    const save = (change: (it: StoredItem) => StoredItem) => {
      const add = flushPrefill();
      const apply: ItemChange = (cur) => {
        let it = cur ?? emptyItem(r.exercise);
        for (const v of add) if (!it.values.some((x) => x.unit === v.unit && x.rep === v.rep && x.side === v.side)) it = { ...it, values: [...it.values, v] };
        return change(it);
      };
      want = apply(want);
      pending++;
      o.store!.save(forDate, key, apply).then((result) => {
        pending--; confirmed = result;
        if (alertDate === forDate) setAlert("", null);
        if (mine !== shown) return;
        for (const f of specs) if (clearsNotSaved(problems.get(f.id), inputs.get(f.id)!.value, result, f)) problem(f.id, null);
      }, (e) => {
        pending--;
        console.error("Saving the day failed:", e);
        if (!saveFailed(e, forDate, mine)) return;
        if (mine !== shown || pending > 0) return; // a later save of this item decides the state
        want = structuredClone(confirmed);
        box.checked = want.done;
        setClosed(startsClosedOnDate(want.done, specs, earlier, want.values));
        const texts = Object.fromEntries(specs.map((f) => [f.id, inputs.get(f.id)!.value]));
        for (const id of notSavedFields(specs, texts, want, prefilled)) problem(id, NOT_SAVED);
      });
    };
    // A value saves on its own and never changes the tick. Only the press of the climber ticks, and a tick closes the row.
    box.addEventListener("change", () => {
      const done = box.checked;
      save((it) => setTick(it, done));
      setClosed(startsClosed(done, specs));
    });
    for (const f of specs) {
      const input = inputs.get(f.id)!;
      // F6: a retry of a failed save is an action of the climber: Enter, or a changed text. Leaving the field is not.
      const commit = (retry: boolean) => {
        if (!needsCommit(input.value, committed.get(f.id), retry, problems.get(f.id))) return;
        const p = parseValue(input.value, f.unit);
        if (!p.ok) { problem(f.id, p.reason); return; }
        problem(f.id, null);
        committed.set(f.id, input.value);
        prefilled.delete(f.id);
        const value = p.value;
        save((it) => setValue(it, f, value));
        setClosed(closed);
      };
      input.addEventListener("change", () => commit(false));
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commit(true); } });
    }
    return li;
  }

  // T64, T65: the dialog of the log of one exercise, in the style of the helper dialogs. It reads the window once and writes nothing.
  function openExerciseLog(button: El, title: string, exercise: string): void {
    const id = `t-elog-${++counter}`;
    const body = el("div", { class: "helper-body" }, [el("p", { class: "empty" }, [LOG_LOADING])]);
    const close = el("button", { type: "button", class: "ghost" }, ["Close"]);
    const dialog = el("dialog", { class: "helper", "aria-labelledby": `${id}-title` }, [
      el("h2", { id: `${id}-title`, tabindex: "-1", autofocus: "" }, [title]), body, el("div", { class: "helper-foot" }, [close]),
    ]) as HTMLDialogElement;
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => { dialog.remove(); button.focus(); });
    document.body.append(dialog);
    dialog.showModal();
    o.store!.readRange!(logWindowStart(o.now), o.now).then((days) => {
      const entries = exerciseLog(days, exercise, o.cat, o.now);
      body.replaceChildren(...(entries.length
        ? [el("ul", { class: "elog" }, entries.map((e) => el("li", {}, [el("span", { class: "t-day" }, [fullDayLabel(e.date).slice(0, 3)]), " ", el("span", { class: "t-date" }, [fullDayLabel(e.date).slice(4)]), ...(e.summary ? [" ", el("span", { class: "t-sum" }, [e.summary])] : [])])))]
        : [el("p", { class: "empty" }, [LOG_NONE])]));
    }, (e) => {
      console.error("Reading the exercise log failed:", e);
      body.replaceChildren(el("p", { class: "empty" }, [LOG_FAILED]));
    });
  }

  function draw(model: ReturnType<typeof plannedWork>, stored: StoredDay | null, mode: "plain" | "loading" | "live"): void {
    const parts = mergeLog(model, stored, o.cat);
    const rows = (rs: LogRow[]) => rs.map((r) => row(r, mode, model.date, shown));
    fill(activity, rows(parts.activity));
    fill(habits, rows(parts.habits));
    fill(micro, rows(parts.micro));
    addedKeys.clear();
    for (const r of [...parts.activity, ...parts.habits, ...parts.micro]) if (r.added && r.key) addedKeys.add(r.key);
    shownModel = model; choices = addChoices(o.plan, o.cat, model); addMode = mode;
    showChoices();
  }

  // The add buttons and their choices (concept/04-track/today.md, Added items). A choice shows an item that the date holds, or
  // that is being added, as disabled.
  function showChoices(): void {
    const option = (c: AddChoice, p: Part) => {
      const b = el("button", { type: "button", class: "ghost choice", "data-key": c.key }, [c.title]) as HTMLButtonElement;
      b.disabled = addedKeys.has(c.key) || adding.has(c.key);
      b.addEventListener("click", () => addItem(c, p));
      return b;
    };
    const fillPanel = (p: Part, kids: El[]) => {
      p.panel.replaceChildren(...kids);
      p.add.hidden = addMode === "plain" || !choices;
      p.button.disabled = addMode !== "live";
      if (p.button.disabled) closeChoice(p);
    };
    if (!choices) return;
    fillPanel(activity, choices.activity.map((c) => option(c, activity)));
    fillPanel(habits, choices.habits.map((c) => option(c, habits)));
    fillPanel(micro, choices.micro.map((g) => el("div", { class: "add-group", role: "group", "aria-label": g.name }, [el("p", { class: "add-name" }, [g.name]), ...g.items.map((c) => option(c, micro))])));
  }
  function closeChoice(p: Part): void { p.panel.hidden = true; p.button.setAttribute("aria-expanded", "false"); }
  for (const p of [activity, habits, micro]) {
    p.button.addEventListener("click", () => {
      const open = p.panel.hidden;
      p.panel.hidden = !open;
      p.button.setAttribute("aria-expanded", String(open));
    });
    p.add.addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Escape" && !p.panel.hidden) { closeChoice(p); p.button.focus(); } });
  }
  // The save of an add ends before its row shows (no row for a failed add). Each item is added once per date; the transaction
  // keeps an item that another device added in the meantime.
  function addItem(c: AddChoice, p: Part): void {
    if (addMode !== "live" || !shownModel || addedKeys.has(c.key) || adding.has(c.key)) return;
    closeChoice(p);
    p.button.focus();
    const forDate = date, mine = shown, model = shownModel;
    const fresh = newAddedItem(c.kind, c.exercise, Date.now());
    adding.add(c.key);
    showChoices();
    o.store!.add(forDate, c.key, fresh).then((item) => {
      if (mine !== shown) return;
      adding.delete(c.key);
      const made = addedRow(model, o.cat, c.key, item);
      if (!made) { showChoices(); return; }
      addedKeys.add(c.key);
      p.list.append(row(made.row, "live", forDate, mine));
      fill(p, [...p.list.children] as El[]);
      showChoices();
    }, (e) => {
      console.error("Adding to the day failed:", e);
      if (mine === shown) { adding.delete(c.key); showChoices(); }
      saveFailed(e, forDate, mine);
    });
  }
  function show(d: string): void {
    date = d;
    const mine = ++shown;
    const model = plannedWork(o.plan, o.cat, d);
    showDate(d);
    setAlert("", null);
    adding.clear();
    const set = (s: LogState) => { bar.dataset.log = s; };
    if (!o.store || isLaterDate(d, o.now)) { set("none"); draw(model, null, "plain"); return; }
    // T26: the planned rows show at once; the ticks and fields wait, disabled, and the day record comes from the server.
    set("loading");
    draw(model, null, "loading");
    o.store.read(d).then((day) => {
      if (mine !== shown) return;
      set("ready");
      draw(model, day, "live");
    }, (e) => {
      if (mine !== shown) return;
      console.error("Reading the day failed:", e);
      set("failed");
      setAlert(READ_FAILED, d);
      draw(model, null, "plain");
    });
  }
  show(date);
  // T34: a save that failed after its view left shows its alert in this view. The subscription waits one turn, until the
  // caller has put the nodes in the page: a view that is not in the page cannot show an alert.
  Promise.resolve().then(() => {
    let off: (() => void) | undefined;
    off = o.store?.onFailure?.((d, e) => {
      if (!alertBox.isConnected) { off?.(); return false; }
      setAlert(`${fullDayLabel(d)}: ${describeSaveError(e)}`, d);
      return true;
    });
  });
  return [bar, alertBox, live, ...[activity, habits, micro].flatMap((p) => [p.h, p.list, p.empty, p.add])];
}
let counter = 0;
