// The sub section Gyms of the Location view (scenarios/catalog.md, C14-C21). A pure DOM function: the data comes in as an argument.
// The table sorts by Name or by Place (country, then name; ascending); the toggle chips of the dock filter by discipline and by visit.
import { toggleChip } from "./toggle-chip";
import { disciplinesOf, visibleGyms, visitedSlugs, type Gym, type SortKey } from "./gym";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

function row(g: Gym): El {
  const name = g.website ? el("a", { href: g.website, target: "_blank", rel: "noopener" }, [g.name]) : g.name;
  return el("tr", {}, [el("td", {}, [name]), el("td", {}, [g.city ? `${g.country}, ${g.city}` : g.country]), el("td", {}, [(g.discipline ?? []).join(", ")])]);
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
  const thCountry = head("country", "Place");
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
  // The filters are toggle chips in the bottom dock, as the filter of Fitness (C41). A press changes the table in place and does not scroll (C19).
  const chips = el("div", { class: "chips toggles", role: "group", "aria-label": "Gym filters" }, disciplinesOf(gyms).map((d) =>
    toggleChip(d, { "data-discipline": d }, (on) => {
      if (on) checked.push(d); else checked.splice(checked.indexOf(d), 1);
      update();
    })));
  const parts: El[] = [el("h2", {}, ["Gyms"])];
  if (readVisited) {
    const note = el("p", { class: "muted", role: "status" });
    const chip = toggleChip("Visited gyms", { "data-filter": "visited", disabled: "" }, (on) => { visitedOn = on; update(); });
    readVisited().then(
      (slugs) => { visited = visitedSlugs(slugs); chip.disabled = false; },
      (e) => { console.error("Reading the visited gyms failed:", e); note.textContent = "Your visited gyms could not be read."; parts[0].after(note); },
    );
    chips.append(chip);
  }
  const table = el("table", { class: "gyms" }, [
    el("thead", {}, [el("tr", {}, [thName, thCountry, el("th", { scope: "col" }, ["Disciplines"])])]),
    tbody,
  ]);
  update();
  parts.push(el("div", { class: "scroll" }, [table]), el("div", { class: "dock gym-dock" }, [chips]));
  return parts;
}
