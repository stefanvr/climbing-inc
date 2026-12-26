// The helper Available routes (scenarios/track/helpers.md, G2 to G15, G28 to G30, H6, H7). Pure DOM functions: the lists and the Catalog gyms come in as
// arguments, and the write goes out through `save`. The heading belongs to the dialog of the dock (helpers-view.ts).
import { MAX_GYM_ROUTES, colourName, defaultKind, describeSaveError, importCounts, parseImport, routeListView, routeResult, startWall, type GymLog, type GymRoute, type GymRouteList, type Kind } from "./gym-routes";
import type { Gym } from "./gym";
import { toggleChip } from "./toggle-chip";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// "2026-12-19T17:50:11Z" becomes "19 Dec 2026".
const day = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const KIND_LABEL: Record<Kind, string> = { rope: "Ropes", boulder: "Boulders" };

// A swatch has a text alternative: the colour name, so colour never carries information alone. The colour is
// set as a style value only after the parser accepted it as #RRGGBB.
function swatch(colour: string | null, label: string): El {
  const s = el("span", { class: "swatch", role: "img", "aria-label": colour ? `${label}: ${colourName(colour)}` : `${label}: none` });
  if (colour && /^#[0-9A-F]{6}$/.test(colour)) s.style.setProperty("--sw", colour);
  else s.classList.add("none");
  return s;
}

function fact(label: string, value: (El | string)[]): El[] {
  return [el("dt", {}, [label]), el("dd", {}, value)];
}

// G12, G13, G28: a closed row for a quick scan, an open row with the details. Every text goes in as text. `logs` is null when the
// logs did not load: the row then has the column Grade only.
function row(g: GymRoute, logs: GymLog[] | null): El {
  const facts: El[] = [];
  if (g.set_at) facts.push(...fact("Set", [day(g.set_at)]));
  if (g.expires_at) facts.push(...fact("Ends", [day(g.expires_at)]));
  if (g.height !== null) facts.push(...fact("Height", [`${g.height} m`]));
  if (g.sector) facts.push(...fact("Sector", [g.sector]));
  if (g.colour2) facts.push(...fact("Second colour", [swatch(g.colour2, "Second colour"), " " + colourName(g.colour2)]));
  const columns: El[] = [el("span", { class: "gr-grade num" }, [g.grade])];
  if (logs) {
    const r = routeResult(g, logs);
    const pills = r.pills.map((p) => el("span", { class: `res ${p.result} ${p.rope === "lead" ? "full" : "open"}`, "aria-label": `Best result ${p.words}` }, [p.text]));
    columns.push(
      el("span", { class: r.logs ? "gr-logs num" : "gr-logs num zero", "aria-label": plural(r.logs, "log", "logs") }, [String(r.logs)]),
      el("span", { class: "gr-best" }, pills.length ? pills : [el("span", { class: "res none", "aria-label": "No result" }, ["–"])]),
    );
  }
  return el("details", { class: "dr" }, [
    el("summary", { class: logs ? "gr-cols" : "gr-cols gr-cols-grade" }, [
      el("span", { class: "gr-main" }, [
        el("span", { class: "gr-l1" }, [
          swatch(g.colour, "Colour"),
          el("span", { class: "gr-card num" }, [g.card_label ?? ""]),
          el("b", { class: "gr-name" }, [g.name]),
        ]),
        el("span", { class: "dr-short" }, [g.wall ?? ""]),
      ]),
      ...columns,
    ]),
    el("div", { class: "dr-desc" }, facts.length ? [el("dl", { class: "facts" }, facts)] : ["No more details."]),
  ]);
}

// The gym name of a list: the Catalog name, or the slug when the Catalog no longer has the gym.
const gymName = (gyms: Gym[], slug: string): string => gyms.find((g) => g.slug === slug)?.name ?? slug;

export interface AvailableRoutesOptions {
  lists: GymRouteList[]; // the stored lists, one per gym
  gyms: Gym[]; // the Catalog gym list
  now: string; // today, YYYY-MM-DD
  save: (list: GymRouteList) => Promise<void>; // writes one list (the first client write of the app)
  logs: GymLog[] | null; // the logs of the climber (G31); null when they did not load (G30)
  lastWall?: string | null; // the wall that the climber chose last, from the device (H7); null with no choice yet
  onWall?: (wall: string | null) => void; // a tap on a wall chip: the wall now pressed, or null after a release
  clock?: () => Date; // the time of now, for the check of the import date; the real time when absent
}

// The section Gym routes: the choice of gym, the filters, the rows and the import control. Without a list the import
// control stands on top and open; with a list it stands below the list, so that the filters and the first rows
// come first on a phone.
function gymRoutesBody(o: AvailableRoutesOptions): El[] {
  let lists = [...o.lists];
  let gym: string | null = lists[0]?.gym ?? null;
  let kind: Kind = "rope";
  let wall: string | null = null;
  let maxGrade: string | null = null;
  let infoOpen = false; // the summary line is behind the (i) button and hidden at the start
  let notSent = true; // H6: the dialog starts with "Not sent only" pressed

  const current = (): GymRouteList | undefined => lists.find((l) => l.gym === gym);

  const empty = el("p", { class: "empty gr-empty" }, ["No gym route list yet."]);
  const pick = el("div", { class: "field gr-pick" });
  const body = el("div", { class: "gr-body" });
  const slotTop = el("div", {}), slotBottom = el("div", {}); // the import control moves between them

  // The import control. The alert and the status lines stay in the page, so a screen reader announces their text.
  // The alert and the line "Saving the list…" are in the control, where the climber pressed. The result of a good
  // import is the status line above the list, where the list shows.
  const alertEl = el("div", { class: "alert gr-alert", role: "alert" });
  const statusEl = el("p", { class: "status-line gr-status", role: "status" });
  const savingEl = el("p", { class: "status-line gr-saving", role: "status" });
  const text = el("textarea", { id: "gr-text", rows: "4", spellcheck: "false", autocomplete: "off" }) as HTMLTextAreaElement;
  const button = el("button", { type: "button" }, ["Import"]) as HTMLButtonElement;
  const panel = el("details", { class: "dr gr-import" }, [
    el("summary", {}, [el("b", { class: "dr-title" }, ["Import a gym route list"]), el("span", { class: "dr-short" }, ["Paste the text of the bookmarklet. It replaces the list of that gym."])]),
    el("div", { class: "dr-desc" }, [
      el("p", { class: "hint" }, [`Run the bookmarklet on 8a.nu, then paste its text here. An import replaces the whole list of that gym. A list holds up to ${MAX_GYM_ROUTES} gym routes.`]),
      el("div", { class: "field" }, [el("label", { for: "gr-text" }, ["Pasted gym route list"]), text]),
      el("div", { class: "actions" }, [button]),
      savingEl,
      alertEl,
    ]),
  ]) as HTMLDetailsElement;
  const placePanel = (): void => { (lists.length ? slotBottom : slotTop).append(panel); };

  // `focus` names the control that the climber used; its new copy takes the focus, so the focus never falls back to the page.
  function renderBody(focus?: () => HTMLElement | null): void {
    const l = current();
    empty.hidden = !!l;
    pick.hidden = lists.length < 2;
    if (!l) { body.replaceChildren(); return; }
    const { ropes, boulders, walls, grades, visible } = routeListView(l.gym_routes, o.now, kind, wall, maxGrade, o.logs, notSent);

    // G33: a single-choice chip (the kind, a wall) has the look of L5; only "Not sent only" is a toggle chip (L21).
    const chip = (label: string, on: boolean, click: () => void): El => {
      const b = el("button", { type: "button", class: "chip", "aria-pressed": String(on) }, [label]);
      b.onclick = click;
      return b;
    };
    // The kind is one choice: a tap on the pressed kind keeps it.
    const kindRow = el("div", { class: "chips gr-kind", role: "group", "aria-label": "Kind" }, (["rope", "boulder"] as Kind[]).map((k) => chip(KIND_LABEL[k], k === kind, () => { if (k !== kind) { kind = k; wall = null; maxGrade = null; } renderBody(() => body.querySelector('.gr-kind [aria-pressed="true"]')); })));
    // The walls are chips like the Wall chips of the route log: no chip pressed means all walls; a tap on the pressed chip releases it.
    const wallRow = el("div", { class: "chips gr-wall", role: "group", "aria-label": "Wall" }, walls.map((w) => {
      const b = chip(w, w === wall, () => { wall = wall === w ? null : w; o.onWall?.(wall); renderBody(() => [...body.querySelectorAll<HTMLElement>(".gr-wall .chip")].find((c) => c.textContent === w) ?? null); });
      return b;
    }));
    const select = el("select", { id: "gr-grade" }, [el("option", { value: "" }, ["Any"]), ...grades.map((g) => el("option", { value: g }, [g]))]) as HTMLSelectElement;
    select.value = maxGrade ?? "";
    select.onchange = () => { maxGrade = select.value || null; renderBody(() => body.querySelector('#gr-grade')); };
    // G29, G33: the chip stands in the row of the kind chips, right of them.
    const sentChip = toggleChip("Not sent only", {}, (on) => { notSent = on; renderBody(() => [...body.querySelectorAll<HTMLElement>(".gr-sent .chip")][0] ?? null); });
    sentChip.setAttribute("aria-pressed", String(notSent));
    const head = el("div", { class: "gr-cols gr-head", "aria-hidden": "true" }, [el("span", { class: "gr-main" }), el("span", { class: "gr-grade" }, ["Grade"]), el("span", { class: "gr-logs" }, ["Logs"]), el("span", { class: "gr-best" }, ["Best"])]);
    // The summary line is behind the (i) button; a press shows it in place, below the first row of the filters.
    const sum = el("p", { class: "meta gr-sum", id: "gr-sum" }, [`${gymName(o.gyms, l.gym)} · list of ${day(l.extracted_at)} · ${plural(ropes, "rope", "ropes")} · ${plural(boulders, "boulder", "boulders")}`]);
    sum.hidden = !infoOpen;
    const infoBtn = el("button", { type: "button", class: "gr-info", "aria-label": "List details", "aria-expanded": String(infoOpen), "aria-controls": "gr-sum" }, ["i"]);
    infoBtn.onclick = () => { infoOpen = !infoOpen; sum.hidden = !infoOpen; infoBtn.setAttribute("aria-expanded", String(infoOpen)); };
    body.replaceChildren(
      el("div", { class: "gr-filters" }, [
        el("div", { class: "gr-kind-row" }, [kindRow, ...(o.logs ? [el("div", { class: "chips gr-sent", role: "group", "aria-label": "Sent" }, [sentChip])] : []), infoBtn]),
        sum,
        ...(walls.length ? [el("div", { class: "gr-wall-row" }, [el("span", { class: "lab gr-wall-label" }, ["Wall"]), wallRow])] : []),
        el("div", { class: "gr-grade-row field" }, [el("label", { for: "gr-grade" }, ["Max grade"]), select]),
      ]),
      ...(o.logs ? [] : [el("p", { class: "empty gr-logs-failed", role: "status" }, ["The logs did not load. Try again later."])]),
      visible.length ? el("div", { class: "gr-rows" }, [...(o.logs ? [head] : []), ...visible.map((g) => row(g, o.logs))]) : el("p", { class: "empty gr-none" }, ["No gym routes match the filters."]),
    );
    focus?.()?.focus();
  }

  function renderPick(): void {
    if (lists.length < 2) { pick.replaceChildren(); return; }
    const select = el("select", { id: "gr-gym" }, lists.map((l) => el("option", { value: l.gym }, [gymName(o.gyms, l.gym)]))) as HTMLSelectElement;
    select.value = gym ?? "";
    select.onchange = () => { gym = select.value; const l = current(); kind = l ? defaultKind(l.gym_routes, o.now) : "rope"; wall = null; maxGrade = null; renderBody(); };
    pick.replaceChildren(el("label", { for: "gr-gym" }, ["Gym"]), select);
  }

  button.onclick = async () => {
    alertEl.replaceChildren();
    statusEl.textContent = "";
    const r = parseImport(text.value, o.gyms, lists, (o.clock ?? (() => new Date()))());
    if (!r.ok) { alertEl.append(el("p", {}, [r.reason])); alertEl.scrollIntoView?.({ block: "nearest" }); return; }
    button.disabled = true;
    savingEl.textContent = "Saving the list…";
    try {
      await o.save(r.list);
    } catch (e) {
      console.error("Saving the gym route list failed:", e);
      alertEl.append(el("p", {}, [describeSaveError(e)]));
      alertEl.scrollIntoView?.({ block: "nearest" });
      return;
    } finally {
      savingEl.textContent = "";
      button.disabled = false;
    }
    lists = lists.some((l) => l.gym === r.list.gym) ? lists.map((l) => (l.gym === r.list.gym ? r.list : l)) : [...lists, r.list];
    if (gym !== r.list.gym) { gym = r.list.gym; wall = null; maxGrade = null; }
    kind = defaultKind(r.list.gym_routes, o.now);
    text.value = "";
    const { ropes, boulders, hidden } = importCounts(r.list.gym_routes, o.now);
    statusEl.textContent = `Imported ${gymName(o.gyms, r.list.gym)}: ${plural(ropes, "rope", "ropes")} and ${plural(boulders, "boulder", "boulders")}${hidden ? ` (${hidden} hidden after their end date)` : ""}.`;
    renderPick();
    placePanel(); // a list exists now: the control stands below it
    renderBody();
    panel.open = false;
    // The button is hidden now. The climber may have pressed it far down the page: the status line and the list come
    // into view, and the focus goes to the (i) button of the list (not to the control below it).
    body.querySelector<HTMLElement>(".gr-info")?.focus({ preventScroll: true });
    statusEl.scrollIntoView?.({ block: "start" });
  };

  if (lists.length) {
    kind = defaultKind(lists[0].gym_routes, o.now);
    wall = startWall(routeListView(lists[0].gym_routes, o.now, kind, null, null).walls, o.lastWall ?? null); // H7
  }
  panel.open = lists.length === 0;
  placePanel();
  renderPick();
  renderBody();
  return [empty, slotTop, statusEl, pick, body, slotBottom];
}

// G2: one section with no heading of its own (the heading is the title of the dialog) and no fold.
function section(body: El[]): El[] {
  return [el("div", { class: "gr" }, body)];
}

// F3: main.ts renders the page again when another read ends. The nodes of the dialog hold the pasted text, the filters, the
// state of the import card and the result of an import, so a render with the same `lists` array gets the same nodes. A new
// read gives a new array and so a new view. The nodes stay with the array until the array goes (a WeakMap).
const built = new WeakMap<GymRouteList[], { logs: GymLog[] | null; nodes: El[] }>();

// G2: the view title (h1) is the caller's. One section, no fold; no placeholder for other sections. A new read of the logs (each
// time the dialog opens, G31) gives a new `logs` value and so a new view.
export function renderAvailableRoutes(o: AvailableRoutesOptions): El[] {
  let b = built.get(o.lists);
  if (!b || b.logs !== o.logs) { b = { logs: o.logs, nodes: section(gymRoutesBody(o)) }; built.set(o.lists, b); }
  return b.nodes;
}

// G8: the read of the lists failed. The section shows the message and no import control.
export function renderAvailableRoutesFailed(): El[] {
  return section([el("div", { class: "alert", role: "alert" }, [el("p", {}, ["The gym route lists did not load. Try again later."])])]);
}
