// The Today view (scenarios/track.md, T1 to T29): the planned work of one date, and its log. Pure DOM functions: the plan
// record, the Catalog and the day store come in as arguments. The date bar changes the date in place, so the pressed
// button keeps the keyboard focus. `onDate` tells the caller which date the climber browsed to.
// A render that comes from another read gives the same nodes back (showToday), so that the browsed date, the focus
// and a half-typed value stay (T10).
import type { FitnessCatalog } from "./catalog-view";
import { addDays, fullDayLabel } from "./plan-logic";
import type { Plan } from "./plan-view";
import { plannedWork, type TodayPlan } from "./today";
import {
  UNIT_NAME, UNIT_SHORT, describeSaveError, emptyItem, fieldsFor, mergeLog, parseValue, plannedValue, setTick, setValue,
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
const READ_FAILED = "The log of this day did not load. Try again later.";
type LogState = "none" | "loading" | "failed" | "ready"; // none: a later date, or no store

// T1 to T6, T12, T17 to T26: the date bar, the alert, the live region and the three parts. The parts keep their nodes;
// a change of the date fills them again.
export function renderToday(o: TodayOptions): El[] {
  let date = o.date;
  let shown = 0; // counts the dates that showed: a read, a save or a message that ends for an older one is dropped
  let alertDate: string | null = null;
  const dateText = el("span", { class: "datetext" });
  const datepick = el("div", { class: "datepick" }, [dateText]);
  const alertBox = el("div", { class: "alert t-alert", role: "alert" });
  const live = el("p", { class: "sr-only", role: "status" }); // T9: announces the new date, empty at the start
  const button = (keep: string, text: string, label: string | null, cls: string, to: () => string): El => {
    const b = el("button", { type: "button", class: cls, "data-keep": keep, ...(label ? { "aria-label": label } : {}) }, [text]);
    b.addEventListener("click", () => { show(to()); live.textContent = fullDayLabel(date); o.onDate(date); });
    return b;
  };
  const bar = el("div", { class: "daynav t-nav" }, [
    button("prev", "‹", "Previous day", "arrow ghost", () => addDays(date, -1)),
    datepick,
    button("next", "›", "Next day", "arrow ghost", () => addDays(date, 1)),
    Object.assign(button("today", "Today", null, "ghost", () => o.now), { id: "t-today" }),
  ]);
  const part = (title: string, none: string | null) => {
    const list = el("ul", { class: "ticks" });
    const empty = el("p", { class: "empty" }, [none ?? ""]);
    return { h: el("h2", {}, [title]), list, empty };
  };
  const activity = part("Activity", null), habits = part("Habits", "No habits."), micro = part("Micro exercises", "No micro exercises.");
  const fill = (p: ReturnType<typeof part>, rows: El[]) => { p.list.replaceChildren(...rows); p.list.hidden = rows.length === 0; p.empty.hidden = rows.length > 0; };
  const setAlert = (text: string, forDate: string | null) => { alertBox.textContent = text; alertDate = text ? forDate : null; };

  // A row. `mode` "live" has a tick and fields that save; "loading" has them disabled; "plain" has neither.
  function row(r: LogRow, mode: "plain" | "loading" | "live", forDate: string, mine: number): El {
    const name = el("span", { class: "t-name" }, [r.title]);
    const item = el("span", { class: "t-item" }, [name, ...(r.note ? [el("span", { class: "t-note" }, [r.note])] : []), ...(r.planned ? [] : [el("span", { class: "t-note" }, [NOT_PLANNED])])]);
    const dose = r.dose ? [el("span", { class: "t-dose" }, [r.dose])] : [];
    const li = el("li", r.key ? { "data-key": r.key } : {});
    if (mode === "plain" || !r.key) { li.append(item, ...dose); return li; }
    const key = r.key;
    const enabled = mode === "live";
    const box = el("input", { type: "checkbox" }) as HTMLInputElement;
    box.disabled = !enabled;
    const label = el("label", { class: "t-check" }, [box, item, ...dose]); // the dose is in the label: it wraps under the title, never left of it
    li.append(label);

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
      if (why) { problems.set(id, why); input.setAttribute("aria-invalid", "true"); input.setAttribute("aria-describedby", msgId); }
      else { problems.delete(id); input.removeAttribute("aria-invalid"); input.removeAttribute("aria-describedby"); }
      showProblems();
    };
    const msgId = `t-msg-${++counter}`;
    msg.id = msgId;
    const textOf = (v: number | undefined) => (v === undefined ? "" : String(v));
    const valueOf = (it: StoredItem, f: FieldSpec) => it.values.find((v) => v.unit === f.unit && v.rep === f.rep && v.side === f.side)?.value;

    const group = (g: FieldSpec["group"]): El => {
      const fs = specs.filter((f) => f.group === g);
      const cells = fs.map((f) => {
        const input = el("input", { type: "text", inputmode: "decimal", enterkeyhint: "done", autocomplete: "off", class: "val", "aria-label": f.name, "data-field": f.id }) as HTMLInputElement;
        input.disabled = !enabled;
        const stored = valueOf(want, f);
        const planned = r.item ? null : plannedValue(r.doseRaw ?? undefined, f);
        input.value = stored !== undefined ? textOf(stored) : planned !== null ? textOf(planned) : "";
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
    if (groups.length) li.append(el("div", { class: "vals" }, groups));
    li.append(msg);
    if (!enabled) return li;

    const flushPrefill = () => { // a field that starts with the value of the dose is logged with the first save of the item
      const add: StoredItem["values"] = [];
      for (const f of specs) {
        if (!prefilled.has(f.id)) continue;
        const p = parseValue(inputs.get(f.id)!.value, f.unit);
        if (p.ok && p.value !== null && valueOf(want, f) === undefined) add.push({ unit: f.unit, rep: f.rep, side: f.side, value: p.value });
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
        for (const f of specs) if (problems.get(f.id) === "Not saved" && inputs.get(f.id)!.value === textOf(valueOf(result, f))) problem(f.id, null);
      }, (e) => {
        pending--;
        console.error("Saving the day failed:", e);
        // T34: when the view is gone, the store keeps the failure for the next view.
        if (!alertBox.isConnected) { o.store!.reportFailure?.(forDate, e); return; }
        setAlert((forDate === date && mine === shown ? "" : `${fullDayLabel(forDate)}: `) + describeSaveError(e), forDate);
        if (mine !== shown || pending > 0) return; // a later save of this item decides the state
        want = structuredClone(confirmed);
        box.checked = want.done;
        for (const f of specs) {
          const input = inputs.get(f.id)!;
          const t = parseValue(input.value, f.unit);
          if (t.ok && (t.value ?? undefined) !== valueOf(want, f) && !prefilled.has(f.id)) problem(f.id, "Not saved");
        }
      });
    };
    // F3: a value that the climber typed ticks the item when the field loses the focus. When the press that moved the focus
    // is a press on this tick, the click would untick it again: the item must end ticked, with its value.
    let pressing = false, tickedByValue = false;
    label.addEventListener("pointerdown", () => { pressing = true; tickedByValue = false; setTimeout(() => { pressing = false; }, 1500); }, true);
    label.addEventListener("click", () => setTimeout(() => { pressing = false; tickedByValue = false; }, 0), true);
    box.addEventListener("change", () => {
      if (pressing && tickedByValue && !box.checked) { box.checked = true; tickedByValue = false; return; }
      const done = box.checked;
      save((it) => setTick(it, done));
    });
    for (const f of specs) {
      const input = inputs.get(f.id)!;
      // F6: a retry of a failed save is an action of the climber: Enter, or a changed text. Leaving the field is not.
      const commit = (retry: boolean) => {
        if (input.value === committed.get(f.id) && !(retry && problems.get(f.id) === "Not saved")) return;
        const p = parseValue(input.value, f.unit);
        if (!p.ok) { problem(f.id, p.reason); return; }
        problem(f.id, null);
        committed.set(f.id, input.value);
        prefilled.delete(f.id);
        const value = p.value, was = box.checked;
        save((it) => setValue(it, f, value));
        box.checked = want.done;
        if (pressing && !was && box.checked) tickedByValue = true;
      };
      input.addEventListener("change", () => commit(false));
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commit(true); } });
    }
    return li;
  }

  function draw(model: ReturnType<typeof plannedWork>, stored: StoredDay | null, mode: "plain" | "loading" | "live"): void {
    const parts = mergeLog(model, stored, o.cat);
    const rows = (rs: LogRow[]) => rs.map((r) => row(r, mode, model.date, shown));
    fill(activity, rows(parts.activity));
    fill(habits, rows(parts.habits));
    fill(micro, rows(parts.micro));
  }
  function show(d: string): void {
    date = d;
    const mine = ++shown;
    const model = plannedWork(o.plan, o.cat, d);
    dateText.textContent = fullDayLabel(d);
    if (d === o.now) datepick.setAttribute("aria-current", "date"); else datepick.removeAttribute("aria-current");
    setAlert("", null);
    const set = (s: LogState) => { bar.dataset.log = s; };
    if (!o.store || d > o.now) { set("none"); draw(model, null, "plain"); return; }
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
  return [bar, alertBox, live, ...[activity, habits, micro].flatMap((p) => [p.h, p.list, p.empty])];
}
let counter = 0;
