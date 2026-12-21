// The Menu view (scenarios/track/, G2 to G15). Pure DOM functions: the lists and the Catalog gyms come in as
// arguments, and the write goes out through `save`. Menu holds one fold so far: Gym routes.
import { MAX_GYM_ROUTES, colourName, describeSaveError, gradeKey, isShown, parseImport, type GymRoute, type GymRouteList, type Kind } from "./gym-routes";
import type { Gym } from "./gym-view";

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

// G12 and G13: a closed row for a quick scan, an open row with the details. Every text goes in as text.
function row(g: GymRoute): El {
  const facts: El[] = [];
  if (g.set_at) facts.push(...fact("Set", [day(g.set_at)]));
  if (g.expires_at) facts.push(...fact("Ends", [day(g.expires_at)]));
  if (g.height !== null) facts.push(...fact("Height", [`${g.height} m`]));
  if (g.sector) facts.push(...fact("Sector", [g.sector]));
  if (g.colour2) facts.push(...fact("Second colour", [swatch(g.colour2, "Second colour"), " " + colourName(g.colour2)]));
  return el("details", { class: "dr" }, [
    el("summary", {}, [
      el("span", { class: "gr-l1" }, [
        swatch(g.colour, "Colour"),
        el("span", { class: "gr-card num" }, [g.card_label ?? ""]),
        el("b", { class: "gr-name" }, [g.name]),
        el("span", { class: "gr-grade num" }, [g.grade]),
      ]),
      el("span", { class: "dr-short" }, [g.wall ?? ""]),
    ]),
    el("div", { class: "dr-desc" }, facts.length ? [el("dl", { class: "facts" }, facts)] : ["No more details."]),
  ]);
}

// The gym name of a list: the Catalog name, or the slug when the Catalog no longer has the gym.
const gymName = (gyms: Gym[], slug: string): string => gyms.find((g) => g.slug === slug)?.name ?? slug;

export interface MenuOptions {
  lists: GymRouteList[]; // the stored lists, one per gym
  gyms: Gym[]; // the Catalog gym list
  now: string; // today, YYYY-MM-DD
  save: (list: GymRouteList) => Promise<void>; // writes one list (the first client write of the app)
  clock?: () => Date; // the time of now, for the check of the import date; the real time when absent
}

// The fold Gym routes: the choice of gym, the filters, the rows and the import control. Without a list the import
// control stands on top and open; with a list it stands below the list, so that the filters and the first rows
// come first on a phone.
function gymRoutesBody(o: MenuOptions): El[] {
  let lists = [...o.lists];
  let gym: string | null = lists[0]?.gym ?? null;
  let kind: Kind = "rope";
  let wall: string | null = null;
  let maxGrade: string | null = null;

  const shownOf = (l: GymRouteList): GymRoute[] => l.gym_routes.filter((g) => isShown(g, o.now));
  const current = (): GymRouteList | undefined => lists.find((l) => l.gym === gym);
  const defaultKind = (l: GymRouteList): Kind => (shownOf(l).some((g) => g.kind === "rope") ? "rope" : "boulder");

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
    const shown = shownOf(l);
    const ofKind = shown.filter((g) => g.kind === kind);
    const ropes = shown.filter((g) => g.kind === "rope").length, boulders = shown.length - ropes;
    const walls: string[] = [];
    for (const g of ofKind) if (g.wall && !walls.includes(g.wall)) walls.push(g.wall);
    const grades = [...new Set(ofKind.map((g) => g.grade))].filter((g) => gradeKey(g) !== null).sort((a, b) => gradeKey(a)! - gradeKey(b)!);
    const limit = maxGrade !== null ? gradeKey(maxGrade) : null;
    const visible = ofKind.filter((g) => (wall === null || g.wall === wall) && (limit === null || (gradeKey(g.grade) !== null && gradeKey(g.grade)! <= limit)));

    const chip = (label: string, on: boolean, click: () => void): El => {
      const b = el("button", { type: "button", class: "chip", "aria-pressed": String(on) }, [label]);
      b.onclick = click;
      return b;
    };
    const kindRow = el("div", { class: "chips gr-kind", role: "group", "aria-label": "Kind" }, (["rope", "boulder"] as Kind[]).map((k) => chip(KIND_LABEL[k], k === kind, () => { kind = k; wall = null; maxGrade = null; renderBody(() => body.querySelector('.gr-kind [aria-pressed="true"]')); })));
    // The walls are chips like the Wall chips of the route log: no chip pressed means all walls; a tap on the pressed chip releases it.
    const wallRow = el("div", { class: "chips gr-wall", role: "group", "aria-label": "Wall" }, walls.map((w) => {
      const b = chip(w, w === wall, () => { wall = wall === w ? null : w; renderBody(() => [...body.querySelectorAll<HTMLElement>(".gr-wall .chip")].find((c) => c.textContent === w) ?? null); });
      return b;
    }));
    const select = el("select", { id: "gr-grade" }, [el("option", { value: "" }, ["Any"]), ...grades.map((g) => el("option", { value: g }, [g]))]) as HTMLSelectElement;
    select.value = maxGrade ?? "";
    select.onchange = () => { maxGrade = select.value || null; renderBody(() => body.querySelector('#gr-grade')); };
    body.replaceChildren(
      el("p", { class: "meta gr-sum", tabindex: "-1" }, [`${gymName(o.gyms, l.gym)} · list of ${day(l.extracted_at)} · ${plural(ropes, "rope", "ropes")} · ${plural(boulders, "boulder", "boulders")}`]),
      kindRow,
      el("div", { class: "gr-filters" }, [
        ...(walls.length ? [el("div", { class: "field" }, [el("span", { class: "lab gr-wall-label" }, ["Wall"]), wallRow])] : []),
        el("div", { class: "field" }, [el("label", { for: "gr-grade" }, ["Max grade"]), select]),
      ]),
      visible.length ? el("div", { class: "gr-rows" }, visible.map(row)) : el("p", { class: "empty gr-none" }, ["No gym routes match the filters."]),
    );
    focus?.()?.focus();
  }

  function renderPick(): void {
    if (lists.length < 2) { pick.replaceChildren(); return; }
    const select = el("select", { id: "gr-gym" }, lists.map((l) => el("option", { value: l.gym }, [gymName(o.gyms, l.gym)]))) as HTMLSelectElement;
    select.value = gym ?? "";
    select.onchange = () => { gym = select.value; const l = current(); kind = l ? defaultKind(l) : "rope"; wall = null; maxGrade = null; renderBody(); };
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
    kind = defaultKind(r.list);
    text.value = "";
    const shown = shownOf(r.list);
    const ropes = shown.filter((g) => g.kind === "rope").length;
    const hidden = r.list.gym_routes.length - shown.length;
    statusEl.textContent = `Imported ${gymName(o.gyms, r.list.gym)}: ${plural(ropes, "rope", "ropes")} and ${plural(shown.length - ropes, "boulder", "boulders")}${hidden ? ` (${hidden} hidden after their end date)` : ""}.`;
    renderPick();
    placePanel(); // a list exists now: the control stands below it
    renderBody();
    panel.open = false;
    // The button is hidden now. The climber may have pressed it far down the page: the status line and the list come
    // into view, and the focus goes to the summary line of the list (not to the control below it).
    body.querySelector<HTMLElement>(".gr-sum")?.focus({ preventScroll: true });
    statusEl.scrollIntoView?.({ block: "start" });
  };

  if (lists.length) { kind = defaultKind(lists[0]); }
  panel.open = lists.length === 0;
  placePanel();
  renderPick();
  renderBody();
  return [empty, slotTop, statusEl, pick, body, slotBottom];
}

function fold(title: string, body: El[]): El {
  return el("details", { class: "fold gr", open: "" }, [el("summary", {}, [el("h2", {}, [title])]), ...body]);
}

// F3: main.ts renders the page again when another read ends. The nodes of Menu hold the pasted text, the filters, the
// state of the import card and the result of an import, so a render with the same `lists` array gets the same nodes. A new
// read gives a new array and so a new view. The nodes stay with the array until the array goes (a WeakMap).
const built = new WeakMap<GymRouteList[], El[]>();

// G2: the view title (h1) is the caller's. One fold; no placeholder for the folds that come later.
export function renderMenu(o: MenuOptions): El[] {
  let nodes = built.get(o.lists);
  if (!nodes) { nodes = [fold("Gym routes", gymRoutesBody(o))]; built.set(o.lists, nodes); }
  return nodes;
}

// G8: the read of the lists failed. The fold shows the message and no import control.
export function renderMenuFailed(): El[] {
  return [fold("Gym routes", [el("div", { class: "alert", role: "alert" }, [el("p", {}, ["The gym route lists did not load. Try again later."])])])];
}
