// The text of a route line, shared by the route views: the Routes part of Session, the day import and the note cards of Training
// (scenarios/track/routes.md, R6, R26, R28, I71). Pure DOM functions; no store, no view imports.
import { noteOf } from "./route-import";
import type { RouteRow } from "./route-log";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

const DOT_CLASS: Record<string, string> = { go: "go", redpoint: "RP", flash: "FL", onsight: "OS" };
const ROPE_TEXT: Record<string, string> = { top_rope: "top-rope", lead: "lead" };
const COLOUR_HEX: Record<string, string> = { yellow: "#FFFF00", blue: "#0000FF", white: "#FFFFFF", red: "#FF0000", pink: "#FF69B4", purple: "#9400D3", green: "#32CD32", black: "#000000", orange: "#FFA500", grey: "#808080", mint: "#76D2B6" };
// The swatch of a hold colour chip; a pair such as "white/yellow" is split. No hex for a part: no swatch.
export function swatch(name: string): El | null {
  const parts = name.split("/");
  const hex = parts.map((p) => COLOUR_HEX[p]);
  if (parts.length > 2 || hex.some((h) => h === undefined)) return null;
  const dot = el("span", { class: `swatch${hex.length === 2 ? " split" : ""}`, "aria-hidden": "true" });
  dot.style.cssText = hex.length === 2 ? `--sw1:${hex[0]};--sw2:${hex[1]}` : `--sw:${hex[0]}`;
  return dot;
}

// The text of a route line (R6): the dot of the result and the rope, the grade and the rope, the repeat sign, a second line. The
// note cards of Training show the same text (training-view.ts).
export function routeSpans(r: RouteRow): El[] {
  const rope = r.kind === "boulder" ? "boulder" : r.rope ? ROPE_TEXT[r.rope] : null;
  const label = (r.result ?? "no result") + (r.result && rope ? `, ${rope}` : "");
  const dot = el("span", { class: `dot ${r.result ? DOT_CLASS[r.result] : "none"}${r.rope === "lead" && r.kind !== "boulder" ? " lead" : ""}`, role: "img", "aria-label": label });
  const l1 = [dot, el("span", { class: "rtitle" }, [[r.grade ?? "no grade", rope].filter(Boolean).join(" ")])];
  if (r.repeat) l1.push(el("span", { class: "rep", role: "img", "aria-label": "repeat" }, ["↻"]));
  // Line 2: name, wall and the hold colour as a colour dot (R28); a colour with no swatch keeps its word.
  const colour = r.colour?.trim() || r.hex || "";
  // (a hex colour has no swatch: it shows as text, R29)
  const sw = colour ? swatch(colour) : null;
  const words = [r.name.trim(), r.wall.trim(), sw ? "" : colour].filter(Boolean).join(" · ");
  const kids: (El | string)[] = words ? [words] : [];
  if (sw) {
    const c = el("span", { class: "rcolour", role: "img", "aria-label": `Hold colour: ${colour}`, title: colour }, [sw]);
    kids.push(...(words ? [" · "] : []), c);
  }
  const text = [el("span", { class: "rl1" }, l1)];
  if (kids.length) text.push(el("span", { class: "rl2" }, kids));
  return text;
}

// The score chips of a route (R26): "FFL 2", then "CL 3" (CL first with clFirst: the Session line), in a span that sits right-aligned. Null for a route with no valid score.
export function scoresOf(r: RouteRow, clFirst = false): El | null {
  const chips: El[] = [];
  if (r.ffl !== null) chips.push(el("span", { class: "mark", role: "img", "aria-label": `fall fear lead ${r.ffl}` }, [`FFL ${r.ffl}`]));
  if (r.cl !== null) chips.push(el("span", { class: "mark", role: "img", "aria-label": `confidence lead ${r.cl}` }, [`CL ${r.cl}`]));
  return chips.length ? el("span", { class: "rscores" }, clFirst ? chips.reverse() : chips) : null;
}
// The note line of a route (I71, R25, N28): the text colour, two lines at most with an ellipsis, the full text as its title. Null without a note.
export function noteLine(r: RouteRow): El | null {
  const note = noteOf(r.comment);
  return note ? el("span", { class: "rnote", title: note }, [note]) : null;
}
