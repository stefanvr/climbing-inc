// The day import of Session > Routes (concept/05-import.md, Day import): the tab "Import" of the route logging card shows one paste box for the day
// data of 8a.nu and TopLogger. Pure DOM: the rules are in route-import.ts, the writes go through the route store. The part keeps its state
// while the date changes, so that "Go to <date>" shows the preview on the new date.
import { dayLabel, fullDayLabel } from "./plan-logic";
import { routeSpans } from "./route-log-view";
import { readRoute, ROPES, type RouteRow, type RouteStore } from "./route-log";
import { autoId, autoNote, mergeAuto, type AutoRoute, type AutoTarget } from "./training-notes";
import {
  DELETE_FAILED, NOTES_FAILED, RESULT_CHOICES, canTick, drillChipOf, importRows, leftOut, leftOutLine, missingResults, otherDate, pickLine, pickOf, readDay, recordOf, replacedIds,
  replacesLine, saveLabel, savedLine, ticked, type Day, type ImportMaps, type ImportRow, type RowPick,
} from "./route-import";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

export interface ImportOptions {
  store: RouteStore;
  maps: ImportMaps;
  autoNotes?: AutoTarget; // where a save writes the automatic training notes (concept/04-track/training.md); without it a save writes no note
  date: () => string; // the date that Session shows
  stored: () => RouteRow[]; // the routes that the date holds
  goTo: (date: string) => void; // "Go to <date>": Session and Today show that date
  reload: () => void; // the list of the date reads again
  close: () => void; // a save worked: the card shows the tab "Add" again
}
export interface ImportPart {
  node: El;
  setOpen(on: boolean): void; // the tab "Import" is pressed (the panel shows) or not
  sync(): void; // the routes of the date were read again
}

export function renderImport(o: ImportOptions): ImportPart {
  let open = false;
  let text = "";
  let error = "";
  let day: Day | null = null;
  let rows: ImportRow[] = [];
  const picks = new Map<string, RowPick>(); // the picks of the climber by row id: they stay while the rows are made again
  let saving = false;
  let status = ""; // the result line of a save; it stays after the box closes
  let statusBad = false;

  const node = el("div", { class: "r-import" });

  const pickOfRow = (r: ImportRow): RowPick => {
    let p = picks.get(r.id);
    if (!p) { p = { tick: canTick(r), rope: r.rope, result: r.result }; picks.set(r.id, p); }
    return p;
  };
  const makeRows = () => {
    const stored = o.stored();
    rows = day ? importRows(day, o.maps, stored.map(pickOf)) : [];
    for (const r of rows) pickOfRow(r);
  };
  const list = () => rows.map(pickOfRow);

  // A redraw keeps the control that the climber used: its new copy takes the focus.
  function render(): void {
    const key = document.activeElement instanceof HTMLElement && node.contains(document.activeElement) ? document.activeElement.dataset.k : undefined;
    draw();
    if (key) node.querySelector<HTMLElement>(`[data-k="${CSS.escape(key)}"]`)?.focus();
  }

  function draw(): void {
    const kids: El[] = [];
    if (status) kids.push(el("p", { id: "ri-done", role: "status", class: statusBad ? "err" : "good" }, [status]));
    else kids.push(el("p", { id: "ri-done", role: "status" }));
    if (open) kids.push(panel());
    node.replaceChildren(...kids);
  }

  function panel(): El {
    const fs = el("fieldset", { id: "ri-panel", class: "r-form" }, [el("legend", {}, ["Import day data"])]);
    if (!day) { fs.append(...pasteBox()); return fs; }
    if (otherDate(day, o.date())) { fs.append(otherDateBlock(day)); return fs; }
    fs.append(...preview(day));
    return fs;
  }

  function pasteBox(): El[] {
    const ta = el("textarea", { id: "ri-text", rows: "4", spellcheck: "false", autocomplete: "off", "data-k": "text" }) as HTMLTextAreaElement;
    ta.value = text;
    ta.addEventListener("input", () => { text = ta.value; });
    const msg = el("p", { id: "ri-msg", class: "err", role: "status" }, [error]);
    const read = el("button", { type: "button", id: "ri-read", "data-k": "read" }, ["Read"]);
    read.addEventListener("click", () => {
      text = ta.value;
      const r = readDay(text);
      if ("error" in r) { error = r.error; render(); return; }
      error = ""; status = ""; day = r.day; picks.clear(); makeRows(); render();
    });
    return [
      el("div", { class: "field wide" }, [el("label", { for: "ri-text" }, ["Day data of 8a.nu or TopLogger"]), ta]),
      el("div", { class: "actions" }, [read, msg]),
    ];
  }

  function otherDateBlock(d: Day): El {
    const go = el("button", { type: "button", id: "ri-go", "data-k": "go" }, [`Go to ${dayLabel(d.date)}`]);
    go.addEventListener("click", () => { o.goTo(d.date); render(); });
    const cancel = el("button", { type: "button", class: "ghost", id: "ri-cancel", "data-k": "cancel" }, ["Cancel"]);
    cancel.addEventListener("click", clear);
    return el("div", { class: "notice", id: "ri-other" }, [el("p", { id: "ri-otherline" }, [`This data is of ${fullDayLabel(d.date)}.`]), el("div", { class: "actions" }, [go, cancel])]);
  }

  function clear(): void { day = null; rows = []; picks.clear(); text = ""; error = ""; render(); }

  function preview(d: Day): El[] {
    const out: El[] = [];
    const ids = o.stored().map((r) => r.id);
    const left = leftOut(d, ids);
    const ps = list();
    if (left > 0) out.push(el("p", { class: "hint", id: "ri-leftout" }, [leftOutLine(left)]));
    const chosen = ticked(rows, ps);
    const replaced = replacedIds(d, ids, chosen.filter((r) => r.kind === "route").length);
    if (replaced.length) out.push(el("p", { class: "hint", id: "ri-replaces" }, [replacesLine(replaced.length)]));
    const ul = el("ul", { class: "recent", id: "ri-list" });
    rows.forEach((r, i) => ul.append(rowLine(r, ps[i])));
    if (rows.length) out.push(ul);
    const left2 = missingResults(rows, ps);
    const save = el("button", { type: "button", id: "ri-save", "data-k": "save" }, [saving ? "Saving…" : saveLabel(chosen.length)]);
    if (left2 > 0 || saving || chosen.length === 0) save.setAttribute("aria-disabled", "true");
    save.addEventListener("click", () => { if (save.getAttribute("aria-disabled") !== "true") void doSave(d); });
    const cancel = el("button", { type: "button", class: "ghost", id: "ri-clear", "data-k": "clear" }, ["Cancel"]);
    cancel.addEventListener("click", () => { if (!saving) clear(); });
    out.push(el("div", { class: "actions" }, [save, cancel, el("p", { id: "ri-pick", role: "status" }, [left2 > 0 ? pickLine(left2) : ""])]));
    return out;
  }

  function rowLine(r: ImportRow, p: RowPick): El {
    const cb = el("input", { type: "checkbox", "aria-label": "Import", "data-k": `tick-${r.id}` }) as HTMLInputElement;
    cb.checked = p.tick;
    if (!canTick(r)) cb.disabled = true;
    cb.addEventListener("change", () => { p.tick = cb.checked; render(); });
    const view = readRoute(r.id, { ...r.record, rope: r.kind === "boulder" ? null : p.rope, result: r.needsResult ? p.result : r.record.result });
    const label = el("label", { class: "routetext rchk" }, [cb, el("span", { class: "rchk-text" }, view ? routeSpans(view) : [])]);
    const li = el("li", { class: "routeli pick", "data-id": r.id }, [label]);
    const group = (name: string, opts: [string, string][], on: (v: string) => boolean, press: (v: string) => void, cls = ""): El => {
      const g = el("div", { class: `chips${cls ? " " + cls : ""}`, role: "group", "aria-label": name });
      for (const [v, t] of opts) {
        const b = el("button", { type: "button", class: "chip", "aria-pressed": String(on(v)), "data-value": v, "data-k": `${name}-${r.id}-${v}` }, [t]);
        b.addEventListener("click", () => { press(v); render(); });
        g.append(b);
      }
      return g;
    };
    if (r.ropeChoice) li.append(group("Rope", ROPES, (v) => p.rope === v, (v) => { p.rope = v; }));
    if (r.needsResult && canTick(r)) li.append(group("Result", RESULT_CHOICES, (v) => p.result === v, (v) => { p.result = p.result === v ? null : v; }, "results"));
    const notes: string[] = [];
    if (r.tag) notes.push(r.tag);
    if (r.note) notes.push(r.note);
    if (r.noDrillLink) notes.push("no drill link");
    if (r.saved) notes.push("saved");
    if (notes.length) li.append(el("p", { class: "hint rimsg" }, [notes.join(" · ")]));
    if (r.problem) li.append(el("p", { class: "err rimsg" }, [r.problem]));
    return li;
  }

  // The writes run one after another, in climbing order. Then the automatic notes of the routes that the date did not hold before. The 8a.nu
  // routes that a TopLogger day replaces go after the writes, so that a failed write loses nothing.
  async function doSave(d: Day): Promise<void> {
    const ps = list();
    const chosen = ticked(rows, ps);
    const picked = rows.map((r, i) => [r, ps[i]] as const).filter(([r, p]) => canTick(r) && p.tick);
    const recs = picked.map(([r, p]) => recordOf(r, p));
    const ids = o.stored().map((r) => r.id);
    const gone = replacedIds(d, ids, chosen.filter((r) => r.kind === "route").length);
    saving = true; status = ""; render();
    let done = 0;
    try { for (const rec of recs) { await o.store.put(d.date, rec); done++; } } catch (e) { console.error("Saving the imported routes failed:", e); }
    let line = savedLine(done, recs.length);
    let ok = done === recs.length;
    const fresh: AutoRoute[] = picked.slice(0, done).map(([r], i) => ({ r, rec: recs[i] })).filter((x) => !x.r.saved)
      .map(({ r, rec }) => ({ id: r.id, chip: drillChipOf(o.maps, rec.comment), drills: rec.drills.filter((x): x is string => typeof x === "string") }));
    let notesBad = false;
    if (o.autoNotes && fresh.length) {
      const target = o.autoNotes, created = new Date().toISOString();
      try {
        const add = autoNote(fresh, target.skills, target.order);
        if (add) await target.notes.merge(d.date, autoId(d.date), (old) => mergeAuto(old, add, d.date, created, target.order));
      } catch (e) { console.error("Writing the automatic training notes failed:", e); notesBad = true; line = `${line} ${NOTES_FAILED}`; }
    }
    if (ok && gone.length) {
      try { for (const id of gone) await o.store.remove(d.date, id); } catch (e) { console.error("Deleting the 8a.nu routes failed:", e); ok = false; line = `${line} ${DELETE_FAILED}`; }
    }
    saving = false;
    if (ok) { day = null; rows = []; picks.clear(); text = ""; error = ""; open = false; }
    status = line; statusBad = !ok || notesBad;
    if (ok) o.close();
    render();
    o.reload();
  }

  draw();
  return { node, setOpen(on) { open = on; render(); }, sync() { makeRows(); render(); } };
}
