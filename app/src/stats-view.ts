// Analyse › Stats (scenarios/analyse.md): renders the stats of the logged routes (stats.ts): the chips and the arrows of the period, the six
// tiles, the chart "Ascents by grade and style", the toggle chip that hides the repeats (in the dock), and the table. It reads the routes once through the store; a render that
// comes from another read gives the same nodes back (showStats), so that the choice of the chip stays. The look is the style guide:
// Stat tiles, Grade pyramid chart, Tables.
import { toggleChip } from "./toggle-chip";
import { DEFAULT_PERIOD, EMPTY, NO_ROUTES, ONLY_REPEATS, PERIODS, READ_FAILED, computeStats, period, pyramidRows, REPEATS_LABEL, routesIn, statRoutes, testDates, type Bar, type Kind, type PeriodKind, type PyramidRow, type Stats, type StatRoute, type StatsStore } from "./stats";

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

// `now` is today (YYYY-MM-DD); the app gives its clock, a check gives a fixed date.
export interface StatsOptions { store: StatsStore; now: string }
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
    let hide = false, kind: PeriodKind = DEFAULT_PERIOD, back = 0;
    let observer: ResizeObserver | null = null;
    const body = el("div", { class: "period-body" });
    const chips = el("div", { class: "chips period", role: "group", "aria-label": "Period" });
    // The toggle chip is the last chip of the dock and stands outside the one-of group "Period" (AN31). It hides while the period has no route.
    let redraw: (() => void) | null = null;
    const toggle = toggleChip(REPEATS_LABEL, {}, (on) => { hide = on; redraw?.(); });
    const dock = el("div", { class: "dock period-dock" }, [el("div", { class: "chips period-row" }, [chips, toggle])]); // the chips stand in the bottom dock, as the filter of Fitness (AN31)
    const slot = el("div", { class: "period-slot" });
    const live = el("p", { class: "sr-only", role: "status" });
    const chipOf = new Map<PeriodKind, El>();
    const current = () => period(kind, back, { now: o.now, tests, routes });

    // The body of the period: the tiles, the chart, the legend with the button, and the table; or the line of an empty period.
    function drawBody() {
      observer?.disconnect();
      redraw = null;
      const inPeriod = routesIn(routes, current());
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
        } else {
          chart.setAttribute("role", "img");
          chart.setAttribute("aria-label", "Ascents per grade and style: lead to the left, top-rope to the right. The table below holds the numbers.");
          drawnAt = inner();
          chart.replaceChildren(pyramid(pyramidRows(st.rows), drawnAt));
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
      ]);
      const head = el("thead", {}, [el("tr", {}, ["Grade", "Rope", "OS", "FL", "RP", "Go", "Sends", "First"].map((h, i) => el("th", i > 1 ? { class: "n" } : {}, [h])))]);
      body.replaceChildren(tiles, el("h2", {}, ["Ascents by grade and style"]), legend, chart, el("h2", {}, ["Table"]), el("div", { class: "scroll" }, [el("table", { class: "grades" }, [head, tbody])]));
      if (inner() !== drawnAt) draw(); // the box is on the page now: draw again at its real width, before the first paint of the screen
      // A box that changes its width (a turned phone) gets a new drawing.
      observer = new ResizeObserver(() => { if (drawnAt && inner() !== drawnAt) draw(); });
      observer.observe(chart);
    }

    // The row of the arrows: ‹ label ›. It stays while the chip steps, so that the pressed arrow keeps the focus.
    const prev = el("button", { type: "button", class: "arrow ghost", "aria-label": "Previous period" }, ["‹"]) as HTMLButtonElement;
    const next = el("button", { type: "button", class: "arrow ghost", "aria-label": "Next period" }, ["›"]) as HTMLButtonElement;
    const text = el("span", { class: "datetext" });
    const nav = el("div", { class: "daynav period-nav" }, [prev, el("div", { class: "datepick" }, [text]), next]);

    function show(announce: boolean, focus?: El) {
      const p = current(), steps = PERIODS.find((x) => x.kind === kind)?.steps ?? false;
      for (const [k, c] of chipOf) c.setAttribute("aria-pressed", String(k === kind));
      if (steps) { if (slot.firstChild !== nav) slot.replaceChildren(nav); text.textContent = p.label; } else slot.replaceChildren();
      prev.disabled = !p.hasPrev; next.disabled = !p.hasNext;
      if (announce && steps) live.textContent = p.label;
      drawBody();
      // A pressed arrow that is now disabled gives the focus to the other one.
      if (focus === prev && prev.disabled && !next.disabled) next.focus();
      else if (focus === next && next.disabled && !prev.disabled) prev.focus();
    }
    for (const x of PERIODS) {
      // Both names are in the chip; the stylesheet shows one (up to 599 px the short one). `aria-label` keeps the full name.
      const named = x.short !== x.label;
      const c = el("button", { type: "button", class: "chip", "aria-pressed": "false", ...(named ? { "aria-label": x.label } : {}) },
        named ? [el("span", { class: "long" }, [x.label]), el("span", { class: "short", "aria-hidden": "true" }, [x.short])] : [x.label]);
      c.addEventListener("click", () => { kind = x.kind; back = 0; show(false); });
      chipOf.set(x.kind, c);
      chips.append(c);
    }
    prev.addEventListener("click", () => { back++; show(true, prev); });
    next.addEventListener("click", () => { back--; show(true, next); });
    paint("ready", [slot, live, body, dock]);
    show(false);
  }

  Promise.all([o.store.all(), o.store.plan()]).then(([items, plan]) => ready(statRoutes(items), testDates(plan)), (e) => {
    console.error("Reading the routes or the plan record for Stats failed:", e);
    paint("failed", [el("p", { class: "err" }, [READ_FAILED])]);
  });
  return [node];
}
