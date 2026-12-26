// Analyse › Progress › Trends (scenarios/analyse.md, AN48 to AN51, AN53): the section "Trends" with one small line chart for each test value.
// The chart is an SVG with no text inside; the geometry comes from layout() in trends.ts. The look is the style guide: `.spark-grid`, `.spark`.
import type { FitnessCatalog } from "./catalog";
import type { Plan } from "./plan";
import { newChoice, MONTHS, type PeriodChoice } from "./period";
import { periodBar } from "./period-view";
import { progressContext } from "./progress";
import { hasTodayData } from "./today";
import { CHART, NO_PLAN, NO_TESTS, NO_VALUE, READ_FAILED, SIDE_WORD, layout, trends, trendsPeriod, type Trend, type TrendsStore } from "./trends";

type El = HTMLElement;
const NS = "http://www.w3.org/2000/svg";
function el(tag: string, attrs: Record<string, string> = {}, kids: (Node | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}
function svgEl(tag: string, attrs: Record<string, string>, title?: string): SVGElement {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (title) { const t = document.createElementNS(NS, "title"); t.textContent = title; n.append(t); }
  return n;
}
const short = (d: string) => `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}`; // "14 Dec"
const fix = (n: number) => n.toFixed(1);

function chart(t: Trend): El {
  const l = layout(t);
  const svg = svgEl("svg", { viewBox: `0 0 ${CHART.w} ${CHART.h}`, focusable: "false", role: "img", "aria-label": `Trend of ${t.title}` });
  for (const m of l.marks) svg.append(svgEl("line", { x1: fix(m.x), y1: "2", x2: fix(m.x), y2: String(CHART.h - 2), class: "trend-step", "stroke-dasharray": "3 3" }, `New step: ${m.step}`));
  for (const s of l.series) {
    const cls = s.side === "right" ? "trend-right" : "trend-main";
    if (s.points.length > 1) svg.append(svgEl("polyline", { class: cls, fill: "none", "stroke-width": "2", points: s.points.map((p) => `${fix(p.x)},${fix(p.y)}`).join(" ") }));
    for (const p of s.points) svg.append(svgEl("circle", { class: cls, cx: fix(p.x), cy: fix(p.y), r: "3.5" }, `${short(p.date)}: ${p.value} ${p.unit}`));
  }
  const dates = l.series.flatMap((s) => s.points.map((p) => p.date)).sort();
  return el("div", {}, [svg as unknown as Node, el("div", { class: "trend-dates mute" }, [dates.length > 1 && dates[0] !== dates[dates.length - 1] ? `${short(dates[0])} – ${short(dates[dates.length - 1])}` : short(dates[0])])]);
}

function card(t: Trend): El {
  const has = t.series.length > 0;
  const latest = el("ul", { class: "trend-latest" }, t.latest.map((x) => el("li", x.side ? { class: `side-${x.side}` } : {}, [x.side ? `${SIDE_WORD[x.side]}: ${x.text}` : x.text])));
  return el("div", { class: "spark trend", "data-test": t.id }, [el("h4", {}, [t.title]), has ? latest : el("p", { class: "trend-empty mute" }, [NO_VALUE]), ...(has ? [chart(t)] : [])]);
}

// `now` is today (YYYY-MM-DD); the app gives its clock, a check gives a fixed date. `choice` is the period choice that Trends shares with Stats and
// Progress (AN54); without it the view keeps a choice of its own.
export interface TrendsOptions { store: TrendsStore; cat: FitnessCatalog; now: string; choice?: PeriodChoice }
export interface TrendsInstance { store: TrendsStore; now: string; kids: El[] }
// A render that comes from another read gives the same nodes back.
export function showTrends(prev: TrendsInstance | null, o: TrendsOptions): TrendsInstance {
  if (prev && prev.store === o.store && prev.now === o.now) return prev;
  return { store: o.store, now: o.now, kids: renderTrends(o) };
}

export function renderTrends(o: TrendsOptions): El[] {
  const node = el("div", { class: "analyse trends", "data-state": "loading" });
  const paint = (state: string, kids: El[]) => { node.dataset.state = state; node.replaceChildren(...kids); };
  const fail = (e: unknown) => {
    console.error("Reading the plan record or the measures for Trends failed:", e);
    paint("failed", [el("p", { class: "err" }, [READ_FAILED])]);
  };
  o.store.plan().then((plan) => {
    if (!hasTodayData(plan as Plan | null)) { paint("empty", [el("p", { class: "empty" }, [NO_PLAN])]); return; }
    const program = (plan as Plan).program;
    const choice = o.choice ?? newChoice();
    const body = el("div", { class: "period-body" });
    // A press while a read runs makes the older read give way: only the latest period paints.
    let seq = 0;
    async function load(): Promise<void> {
      const mine = ++seq;
      if (!program?.test_values.length) { body.replaceChildren(el("p", { class: "empty" }, [NO_TESTS])); if (node.dataset.state !== "ready") paint("ready", [bar.slot, bar.live, body, dock]); return; }
      const r = trendsPeriod(plan, choice, o.now);
      const measures = await o.store.measures(r.from, r.to);
      if (mine !== seq) return;
      const ts = trends(program, o.cat, measures, r.from, r.to);
      body.replaceChildren(el("div", { class: "spark-grid" }, ts.map(card)));
      if (node.dataset.state !== "ready") paint("ready", [bar.slot, bar.live, body, dock]);
    }
    // The dock holds the four period chips only: "Hide repeats" belongs to Stats.
    const bar = periodBar({ choice, ctx: progressContext(plan, o.now), onShow: () => { load().catch(fail); } });
    const dock = el("div", { class: "dock period-dock" }, [el("div", { class: "chips period-row" }, [bar.chips])]);
    bar.refresh();
  }, fail);
  return [node];
}
