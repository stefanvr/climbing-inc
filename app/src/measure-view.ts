// The Measure view (scenarios/track/measure.md, M1 to M5, M11 to M15, M18, M19, M26 to M28): the test values of one date. Pure DOM functions: the
// program record, the Catalog and the measure store come in as arguments. The date bar is the one of Today (date-bar.ts). A render that
// comes from another read gives the same nodes back (showMeasure), so that the form, the focus and the typed value stay.
import { dateBar } from "./date-bar";
import type { FitnessCatalog } from "./catalog";
import { fullDayLabel, isLaterDate } from "./plan-logic";
import type { Program } from "./plan";
import {
  LATER, NOTHING_TO_SAVE, NO_MEASURES, READ_FAILED, UNSAVED, extraStep, formOf, measureSummary, mergeMeasure, noteProblem, prepareSave, readMeasure, readMeasures, resultLine, sameForm, sectionStartsOpen, sideKey, sidesFor,
  testRows, unitFor, valueKey, type MeasureForm, type MeasureStore, type Side, type StoredMeasure, type TestRow,
} from "./measure";
import { describeSaveError } from "./today-log";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

export interface MeasureOptions {
  program: Program; // the test values and the side quests of the plan
  cat: FitnessCatalog; // the steps and their units
  date: string; // the date to show
  now: string; // the current date (YYYY-MM-DD)
  store: MeasureStore;
  drafts: Map<string, MeasureForm>; // the unsaved input by date: it lives as long as the app (M20)
  onDate: (date: string) => void;
}
export interface MeasureInstance { program: Program; store: MeasureStore; now: string; kids: El[] }
// A render that comes from another read asks again with the same program and store and gets the same nodes.
export function showMeasure(prev: MeasureInstance | null, o: MeasureOptions): MeasureInstance {
  if (prev && prev.program === o.program && prev.store === o.store && prev.now === o.now) return prev;
  return { program: o.program, store: o.store, now: o.now, kids: renderMeasure(o) };
}

export function renderMeasure(o: MeasureOptions): El[] {
  let date = o.date;
  let shown = 0; // counts the dates that showed: a read, a save or a message that ends for an older one is dropped
  let phase: "none" | "loading" | "failed" | "ready" = "none";
  let readFailed = false;
  let focusKey: string | null = null; // the history row that the climber pressed: its row takes the focus when the date has shown
  const rows = testRows(o.program, o.cat);
  const order = rows.map((r) => r.id);
  const foldOpen = new Map<string, boolean>(); // M26: the open or closed state of the card by date; it lives as long as the view

  const alertBox = el("div", { class: "alert m-alert", role: "alert" });
  const setAlert = (text: string) => { alertBox.textContent = text || (readFailed ? READ_FAILED : ""); };
  const { bar, live, show: showDate } = dateBar({ date, now: o.now, onStep: (d) => { show(d); o.onDate(d); } });
  const node = el("div", { class: "measure" }); // a div, not a section: `section` has a padding of 32 px above (L15)
  const paint = (state: typeof phase, kids: El[]) => {
    phase = state; node.dataset.state = state; bar.dataset.log = state;
    node.replaceChildren(...kids);
    if (state === "ready" && focusKey) node.querySelector<El>(`[data-keep="${CSS.escape(focusKey)}"]`)?.focus();
    if (state !== "loading") focusKey = null;
  };

  // M19: a press on a row of the history sets the Track date to the date of that row.
  const pressRow = (d: string) => { focusKey = `m-h-${d}`; live.textContent = fullDayLabel(d); show(d); o.onDate(d); };
  function historyList(hist: StoredMeasure[]): El {
    if (!hist.length) return el("p", { id: "m-empty", class: "empty" }, [NO_MEASURES]);
    const ul = el("ul", { class: "recent m-history", id: "m-history" });
    for (const m of hist) {
      const b = el("button", { type: "button", class: "m-hrow", "data-keep": `m-h-${m.date}`, "data-date": m.date }, [
        el("span", { class: "m-hdate" }, [fullDayLabel(m.date)]),
        ...m.results.map((r) => el("span", { class: "m-hline" }, [resultLine(r, rows, o.cat)])),
      ]);
      b.addEventListener("click", () => pressRow(m.date));
      ul.append(el("li", {}, [b]));
    }
    return ul;
  }

  // The form and the history of one date. `forDate` and `mine` tell which date showed when they were built.
  function build(forDate: string, mine: number, stored: StoredMeasure | null, hist: StoredMeasure[]): El[] {
    let base = formOf(stored, rows, o.cat); // the form that the stored measure gives; `f` is what the climber means
    const f: MeasureForm = structuredClone(o.drafts.get(forDate) ?? base);
    // M20: input that differs from the stored measure stays in memory by date.
    const unsaved = el("p", { class: "hint s-unsaved", id: "m-unsaved" });
    const changed = () => {
      const same = sameForm(f, base);
      if (same) o.drafts.delete(forDate); else o.drafts.set(forDate, structuredClone(f));
      unsaved.textContent = same ? "" : UNSAVED;
      clearSaved(); // "Saved." goes at the next change of the form
    };
    let current = stored; // the stored measure that the summary shows; a good save replaces it
    // M27, M28: the summary line of the closed card. The domain gives the text. After a good save the summary line ends with "Saved." in a live region.
    const sumText = document.createTextNode("");
    const savedEl = el("span", { class: "fold-saved", role: "status" });
    const sumEl = el("span", { class: "fold-sum", id: "m-summary" });
    sumEl.append(sumText, savedEl);
    const refreshSum = () => { sumEl.classList.toggle("none", !sumText.data && !savedEl.textContent); };
    const summarise = () => { sumText.data = measureSummary(current, rows, o.cat); refreshSum(); };
    const clearSaved = () => { savedEl.textContent = ""; refreshSum(); };
    let saving = false;
    const status = el("p", { id: "m-status", role: "status" });
    const say = (text: string, bad = false) => { status.textContent = text; status.className = bad ? "err" : "good"; };
    const msgs = new Map<string, El>(); // `step:{id}`, `{id}:{side}` and `note`: the message at a field
    const msg = (key: string): El => { let m = msgs.get(key); if (!m) { m = el("p", { class: "err", id: `m-msg-${key.replace(/[^a-z0-9]+/gi, "-")}` }); msgs.set(key, m); } return m; };
    const clear = (key: string) => { const m = msgs.get(key); if (m) m.textContent = ""; say(""); };

    const rowNodes = rows.map((row) => {
      const rf = (f.rows[row.id] ??= structuredClone(base.rows[row.id])); // a draft from before a change of Program may lack the row
      const values = el("div", { class: "m-values" });
      const drawValues = () => {
        values.replaceChildren(...sidesFor(row, rf.step, o.cat).map((side: Side | null) => {
          const key = valueKey(row.id, side);
          const unit = unitFor(row, rf.step, o.cat);
          const name = [row.label, side, unit].filter(Boolean).join(", ");
          const input = el("input", { type: "text", inputmode: "decimal", autocomplete: "off", "data-id": row.id, "data-side": side ?? "", "aria-label": name, "aria-describedby": msg(key).id }) as HTMLInputElement;
          input.value = rf.values[sideKey(side)];
          input.addEventListener("input", () => { rf.values[sideKey(side)] = input.value; clear(key); changed(); });
          return el("div", { class: "m-val" }, [
            el("div", { class: "m-valrow" }, [...(side ? [el("span", { class: "m-side" }, [side])] : []), input, ...(unit ? [el("span", { class: "m-unit" }, [unit])] : [])]),
            msg(key),
          ]);
        }));
      };
      const kids: El[] = [el("span", { class: "lab" }, [row.label])];
      if (row.kind === "ladder") {
        const select = el("select", { "data-id": row.id, "aria-label": `${row.label}, step`, "aria-describedby": msg(`step:${row.id}`).id }) as HTMLSelectElement;
        select.append(el("option", { value: "" }, ["Step"]), ...row.steps.map((s) => el("option", { value: s.id }, [s.title])));
        // A stored step that the set lacks (the set changed) shows as one extra option with its id.
        const extra = extraStep(row, rf.step);
        if (extra !== null) select.append(el("option", { value: extra }, [extra]));
        select.value = rf.step ?? "";
        select.addEventListener("change", () => { rf.step = select.value === "" ? null : select.value; clear(`step:${row.id}`); drawValues(); changed(); });
        kids.push(select, msg(`step:${row.id}`));
      }
      drawValues();
      kids.push(values);
      return el("div", { class: "field wide m-row", "data-id": row.id }, kids);
    });

    const note = el("textarea", { id: "m-note", rows: "2", "aria-describedby": msg("note").id }) as HTMLTextAreaElement;
    note.value = f.note;
    note.addEventListener("input", () => { f.note = note.value; msg("note").textContent = noteProblem(f.note) ?? ""; say(""); changed(); });
    const save = el("button", { type: "button", id: "m-save" }, ["Save"]);

    const history = el("div", { class: "m-historybox" }, [historyList(hist)]);
    const refreshHistory = () => {
      o.store.list().then((raws) => { if (mine === shown) history.replaceChildren(historyList(readMeasures(raws, order))); },
        (e) => { console.error("Reading the measures failed:", e); });
    };

    // S9 as in Session: a press does nothing while a save runs. The button stays enabled for the keyboard: `aria-disabled` keeps the focus.
    save.addEventListener("click", () => {
      if (saving) return;
      const p = prepareSave(f, rows, o.cat);
      const np = noteProblem(f.note);
      for (const m of msgs.values()) m.textContent = "";
      for (const [id, t] of Object.entries(p.problems.steps)) msg(`step:${id}`).textContent = t;
      for (const [k, t] of Object.entries(p.problems.values)) msg(k).textContent = t;
      if (np) msg("note").textContent = np;
      const bad = [...msgs.values()].find((m) => m.textContent);
      if (bad) { // nothing is stored; the focus goes to the first field with a message
        [...node.querySelectorAll<El>("select, input, textarea")].find((c) => c.getAttribute("aria-describedby") === bad.id)?.focus();
        return;
      }
      if (p.empty) { say(NOTHING_TO_SAVE); return; } // nothing entered: nothing to store
      saving = true;
      save.setAttribute("aria-disabled", "true");
      setAlert(""); say("");
      const snapshot = structuredClone(f);
      o.store.save(forDate, (old) => mergeMeasure(old, p.entries, p.note, forDate, order)).then((rec) => {
        saving = false; save.removeAttribute("aria-disabled");
        const d = o.drafts.get(forDate);
        if (d && sameForm(d, snapshot)) o.drafts.delete(forDate); // input that the climber changed during the save stays
        base = snapshot;
        unsaved.textContent = sameForm(f, base) ? "" : UNSAVED;
        if (mine !== shown) return;
        // M28: the card closes, the summary shows the stored measure and ends with "Saved.", and the focus moves to the summary line.
        say("");
        current = rec;
        foldOpen.set(forDate, false);
        fold.open = false;
        savedEl.textContent = " Saved.";
        summarise();
        (fold.querySelector("summary") as HTMLElement).focus();
        refreshHistory();
      }, (e) => {
        saving = false; save.removeAttribute("aria-disabled");
        console.error("Saving the measure failed:", e);
        // The view is gone: the store keeps the failure for the next view.
        if (!alertBox.isConnected) { o.store.reportFailure?.(forDate, e); return; }
        // The form of this date is on the page: the message stands in the status line at the button (the top alert stays empty, so that a
        // screen reader announces it once). Otherwise the alert shows it, with the date.
        if (forDate === date && mine === shown && phase === "ready") say(describeSaveError(e), true);
        else setAlert(`${fullDayLabel(forDate)}: ${describeSaveError(e)}`);
      });
    });

    const form = el("fieldset", { class: "m-form", id: "m-form" }, [
      el("legend", { class: "sr-only" }, ["Measure"]),
      el("div", { class: "fields session" }, [
        ...rowNodes,
        el("div", { class: "field wide" }, [el("label", { for: "m-note" }, ["Note (optional)"]), note, msg("note")]),
      ]),
      el("div", { class: "actions" }, [save, status]),
      unsaved,
    ]);
    unsaved.textContent = sameForm(f, base) ? "" : UNSAVED;
    summarise();
    const fold = el("details", { class: "fold-card m-fold" }, [el("summary", {}, ["Measure", sumEl]), form]) as HTMLDetailsElement;
    fold.open = foldOpen.get(forDate) ?? sectionStartsOpen(forDate, o.now);
    fold.addEventListener("toggle", () => { foldOpen.set(forDate, fold.open); if (fold.open) clearSaved(); });
    return [el("h2", {}, ["Log"]), fold, el("h2", {}, ["History"]), history];
  }

  function show(d: string): void {
    date = d;
    const mine = ++shown;
    showDate(d);
    readFailed = false; setAlert("");
    if (isLaterDate(d, o.now)) { paint("none", [el("p", { class: "empty m-later" }, [LATER])]); return; } // a later date has no form, no history, no read and no save
    paint("loading", []);
    // The measure of the date and the history come from the server each time a date shows; a read of the date waits for its saves.
    Promise.all([o.store.read(d), o.store.list()]).then(([raw, list]) => {
      if (mine !== shown) return;
      paint("ready", build(d, mine, readMeasure(raw, d), readMeasures(list, order)));
    }, (e) => {
      if (mine !== shown) return;
      console.error("Reading the measures failed:", e);
      readFailed = true; setAlert("");
      paint("failed", [el("p", { class: "err", id: "m-readfail" }, [READ_FAILED])]);
    });
  }
  show(date);
  // A save that failed after its view left shows its alert in this view. The subscription waits one turn, until the caller has put the
  // nodes in the page: a view that is not in the page cannot show an alert.
  Promise.resolve().then(() => {
    let off: (() => void) | undefined;
    off = o.store.onFailure?.((d, e) => {
      if (!alertBox.isConnected) { off?.(); return false; }
      setAlert(`${fullDayLabel(d)}: ${describeSaveError(e)}`);
      return true;
    });
  });
  return [bar, alertBox, live, node];
}
