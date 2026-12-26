// Analyse › Progress › Trends (scenarios/analyse.md, AN48 to AN51, AN53): the section "Trends" with one small line chart for each test value.
// The chart is an SVG with no text inside; the geometry comes from layout() in trends.ts. The look is the style guide: `.spark-grid`, `.spark`.
import { CHART, NO_VALUE, SIDE_WORD, TRENDS_HEADING, layout, type Trend } from "./trends";
import { MONTHS } from "./period";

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

// A Program with no test value has no section.
export function trendsSection(ts: Trend[]): El | null {
  if (!ts.length) return null;
  return el("section", { class: "trends" }, [el("h2", {}, [TRENDS_HEADING]), el("div", { class: "spark-grid" }, ts.map(card))]);
}
