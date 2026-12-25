// Analyse › Progress (scenarios/analyse.md, AN33 to AN38): the heading "Side quest steps" and one card for each side quest of Program.
// It reads the plan record and the day records of the window once through the store; a render that comes from another read gives the same
// nodes back (showProgress). The look is the style guide: health cards (`.hgrid`, `.hcard`, `.hmeter`).
import type { FitnessCatalog } from "./catalog";
import type { Plan } from "./plan";
import { HEADING, NO_PLAN, READ_FAILED, STATUS_CLASS, progressCards, windowDates, type Card, type ProgressStore } from "./progress";
import { hasTodayData } from "./today";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (Node | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

// `now` is today (YYYY-MM-DD); the app gives its clock, a check gives a fixed date.
export interface ProgressOptions { store: ProgressStore; cat: FitnessCatalog; now: string }
export interface ProgressInstance { store: ProgressStore; now: string; kids: El[] }
export function showProgress(prev: ProgressInstance | null, o: ProgressOptions): ProgressInstance {
  if (prev && prev.store === o.store && prev.now === o.now) return prev;
  return { store: o.store, now: o.now, kids: renderProgress(o) };
}

function card(c: Card): El {
  const label = c.filled ? `Step ${c.filled} of ${c.steps}` : `No step started, ${c.steps} ${c.steps === 1 ? "step" : "steps"}`;
  return el("div", { class: `hcard ${STATUS_CLASS[c.status]}`, "data-status": c.status }, [
    el("div", { class: "hhead" }, [el("span", { class: "hname" }, [
      el("b", {}, [c.quest]), el("span", { class: "hsep" }, [" — "]), el("span", { class: "hstep" }, [c.step]), el("span", { class: "sr" }, [` (${c.status})`]),
    ])]),
    el("ol", { class: "hmeter", "aria-label": label }, Array.from({ length: c.steps }, (_, i) => el("li", i < c.filled ? { class: "on" } : {}, [String(i + 1)]))),
  ]);
}

export function renderProgress(o: ProgressOptions): El[] {
  const node = el("div", { class: "analyse progress", "data-state": "loading" });
  const paint = (state: string, kids: El[]) => { node.dataset.state = state; node.replaceChildren(...kids); };
  o.store.plan().then(async (plan) => {
    if (!hasTodayData(plan as Plan | null)) { paint("empty", [el("p", { class: "empty" }, [NO_PLAN])]); return; }
    const dates = windowDates(o.now);
    const stored = await o.store.days(dates);
    const days = Object.fromEntries(dates.map((d, i) => [d, stored[i]]));
    const cards = progressCards(plan as Parameters<typeof progressCards>[0], o.cat, days, o.now);
    paint("ready", [el("h2", {}, [HEADING]), el("div", { class: "hgrid" }, cards.map(card))]);
  }).catch((e) => {
    console.error("Reading the plan record or the day records for Progress failed:", e);
    paint("failed", [el("p", { class: "err" }, [READ_FAILED])]);
  });
  return [node];
}
