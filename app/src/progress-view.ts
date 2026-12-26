// Analyse › Progress (scenarios/analyse.md, AN33 to AN38): the heading "Side quest steps" and one card for each side quest of Program.
// It reads the plan record once and the day records of the chosen period through the store (the chips and the picker are the shared bar of period-view.ts); a render that comes from another read gives the same
// nodes back (showProgress). The look is the style guide: health cards (`.hgrid`, `.hcard`, `.hmeter`).
import type { FitnessCatalog } from "./catalog";
import type { Plan } from "./plan";
import { HEADING, NO_PLAN, READ_FAILED, STATUS_CLASS, cardDetail, progressCards, progressContext, progressPeriod, type Card, type ProgressStore } from "./progress";
import { newChoice, type PeriodChoice } from "./period";
import { periodBar } from "./period-view";
import { hasTodayData } from "./today";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (Node | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

// `now` is today (YYYY-MM-DD); the app gives its clock, a check gives a fixed date.
// `choice` is the period choice that Progress shares with Stats (AN43); without it the view keeps a choice of its own.
export interface ProgressOptions { store: ProgressStore; cat: FitnessCatalog; now: string; choice?: PeriodChoice }
export interface ProgressInstance { store: ProgressStore; now: string; kids: El[] }
export function showProgress(prev: ProgressInstance | null, o: ProgressOptions): ProgressInstance {
  if (prev && prev.store === o.store && prev.now === o.now) return prev;
  return { store: o.store, now: o.now, kids: renderProgress(o) };
}

// AN56 to AN59: the dialog of a card with the numbers that its colour and bar come from (cardDetail). It holds the same Card, so it reads nothing.
function numbersDialog(c: Card): HTMLDialogElement {
  const d = cardDetail(c);
  const th = (t: string) => el("th", { scope: "col" }, [t]);
  const table = el("table", {}, [
    el("thead", {}, [el("tr", {}, [th("Item"), th("Ticked"), th("Planned")])]),
    el("tbody", {}, d.rows.map((r) => el("tr", {}, [el("td", {}, [r.title]), el("td", {}, [String(r.ticked)]), el("td", {}, [String(r.planned)])]))),
  ]);
  const close = el("button", { type: "button", class: "ghost" }, ["Close"]);
  const dialog = el("dialog", { class: "helper numbers", "aria-labelledby": "numbers-title" }, [
    el("h2", { id: "numbers-title", tabindex: "-1", autofocus: "" }, [c.quest]),
    el("div", { class: "helper-body" }, [
      el("p", { class: "n-period" }, [d.period]),
      el("p", { class: "n-share" }, [d.share, " ", el("b", {}, [d.status])]),
      el("p", { class: "n-limits" }, [d.limits]),
      ...(d.rows.length ? [el("div", { class: "scroll" }, [table])] : []),
      el("p", { class: "n-step" }, [d.step]),
    ]),
    el("div", { class: "helper-foot" }, [close]),
  ]) as HTMLDialogElement;
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => dialog.remove());
  return dialog;
}

function card(c: Card): El {
  const label = c.filled ? `Step ${c.filled} of ${c.steps}` : `No step started, ${c.steps} ${c.steps === 1 ? "step" : "steps"}`;
  const info = el("button", { type: "button", class: "hinfo", "aria-label": `Numbers of ${c.quest}` }, ["i"]);
  info.addEventListener("click", () => { const dlg = numbersDialog(c); document.body.append(dlg); dlg.showModal(); });
  return el("div", { class: `hcard ${STATUS_CLASS[c.status]}`, "data-status": c.status }, [
    el("div", { class: "hhead" }, [el("span", { class: "hname" }, [
      el("b", {}, [c.quest]), el("span", { class: "hsep" }, [" — "]), el("span", { class: "hstep" }, [c.step]), el("span", { class: "sr" }, [` (${c.status})`]),
    ]), info]),
    el("ol", { class: "hmeter", "aria-label": label }, Array.from({ length: c.steps }, (_, i) => el("li", i < c.filled ? { class: "on" } : {}, [String(i + 1)]))),
  ]);
}

export function renderProgress(o: ProgressOptions): El[] {
  const node = el("div", { class: "analyse progress", "data-state": "loading" });
  const paint = (state: string, kids: El[]) => { node.dataset.state = state; node.replaceChildren(...kids); };
  const fail = (e: unknown) => {
    console.error("Reading the plan record or the day records for Progress failed:", e);
    paint("failed", [el("p", { class: "err" }, [READ_FAILED])]);
  };
  o.store.plan().then((plan) => {
    if (!hasTodayData(plan as Plan | null)) { paint("empty", [el("p", { class: "empty" }, [NO_PLAN])]); return; }
    const choice = o.choice ?? newChoice();
    const body = el("div", { class: "period-body" });
    // A press while a read runs makes the older read give way: only the latest period paints.
    let seq = 0;
    async function load(): Promise<void> {
      const mine = ++seq;
      const r = progressPeriod(plan, choice.kind, choice.back, o.now);
      const stored = await o.store.days(r.dates);
      if (mine !== seq) return;
      const days = Object.fromEntries(r.dates.map((d, i) => [d, stored[i]]));
      const cards = progressCards(plan as Parameters<typeof progressCards>[0], o.cat, days, r.dates, r.end);
      body.replaceChildren(el("h2", {}, [HEADING]), el("div", { class: "hgrid" }, cards.map(card)));
      if (node.dataset.state !== "ready") paint("ready", [bar.slot, bar.live, body, dock]);
    }
    // The dock holds the four period chips only: "Hide repeats" belongs to Stats (AN42).
    const bar = periodBar({ choice, ctx: progressContext(plan, o.now), onShow: () => { load().catch(fail); } });
    const dock = el("div", { class: "dock period-dock" }, [el("div", { class: "chips period-row" }, [bar.chips])]);
    bar.refresh();
  }, fail);
  return [node];
}
