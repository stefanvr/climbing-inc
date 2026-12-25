// The chips and the picker of the period, for Stats and Progress (concept/06-analyse.md, Periods; scenarios/analyse.md, AN21, AN28, AN31,
// AN32, AN43, AN47). One implementation: the four chips of the group "Period", the row of the arrows with the label, and the line that
// announces the label. The view that uses it puts `chips` in its dock and `slot` and `live` above its content, and draws its numbers in
// `onShow`. The choice (PeriodChoice) is the object that the app shares between the views of Analyse; a press writes to it.
import { PERIODS, clampBack, period, type Period, type PeriodChoice, type PeriodContext, type PeriodKind } from "./period";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (Node | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

export interface PeriodBar {
  chips: El; // the group "Period": for the dock
  slot: El; // the picker, or nothing on All time
  live: El; // the announcement of the label
  current(): Period;
  refresh(): void; // show the period of the choice again, without an announcement
}

// `ctx` is the context of the view: today, the test dates and the first day of its data. `onShow` runs for each change of the period, after the
// picker is up to date.
export function periodBar(o: { choice: PeriodChoice; ctx: PeriodContext; onShow: (p: Period) => void }): PeriodBar {
  const { choice, ctx } = o;
  const chips = el("div", { class: "chips period", role: "group", "aria-label": "Period" });
  const slot = el("div", { class: "period-slot" });
  const live = el("p", { class: "sr-only", role: "status" });
  const chipOf = new Map<PeriodKind, El>();
  const current = () => period(choice.kind, choice.back, ctx);
  // The row of the arrows: ‹ label ›. It stays while the chip steps, so that the pressed arrow keeps the focus.
  const prev = el("button", { type: "button", class: "arrow ghost", "aria-label": "Previous period" }, ["‹"]) as HTMLButtonElement;
  const next = el("button", { type: "button", class: "arrow ghost", "aria-label": "Next period" }, ["›"]) as HTMLButtonElement;
  const text = el("span", { class: "datetext" });
  const nav = el("div", { class: "daynav period-nav" }, [prev, el("div", { class: "datepick" }, [text]), next]);

  function show(announce: boolean, focus?: El) {
    choice.back = clampBack(choice.kind, choice.back, ctx); // a choice of the other view may pass the first period of this one
    const p = current(), steps = PERIODS.find((x) => x.kind === choice.kind)?.steps ?? false;
    for (const [k, c] of chipOf) c.setAttribute("aria-pressed", String(k === choice.kind));
    if (steps) { if (slot.firstChild !== nav) slot.replaceChildren(nav); text.textContent = p.label; } else slot.replaceChildren();
    prev.disabled = !p.hasPrev; next.disabled = !p.hasNext;
    if (announce && steps) live.textContent = p.label;
    o.onShow(p);
    // A pressed arrow that is now disabled gives the focus to the other one.
    if (focus === prev && prev.disabled && !next.disabled) next.focus();
    else if (focus === next && next.disabled && !prev.disabled) prev.focus();
  }
  for (const x of PERIODS) {
    // Both names are in the chip; the stylesheet shows one (up to 599 px the short one). `aria-label` keeps the full name.
    const named = x.short !== x.label;
    const c = el("button", { type: "button", class: "chip", "aria-pressed": "false", ...(named ? { "aria-label": x.label } : {}) },
      named ? [el("span", { class: "long" }, [x.label]), el("span", { class: "short", "aria-hidden": "true" }, [x.short])] : [x.label]);
    c.addEventListener("click", () => { choice.kind = x.kind; choice.back = 0; show(false); });
    chipOf.set(x.kind, c);
    chips.append(c);
  }
  prev.addEventListener("click", () => { choice.back++; show(true, prev); });
  next.addEventListener("click", () => { choice.back--; show(true, next); });
  return { chips, slot, live, current, refresh: () => show(false) };
}
