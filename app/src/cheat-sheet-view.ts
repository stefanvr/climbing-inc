// The dialog content of the helper Cheat sheet (concept/04-track/helpers.md, Cheat sheet; scenarios H11, H12). Pure DOM function: the model
// (cheat-sheet.ts) comes in as an argument. The heading of the dialog itself belongs to the dock (helpers-view.ts).
import type { CheatSheet } from "./cheat-sheet";
import { skillTypeChip } from "./catalog-view";
import { table } from "./plan-view";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

// PROVISIONAL: the wording of the lines, the column heads and the heading of the drills that no skill type holds (helpers.md, Cheat sheet).
export function renderCheatSheet(s: CheatSheet): El[] {
  const example = s.example.length ? `, such as "Ex: ${s.example.join(", ")}".` : ".";
  // The words stand as the climber types them, so the tables sit in .cheat (style.css): no capitals, one width for the first column.
  const tables = [
    ...s.groups.flatMap((g) => [
      el("h3", {}, [g.type === null ? "Other" : skillTypeChip(g.type)]),
      table(["Write", "Drill"], g.rows.map((r) => [r.words, r.title])),
    ]),
    el("h3", {}, ["Scores and notes"]),
    table(["Write", "Meaning"], [...s.tags.map((t) => [t.write, t.meaning]), ["Note: text", "a note, on a line of its own"]]),
  ];
  return [
    el("p", {}, ["Start the comment of a route with ", el("strong", {}, ["Warmup:"]), " or ", el("strong", {}, ["Ex:"]), ` and then the words${example}`]),
    el("div", { class: "cheat" }, tables),
    ...(s.withoutDrill.length ? [el("p", {}, [`Without a drill: ${s.withoutDrill.join(", ")}`])] : []),
  ];
}
