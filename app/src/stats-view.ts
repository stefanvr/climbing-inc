// Analyse › Stats (scenarios/analyse.md): renders the stats of the logged routes (stats.ts): the chips and the arrows of the period, the six
// tiles, the chart "Ascents by grade and style", the toggle chip that hides the repeats (in the dock), and the table. It reads the routes once through the store; a render that
// comes from another read gives the same nodes back (showStats), so that the choice of the chip stays. The look is the style guide:
// Stat tiles, Grade pyramid chart, Tables.
import { toggleChip } from "./toggle-chip";
import { goesLabel, EMPTY, NO_ROUTES, NO_SENDS, diagramRows, keepDiagramOnly, readDiagramOnly, ONLY_REPEATS, READ_FAILED, computeStats, pyramidRows, REPEATS_LABEL, routesIn, statRoutes, testDates, type Bar, type Kind, type PyramidRow, type Stats, type StatRoute, type StatsStore } from "./stats";
import { newChoice, type PeriodChoice } from "./period";
import { periodBar } from "./period-view";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (Node | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}
const SVG = "http://www.w3.org/2000/svg";
function svg(tag: string, attrs: Record<string, string | number> = {}, kids: (Node | string)[] = []): SVGElement {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  n.append(...kids);
  return n;
}

// `now` is today (YYYY-MM-DD); the app gives its clock, a check gives a fixed date. `choice` is the period choice that Stats shares with Progress (AN43);
// without it the view keeps a choice of its own.
export interface StatsOptions { store: StatsStore; now: string; choice?: PeriodChoice }
export interface StatsInstance { store: StatsStore; kids: El[] }
// A render that comes from another read asks again with the same store and gets the same nodes.
export function showStats(prev: StatsInstance | null, o: StatsOptions): StatsInstance {
  if (prev && prev.store === o.store) return prev;
  return { store: o.store, kids: renderStats(o) };
}

const COLOUR: Record<Kind, string> = { os: "--os", fl: "--fl", rp: "--rp", go: "--muted" };
const NAME: Record<Kind, string> = { os: "OS", fl: "FL", rp: "RP", go: "Go" };
const KEYS: [Kind, string][] = [["os", "OS"], ["fl", "FL"], ["rp", "RP"], ["go", "Go"]];

// The pyramid of the style guide: one row for each grade, hardest on top; lead bars run left from the middle, top-rope bars run
// right; each bar is stacked from the middle outward; the number after a bar counts its sends. One scale for both sides. The drawing
// is `W` px wide, the width of its box (AN19), so the text keeps its size and the bars take the width that is left.
function pyramid(rows: PyramidRow[], W: number): SVGElement {
  const MID = W / 2, GAP = 20, ROW = 24, TOP = 22;
  const widest = Math.max(1, ...rows.flatMap((r) => [r.lead, r.top]).map((b) => (b ? b.segments.reduce((a, s) => a + s.n, 0) : 0)));
  const unit = Math.max(0, MID - GAP - 30) / widest; // 30 px keep the number after the bar; the widest bar takes the whole room, however many routes it holds
  const kids: SVGElement[] = [
    svg("text", { x: MID - GAP, y: 14, "text-anchor": "end", class: "mute" }, ["Lead"]),
    svg("text", { x: MID + GAP, y: 14, class: "mute" }, ["Top-rope"]),
  ];
  rows.forEach((row, i) => {
    const top = TOP + i * ROW, base = top + 14;
    kids.push(svg("text", { x: MID, y: base, "text-anchor": "middle", "data-grade-label": row.grade }, [row.grade]));
    const side = (bar: Bar | null, name: "lead" | "top") => {
      if (!bar) return;
      const dir = name === "lead" ? -1 : 1;
      let edge = MID + dir * GAP;
      for (const s of bar.segments) {
        const w = s.n * unit, x = dir < 0 ? edge - w : edge;
        kids.push(svg("rect", {
          x: x.toFixed(1), y: top, width: w.toFixed(1), height: 18, fill: `var(${COLOUR[s.kind]})`, stroke: "var(--surface)", "stroke-width": 1,
          "data-grade": row.grade, "data-side": name, "data-kind": s.kind, "data-n": s.n,
        }, [svg("title", {}, [`${row.grade} ${name === "lead" ? "L" : "TR"} ${NAME[s.kind]}: ${s.n}`])]));
        edge += dir * w;
      }
      const t = svg("text", { x: (edge + dir * 6).toFixed(1), y: base, class: "mute", "data-sends": "", "data-grade": row.grade, "data-side": name }, [String(bar.sends)]);
      if (dir < 0) t.setAttribute("text-anchor", "end");
      kids.push(t);
    };
    side(row.lead, "lead");
    side(row.top, "top");
  });
  return svg("svg", { viewBox: `0 0 ${W} ${TOP + rows.length * ROW}`, width: W, height: TOP + rows.length * ROW, focusable: "false" }, kids);
}

export function renderStats(o: StatsOptions): El[] {
  const node = el("div", { class: "analyse", "data-state": "loading" });
  const paint = (state: string, kids: El[]) => { node.dataset.state = state; node.replaceChildren(...kids); };

  function ready(routes: StatRoute[], tests: string[]) {
    if (!routes.length) { paint("empty", [el("p", { class: "empty" }, [EMPTY])]); return; }
    let hide = false;
    let observer: ResizeObserver | null = null;
    const body = el("div", { class: "period-body" });
    // The toggle chip is the last chip of the dock and stands outside the one-of group "Period" (AN31). It hides while the period has no route.
    let redraw: (() => void) | null = null;
    // "Hide goes" stands in the legend, at its right end, and its choice stays on the device (AN60 to AN62). `localStorage` can throw, also when it is read.
    const store = (): Storage | null => { try { return localStorage; } catch { return null; } };
    let diagramOnly = readDiagramOnly(store());
    const diagramChip = el("button", { type: "button", class: "ghost mini" });
    const label = () => { diagramChip.textContent = goesLabel(diagramOnly); diagramChip.setAttribute("aria-pressed", String(diagramOnly)); };
    label();
    diagramChip.addEventListener("click", () => { diagramOnly = !diagramOnly; keepDiagramOnly(store(), diagramOnly); label(); redraw?.(); });
    const toggle = toggleChip(REPEATS_LABEL, {}, (on) => { hide = on; redraw?.(); });
    // The chips and the picker are the shared bar of period-view.ts; the first day of the data is the first counted route.
    const bar = periodBar({ choice: o.choice ?? newChoice(), ctx: { now: o.now, tests, routes }, onShow: () => drawBody() });
    const dock = el("div", { class: "dock period-dock" }, [el("div", { class: "chips period-row" }, [bar.chips, toggle])]); // the chips stand in the bottom dock, as the filter of Fitness (AN31)

    // The body of the period: the tiles, the chart, the legend with the button, and the table; or the line of an empty period.
    function drawBody() {
      observer?.disconnect();
      redraw = null;
      const inPeriod = routesIn(routes, bar.current());
      const first = computeStats(inPeriod, false);
      toggle.hidden = !first;
      if (!first) { body.replaceChildren(el("p", { class: "empty" }, [NO_ROUTES])); return; }
      const tiles = el("div", { class: "stats", id: "stats" }, first.tiles.map((t) => el("div", { class: "stat" }, [el("b", {}, [t.value]), el("span", {}, [t.label])])));
      const chart = el("div", { class: "chart" });
      const tbody = el("tbody");
      // The width that the drawing has: the box without its padding; a box that is not on the page yet gives the width of the style guide.
      let drawnAt = 0;
      const inner = () => {
        const cs = getComputedStyle(chart), w = chart.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        return w > 0 ? Math.floor(w) : 560;
      };
      const draw = () => {
        const st = computeStats(inPeriod, hide) as Stats;
        if (st.onlyRepeats) {
          chart.removeAttribute("role"); chart.removeAttribute("aria-label");
          chart.replaceChildren(el("p", { class: "prov" }, [ONLY_REPEATS]));
        } else if (diagramOnly && !diagramRows(st.rows, true).length) {
          chart.removeAttribute("role"); chart.removeAttribute("aria-label");
          chart.replaceChildren(el("p", { class: "prov" }, [NO_SENDS]));
        } else {
          chart.setAttribute("role", "img");
          chart.setAttribute("aria-label", "Ascents per grade and style: lead to the left, top-rope to the right. The table below holds the numbers.");
          drawnAt = inner();
          chart.replaceChildren(pyramid(pyramidRows(diagramRows(st.rows, diagramOnly)), drawnAt));
        }
        tbody.replaceChildren(...st.rows.map((r) => el("tr", {}, [
          el("th", {}, [r.grade]), el("td", {}, [r.rope === "lead" ? "Lead" : "TR"]),
          ...[r.os, r.fl, r.rp, r.go, r.sends, r.first].map((n) => el("td", { class: "n" }, [String(n)])),
        ])));
      };
      redraw = draw;
      draw();
      const legend = el("ul", { class: "legend", "aria-label": "Legend" }, [
        ...KEYS.map(([k, text]) => el("li", {}, [el("i", { style: `background:var(${COLOUR[k]})` }), text])),
        el("li", { class: "legend-tool" }, [diagramChip]),
      ]);
      const head = el("thead", {}, [el("tr", {}, ["Grade", "Rope", "OS", "FL", "RP", "Go", "Sends", "First"].map((h, i) => el("th", i > 1 ? { class: "n" } : {}, [h])))]);
      body.replaceChildren(tiles, el("h2", {}, ["Ascents by grade and style"]), legend, chart, el("h2", {}, ["Table"]), el("div", { class: "scroll" }, [el("table", { class: "grades" }, [head, tbody])]));
      if (inner() !== drawnAt) draw(); // the box is on the page now: draw again at its real width, before the first paint of the screen
      // A box that changes its width (a turned phone) gets a new drawing.
      observer = new ResizeObserver(() => { if (drawnAt && inner() !== drawnAt) draw(); });
      observer.observe(chart);
    }

    paint("ready", [bar.slot, bar.live, body, dock]);
    bar.refresh();
  }

  Promise.all([o.store.all(), o.store.plan()]).then(([items, plan]) => ready(statRoutes(items), testDates(plan)), (e) => {
    console.error("Reading the routes or the plan record for Stats failed:", e);
    paint("failed", [el("p", { class: "err" }, [READ_FAILED])]);
  });
  return [node];
}
