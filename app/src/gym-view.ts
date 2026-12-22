// The sub section Gyms of the Location view (scenarios/catalog.md, C14-C21). A pure DOM function: the data comes in as an argument.
// The table sorts by Name or by Country (ascending); the check boxes filter by discipline.
import { visitedSlugs, type Gym } from "./gym";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

type SortKey = "name" | "country";
const collator = new Intl.Collator("en", { sensitivity: "base" });
const byName = (a: Gym, b: Gym): number => collator.compare(a.name, b.name);

// The disciplines that occur in the data, in the order of their first appearance.
export function disciplinesOf(gyms: Gym[]): string[] {
  const seen: string[] = [];
  for (const g of gyms) for (const d of g.discipline ?? []) if (!seen.includes(d)) seen.push(d);
  return seen;
}

// Filter first, then sort. With no discipline checked, every gym shows. `visited` (C38) is a list of slugs: only those gyms show.
export function visibleGyms(gyms: Gym[], key: SortKey, checked: string[], visited: string[] | null = null): Gym[] {
  let list = checked.length ? gyms.filter((g) => (g.discipline ?? []).some((d) => checked.includes(d))) : [...gyms];
  if (visited) list = list.filter((g) => visited.includes(g.slug));
  return list.sort(key === "country" ? (a, b) => collator.compare(a.country, b.country) || byName(a, b) : byName);
}

function row(g: Gym): El {
  const name = g.website ? el("a", { href: g.website, target: "_blank", rel: "noopener" }, [g.name]) : g.name;
  return el("tr", {}, [el("td", {}, [name]), el("td", {}, [g.city ?? ""]), el("td", {}, [g.country]), el("td", {}, [(g.discipline ?? []).join(", ")])]);
}

// The view title (h1) is the caller's. The sub heading "Gyms" (h2) comes first: it has the style of the other sub headings.
// `readVisited` is given only for a signed-in climber (C38): the Catalog is public, the visited gyms are personal. It gives the
// slugs of the visited gyms. The filter "Visited gyms" is off at the start and waits for the read.
export function renderGyms(gyms: Gym[], readVisited?: () => Promise<string[]>): El[] {
  let key: SortKey = "name";
  let visited: string[] | null = null;
  let visitedOn = false;
  const checked: string[] = [];
  const tbody = el("tbody");
  const head = (k: SortKey, label: string): El => {
    const th = el("th", { scope: "col" });
    const b = el("button", { type: "button", class: "sortbtn" }, [label]);
    b.onclick = () => { key = k; update(); };
    th.append(b);
    return th;
  };
  const thName = head("name", "Name");
  const thCountry = head("country", "Country");
  function update(): void {
    tbody.replaceChildren(...visibleGyms(gyms, key, checked, visitedOn ? visited : null).map(row));
    for (const [k, th] of [["name", thName], ["country", thCountry]] as [SortKey, El][]) {
      const btn = th.querySelector("button")!;
      btn.querySelector(".sortmark")?.remove();
      if (k === key) {
        th.setAttribute("aria-sort", "ascending");
        btn.append(el("span", { class: "sortmark", "aria-hidden": "true" }, [" ▴"]));
      } else th.removeAttribute("aria-sort");
    }
  }
  const filter = el("div", { class: "gymfilter", role: "group", "aria-label": "Disciplines" }, disciplinesOf(gyms).map((d) => {
    const box = el("input", { type: "checkbox", value: d }) as HTMLInputElement;
    box.onchange = () => {
      if (box.checked) checked.push(d); else checked.splice(checked.indexOf(d), 1);
      update();
    };
    return el("label", {}, [box, d]);
  }));
  const parts: El[] = [el("h2", {}, ["Gyms"]), filter];
  if (readVisited) {
    const box = el("input", { type: "checkbox", disabled: "" }) as HTMLInputElement;
    const note = el("span", { class: "muted", role: "status" });
    const label = el("label", {}, [box, "Visited gyms"]);
    box.onchange = () => { visitedOn = box.checked; update(); };
    readVisited().then(
      (slugs) => { visited = visitedSlugs(slugs); box.disabled = false; },
      (e) => { console.error("Reading the visited gyms failed:", e); note.textContent = "Your visited gyms could not be read."; },
    );
    parts.push(el("div", { class: "gymfilter visitedfilter", role: "group", "aria-label": "Visited" }, [label, note]));
  }
  const table = el("table", { class: "gyms" }, [
    el("thead", {}, [el("tr", {}, [thName, el("th", { scope: "col" }, ["City"]), thCountry, el("th", { scope: "col" }, ["Disciplines"])])]),
    tbody,
  ]);
  update();
  return [...parts, el("div", { class: "scroll" }, [table])];
}
