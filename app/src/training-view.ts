// The Training view (scenarios/track/training.md, N1 to N14, N18): the training notes of one date, as cards, and the form of a manual
// note. Pure DOM functions: the note store, the route store, the training catalog and the unsaved input come in as arguments. The date
// bar is the one of Today (date-bar.ts). A render that comes from another read gives the same nodes back (showNotes), so that the
// cards, the focus and the typed text stay.
import { dateBar } from "./date-bar";
import { fullDayLabel, isLaterDate } from "./plan-logic";
import { readRoutes, type RouteRow, type RouteStore, type StoredRoute } from "./route-log";
import { routeSpans } from "./route-log-view";
import type { ImportMaps } from "./route-import";
import {
  CHIPS, CHIP_TEXT, LATER, READ_FAILED, applyChanges, changesOf, describeNoteError, describeRebuildError, emptyNoteForm, emptyProblem, extraTags, firstProblem, formOf, isStartForm,
  newNote, nextNumber, noteProblems, readNote, readNotes, rebuildAuto, rebuildPlan, sameNoteForm, withNote, type DateDraft, type NoteFailure, type NoteForm, type NoteRow, type NoteStore,
} from "./training-notes";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}
const UNSAVED = "Not saved yet."; // PROVISIONAL: the wording of this line (as in Session)
export interface CatalogTags { skills: { id: string; title: string; drills?: string[] }[]; drills: { id: string; title: string }[] }

export interface NotesOptions {
  catalog: CatalogTags; // the training catalog: the tags
  date: string; // the date to show
  now: string; // the current date (YYYY-MM-DD)
  store: NoteStore;
  routes: RouteStore; // the logged routes of the date: the checkboxes and the route lines
  drafts: Map<string, DateDraft>; // the unsaved input by date: it lives as long as the app
  onDate: (date: string) => void;
  maps?: ImportMaps; // the mapping files of the day import: the button "Rebuild notes" parses the comments with them; without them it does not show
}
export interface NotesInstance { store: NoteStore; routes: RouteStore; now: string; kids: El[] }
// A render that comes from another read asks again with the same stores and gets the same nodes.
export function showNotes(prev: NotesInstance | null, o: NotesOptions): NotesInstance {
  if (prev && prev.store === o.store && prev.routes === o.routes && prev.now === o.now) return prev;
  return { store: o.store, routes: o.routes, now: o.now, kids: renderNotes(o) };
}

interface Fields {
  nodes: El[];
  sync(): void; // everything that the fields show follows the form
  readInputs(): void; // a value typed directly before a press
  showProblems(): void;
  text: HTMLTextAreaElement;
  first: El;
}

export function renderNotes(o: NotesOptions): El[] {
  let date = o.date;
  let shown = 0; // counts the dates that showed: a read, a save or a message that ends for an older one is dropped
  let phase: "none" | "loading" | "failed" | "ready" = "none";
  let readFailed = false;
  let rows: NoteRow[] = [];
  let routeRows: RouteRow[] = [];
  const busyDates = new Set<string>(); // the dates with an add, a change or a delete that runs: a step to another date keeps them
  const skills = o.catalog.skills, drills = o.catalog.drills;
  const order = [...skills, ...drills].map((x) => x.id);
  const titleOf = (id: string) => [...skills, ...drills].find((x) => x.id === id)?.title ?? id;

  const alertBox = el("div", { class: "alert n-alert", role: "alert" });
  const setAlert = (text: string) => { alertBox.textContent = text || (readFailed ? READ_FAILED : ""); };
  const { bar, live, show: showDate } = dateBar({ date, now: o.now, onStep: (d) => { show(d); o.onDate(d); } });
  const node = el("section", { class: "notes" });
  const paint = (state: string, kids: El[]) => { phase = state as typeof phase; node.dataset.state = state; bar.dataset.log = state; node.replaceChildren(...kids); };

  const draftOf = (d: string): DateDraft => { let x = o.drafts.get(d); if (!x) { x = { add: null, cards: new Map() }; o.drafts.set(d, x); } return x; };
  const tidy = (d: string) => { const x = o.drafts.get(d); if (x && !x.add && x.cards.size === 0) o.drafts.delete(d); };

  // The fields of a note, shared by the add form and the editor of a card. `f` is the form that the fields show and change in place;
  // `changed` tells the owner that the input changed.
  // `textOnly` (an automatic note): the editor holds the Text box only (N21).
  function buildFields(f: NoteForm, idp: string, changed: () => void, routeIds: string[], textOnly = false): Fields {
    const chipGroup = (label: string, opts: { value: string; text: string }[], isOn: (v: string) => boolean, onPress: (v: string) => void): El & { sync(): void } => {
      const group = el("div", { class: "chips", role: "group", "aria-label": label }, opts.map((x) => {
        const c = el("button", { type: "button", class: "chip", "data-value": x.value, "aria-pressed": "false" }, [x.text]);
        c.addEventListener("click", () => { onPress(x.value); sync(); showProblems(); changed(); });
        return c;
      })) as El & { sync(): void };
      group.sync = () => { for (const c of group.children) c.setAttribute("aria-pressed", isOn(c.getAttribute("data-value")!) ? "true" : "false"); };
      return group;
    };
    const toggleTag = (v: string) => { f.tags = f.tags.includes(v) ? f.tags.filter((t) => t !== v) : [...f.tags, v]; };
    // A tag that the form holds and that the catalog lacks shows as one extra chip in Skills, pressed (N6).
    const extra = extraTags(f.tags, order).map((t) => ({ value: t, text: t }));
    const skillG = chipGroup("Skills", [...skills.map((s) => ({ value: s.id, text: s.title })), ...extra], (v) => f.tags.includes(v), toggleTag);
    const drillG = chipGroup("Drills", drills.map((d) => ({ value: d.id, text: d.title })), (v) => f.tags.includes(v), toggleTag);
    const chipG = chipGroup("Drill chip", [...CHIPS.map((c) => ({ value: c, text: CHIP_TEXT[c] })), { value: "none", text: "None" }], (v) => (f.chip ?? "none") === v, (v) => { f.chip = v === "none" ? null : v; });

    const boxes: HTMLInputElement[] = [];
    const routeList = el("ul", { class: "recent nroutepick" });
    for (const r of routeRows) {
      const cb = el("input", { type: "checkbox", "data-id": r.id }) as HTMLInputElement;
      cb.addEventListener("change", () => { const on = new Set(f.routes); if (cb.checked) on.add(r.id); else on.delete(r.id); f.routes = routeIds.filter((x) => on.has(x)); showProblems(); changed(); });
      boxes.push(cb);
      const rl = el("label", { class: "routetext rchk" }, [cb, el("span", { class: "rchk-text" }, routeSpans(r))]);
      routeList.append(el("li", { class: "routeli", "data-id": r.id }, [rl]));
    }
    if (!boxes.length) routeList.append(el("li", { class: "empty" }, ["No routes on this date."]));

    const textId = `${idp}-text`;
    const text = el("textarea", { id: textId, rows: "3", "aria-describedby": `${idp}-textmsg` }) as HTMLTextAreaElement;
    text.value = f.text;
    text.addEventListener("input", () => { f.text = text.value; showProblems(); changed(); });
    const msgs = { text: el("p", { class: "err", id: `${idp}-textmsg` }), tags: el("p", { class: "err", id: `${idp}-tagsmsg` }), routes: el("p", { class: "err", id: `${idp}-routesmsg` }) };
    function showProblems(): void { const p = noteProblems(f); for (const k of Object.keys(msgs) as (keyof typeof msgs)[]) msgs[k].textContent = p[k] ?? ""; }
    function sync(): void {
      for (const g of [skillG, drillG, chipG]) g.sync();
      for (const b of boxes) b.checked = f.routes.includes(b.dataset.id!);
      text.value = f.text;
    }
    const wide = (label: string, kids: El[]) => el("div", { class: "field wide" }, [el("span", { class: "lab" }, [label]), ...kids]);
    sync(); showProblems();
    return {
      nodes: [el("div", { class: "field wide" }, [el("label", { for: textId }, ["Text"]), text, msgs.text]),
        ...(textOnly ? [] : [wide("Routes", [routeList, msgs.routes]), wide("Drill chip", [chipG]), wide("Skills", [skillG]), wide("Drills", [drillG, msgs.tags])])],
      sync, showProblems, text, first: text,
      readInputs() { f.text = text.value; }, // a value typed directly before the press
    };
  }

  // The cards and the form of one date. `forDate` and `mine` tell which date showed when they were built.
  function buildNotes(forDate: string, mine: number): El[] {
    const exist = new Set(routeRows.map((r) => r.id));
    const routeIds = routeRows.map((r) => r.id);
    const busyNow = () => busyDates.has(forDate);
    const list = el("div", { id: "n-list" });
    const empty = el("p", { id: "n-empty", class: "empty" }, ["No training notes on this date."]);
    const syncEmpty = () => { empty.hidden = list.children.length > 0; };
    const cards = new Map<string, El>();

    const add = el("button", { type: "button", id: "n-add" }, ["Add"]);
    const syncBusy = () => {
      for (const b of [add, ...list.querySelectorAll<El>("button.nedit, button.nsave, button.ncancel, button.ndel, button.nrebuild")]) { if (busyNow()) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled"); }
    };
    const routeLines = (ids: string[], withComment = false): El | null => {
      const lines = ids.map((id) => routeRows.find((r) => r.id === id)).filter((r): r is RouteRow => !!r)
        .map((r) => el("li", { class: "routeli", "data-id": r.id }, [el("span", { class: "routetext" }, routeSpans(r, withComment && r.comment ? r.comment : undefined))]));
      return lines.length ? el("ul", { class: "recent nroutes" }, lines) : null;
    };
    const tagLine = (n: NoteRow): El => el("p", { class: "ntags" }, [
      ...n.tags.map((t) => el("span", { class: "ntag" }, [titleOf(t)])), ...n.chips.map((c) => el("span", { class: "mark nchip" }, [CHIP_TEXT[c]])),
      ...(n.origin === "auto" ? [el("span", { class: "mark nauto" }, ["Automatic"])] : []), // N21, PROVISIONAL: the mark and its place
    ]);

    // After a delete the focus goes to the Edit button of the next card, else of the previous card, else the first control of the form.
    const focusAfterDelete = (next: El | null, prev: El | null, first: El) => {
      const edit = (c: El | null) => c?.querySelector<El>("button.nedit") ?? null;
      for (let c = next; c; c = c.nextElementSibling as El | null) { const b = edit(c); if (b) { b.focus(); return; } }
      for (let c = prev; c; c = c.previousElementSibling as El | null) { const b = edit(c); if (b) { b.focus(); return; } }
      first.focus();
    };

    // A failed save or delete (N9, N13): with the cards of this date on the page the message stands at the button; a failure after the
    // climber left shows in the alert at the top, with the date and the words "training note"; with no view, the store keeps it.
    const fail = (failure: NoteFailure, inPlace: (text: string) => void): void => {
      if (!node.isConnected) { o.store.reportFailure?.(forDate, failure); return; }
      const text = describeNoteError(failure.what, failure.error);
      if (mine === shown && phase === "ready") inPlace(text);
      else setAlert(`${fullDayLabel(forDate)}, training note: ${text}`);
    };

    let firstControl: El = add;
    function makeCard(initial: NoteRow, restore?: { form: NoteForm; base: NoteRow }): El {
      let row = initial; // the note as the server holds it
      const art = el("article", { class: "tech ncard", "data-id": row.id });
      const showCollapsed = (focus: boolean) => {
        art.textContent = "";
        art.setAttribute("data-state", "collapsed");
        const edit = el("button", { type: "button", class: "ghost nedit", "aria-label": "Edit" }, ["\u270E"]);
        edit.addEventListener("click", () => { if (!busyNow()) open(); });
        const rl = routeLines(row.routes, row.origin === "auto");
        art.append(el("h3", {}, ["Training note"]), edit, tagLine(row), ...(rl ? [rl] : []), ...(row.text ? [el("p", { class: "ntext" }, [row.text])] : []));
        syncBusy();
        if (focus) edit.focus();
      };
      const closeCard = (focus: boolean) => { draftOf(forDate).cards.delete(row.id); tidy(forDate); showCollapsed(focus); };
      function open(restored?: { form: NoteForm; base: NoteRow }): void {
        let base = restored?.base ?? row;
        let start = formOf(base, exist);
        const form: NoteForm = restored ? { ...structuredClone(restored.form), routes: restored.form.routes.filter((x) => exist.has(x)) } : structuredClone(start);
        const unsaved = el("p", { class: "hint s-unsaved" });
        const status = el("p", { class: "nstatus", role: "status" });
        const say = (text: string, bad = false) => { status.textContent = text; status.className = `nstatus ${bad ? "err" : "good"}`; if (bad) status.scrollIntoView?.({ block: "nearest" }); }; // a failure message stays in sight
        const changed = () => {
          const d = draftOf(forDate), same = sameNoteForm(form, start);
          if (same) d.cards.delete(row.id); else d.cards.set(row.id, { form: structuredClone(form), base });
          tidy(forDate);
          unsaved.textContent = same ? "" : UNSAVED;
          status.textContent = "";
        };
        const fields = buildFields(form, `n-${row.id}`, changed, routeIds, row.origin === "auto");
        const save = el("button", { type: "button", class: "nsave" }, ["Save"]);
        const cancel = el("button", { type: "button", class: "ghost ncancel" }, ["Cancel"]);
        const del = el("button", { type: "button", class: "ghost ndel" }, ["Delete"]);
        art.textContent = "";
        art.setAttribute("data-state", "open");
        art.append(el("h3", {}, ["Training note"]), ...fields.nodes, unsaved, el("div", { class: "actions" }, [save, cancel, del, status]));
        unsaved.textContent = sameNoteForm(form, start) ? "" : UNSAVED;
        syncBusy();
        if (!restored) fields.text.focus(); // after Edit the focus goes to the Text box
        cancel.addEventListener("click", () => { if (!busyNow()) closeCard(true); });
        save.addEventListener("click", () => {
          if (busyNow()) return;
          fields.readInputs(); fields.showProblems();
          const problem = emptyProblem(form) ?? firstProblem(noteProblems(form));
          if (problem) { say(problem, true); return; }
          busyDates.add(forDate); syncBusy(); say("");
          const snapshot = structuredClone(form);
          const id = row.id;
          const ch = changesOf(snapshot, base, order, routeIds);
          o.store.change(forDate, id, (old) => applyChanges(old, ch, id, forDate)).then((rec) => {
            busyDates.delete(forDate);
            const d = o.drafts.get(forDate)?.cards.get(id);
            if (d && sameNoteForm(d.form, snapshot)) { o.drafts.get(forDate)?.cards.delete(id); tidy(forDate); } // input that the climber changed during the save stays
            const nr = readNote(rec.id, rec);
            if (mine !== shown) return;
            if (nr) { row = nr; rows = rows.map((r) => (r.id === nr.id ? nr : r)); }
            syncBusy();
            if (sameNoteForm(form, snapshot)) closeCard(true);
            else if (nr) { base = nr; start = formOf(nr, exist); changed(); say("Saved."); }
          }, (e) => {
            busyDates.delete(forDate);
            console.error("Saving the note failed:", e);
            if (mine === shown) syncBusy();
            fail({ what: "save", error: e }, (text) => say(text, true));
          });
        });
        del.addEventListener("click", () => {
          if (busyNow()) return;
          busyDates.add(forDate); syncBusy(); say("");
          const id = row.id;
          o.store.remove(forDate, id).then(() => {
            busyDates.delete(forDate);
            const d = o.drafts.get(forDate); d?.cards.delete(id); tidy(forDate);
            if (mine !== shown) return;
            rows = rows.filter((r) => r.id !== id);
            const next = art.nextElementSibling as El | null, prev = art.previousElementSibling as El | null;
            cards.delete(id); art.remove(); syncEmpty(); syncBusy();
            focusAfterDelete(next, prev, firstControl);
          }, (e) => {
            busyDates.delete(forDate);
            console.error("Deleting the note failed:", e);
            if (mine === shown) syncBusy();
            fail({ what: "delete", error: e }, (text) => say(text, true));
          });
        });
      }
      if (restore) open(restore); else showCollapsed(false);
      return art;
    }

    // The add form: its input lives in memory by date.
    const addF: NoteForm = { ...emptyNoteForm(), ...structuredClone(o.drafts.get(forDate)?.add ?? emptyNoteForm()) };
    addF.routes = addF.routes.filter((x) => exist.has(x));
    const addUnsaved = el("p", { class: "hint s-unsaved", id: "n-unsaved" });
    const status = el("p", { id: "n-status", role: "status" });
    const say = (text: string, bad = false) => { status.textContent = text; status.className = bad ? "err" : "good"; if (bad) status.scrollIntoView?.({ block: "nearest" }); }; // a failure message stays in sight
    const changedAdd = () => {
      const d = draftOf(forDate), start = isStartForm(addF);
      d.add = start ? null : structuredClone(addF);
      tidy(forDate);
      addUnsaved.textContent = start ? "" : UNSAVED;
      status.textContent = "";
    };
    const fields = buildFields(addF, "n", changedAdd, routeIds);
    firstControl = fields.first;
    addUnsaved.textContent = isStartForm(addF) ? "" : UNSAVED;

    add.addEventListener("click", () => {
      if (busyNow()) return;
      fields.readInputs(); fields.showProblems();
      const problem = emptyProblem(addF) ?? firstProblem(noteProblems(addF));
      if (problem) { say(problem, true); return; }
      busyDates.add(forDate); syncBusy(); say("");
      const snapshot = structuredClone(addF);
      o.store.add(forDate, nextNumber(rows.map((r) => r.id)), (id) => newNote(snapshot, forDate, id, new Date().toISOString(), routeIds, order)).then((rec) => {
        busyDates.delete(forDate);
        const d = o.drafts.get(forDate);
        if (d?.add && sameNoteForm(d.add, snapshot)) { d.add = null; tidy(forDate); } // input that the climber changed during the save stays
        const nr = readNote(rec.id, rec);
        if (mine !== shown) return;
        syncBusy();
        if (nr) {
          rows = withNote(rows, nr);
          const after = rows[rows.findIndex((r) => r.id === nr.id) + 1];
          const card = makeCard(nr);
          cards.set(nr.id, card);
          list.insertBefore(card, (after && cards.get(after.id)) || null);
          syncEmpty();
        }
        say("Added.");
        if (sameNoteForm(addF, snapshot)) { Object.assign(addF, emptyNoteForm()); fields.sync(); fields.showProblems(); addUnsaved.textContent = ""; } // the form returns to its start; the focus stays
      }, (e) => {
        busyDates.delete(forDate);
        console.error("Saving the note failed:", e);
        if (mine === shown) syncBusy();
        fail({ what: "save", error: e }, (text) => say(text, true));
      });
    });

    const dd = o.drafts.get(forDate);
    for (const r of rows) {
      const draft = dd?.cards.get(r.id);
      const c = makeCard(r, draft);
      cards.set(r.id, c);
      list.append(c);
    }
    if (dd) { for (const id of [...dd.cards.keys()]) if (!cards.has(id)) dd.cards.delete(id); tidy(forDate); } // a note that is gone drops its input
    syncEmpty();
    const form = el("fieldset", { id: "n-form", class: "r-form n-form" }, [
      el("legend", {}, ["Add training note"]),
      el("div", { class: "fields session" }, fields.nodes),
      el("div", { class: "actions" }, [add, status]),
      addUnsaved,
    ]);
    syncBusy();
    return [list, empty, ...rebuildPart(forDate, mine, busyNow, syncBusy), form];
  }

  // N24: the button "Rebuild notes" and its status line. PROVISIONAL: the place, the look and the wording.
  let rebuilt = ""; // the status line that the next paint of the date shows
  function rebuildPart(forDate: string, mine: number, busyNow: () => boolean, syncBusy: () => void): El[] {
    const maps = o.maps;
    if (!maps) return [];
    const btn = el("button", { type: "button", id: "n-rebuild", class: "ghost nrebuild" }, ["Rebuild notes"]);
    const status = el("p", { id: "n-rebuild-status", role: "status" }, [rebuilt]);
    rebuilt = "";
    const say = (text: string, bad = false) => { status.textContent = text; status.className = bad ? "err" : "good"; if (bad) status.scrollIntoView?.({ block: "nearest" }); };
    if (status.textContent) status.className = "good";
    btn.addEventListener("click", () => {
      if (busyNow()) return;
      busyDates.add(forDate); syncBusy(); say("");
      void (async () => {
        try {
          const rr = await o.routes.read(forDate), nr = await o.store.read(forDate);
          const raw = new Map(rr.map((x) => [x.id, x.data as Record<string, unknown> | null]));
          const routesIn = readRoutes(rr).map((r) => { const d = raw.get(r.id); return { id: r.id, comment: typeof d?.comment === "string" ? d.comment : null, drills: d?.drills, tags: d?.tags }; });
          const noteRows = readNotes(nr);
          const plan = rebuildPlan(forDate, routesIn, noteRows.map((n) => ({ id: n.id, origin: n.origin, skill: n.skill, text: n.text })),
            maps, skills.map((s) => ({ id: s.id, drills: s.drills ?? [] })), order);
          const created = new Date().toISOString();
          for (const p of plan.routes) await o.routes.change(forDate, p.id, (old) => ({ ...(old as StoredRoute), drills: p.drills, tags: p.tags }));
          for (const st of plan.notes) {
            if (st.kind === "delete") await o.store.remove(forDate, st.id);
            else await o.store.merge(forDate, st.id, (old) => rebuildAuto(old, st, forDate, created, order));
          }
          busyDates.delete(forDate);
          if (mine === shown) { rebuilt = "Rebuilt."; show(forDate); }
        } catch (e) {
          busyDates.delete(forDate);
          console.error("Rebuilding the notes failed:", e);
          if (mine === shown) { syncBusy(); say(describeRebuildError(e), true); }
        }
      })();
    });
    return [el("div", { class: "actions nrebuildrow" }, [btn, status])];
  }

  function show(d: string): void {
    date = d;
    const mine = ++shown;
    showDate(d);
    readFailed = false; setAlert("");
    rows = []; routeRows = [];
    const heading = el("h2", {}, ["Training notes"]);
    if (isLaterDate(d, o.now)) { paint("none", [el("p", { class: "empty n-later" }, [LATER])]); return; } // a later date has no cards, no form, no read and no save
    paint("loading", [heading]);
    // The routes come first: a read of a date waits for the saves of that date, and a delete of a route also changes the notes.
    o.routes.read(d).then(async (rr) => {
      const nr = await o.store.read(d);
      return [rr, nr] as const;
    }).then(([rr, nr]) => {
      if (mine !== shown) return;
      routeRows = readRoutes(rr);
      rows = readNotes(nr);
      paint("ready", [heading, ...buildNotes(d, mine)]);
    }, (e) => {
      if (mine !== shown) return;
      console.error("Reading the training notes failed:", e);
      readFailed = true; setAlert("");
      paint("failed", [heading, el("p", { class: "err", id: "n-readfail" }, [READ_FAILED])]);
    });
  }
  show(date);
  // A save that failed after its view left shows its alert in this view. The subscription waits one turn, until the caller has put the
  // nodes in the page: a view that is not in the page cannot show an alert.
  Promise.resolve().then(() => {
    let off: (() => void) | undefined;
    off = o.store.onFailure?.((d, f) => {
      if (!alertBox.isConnected) { off?.(); return false; }
      setAlert(`${fullDayLabel(d)}, training note: ${describeNoteError(f.what, f.error)}`);
      return true;
    });
  });
  return [bar, alertBox, live, node];
}
