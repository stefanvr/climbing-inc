// The type of a gym of the Gym list. Domain module: no DOM.
export interface Gym { slug: string; name: string; country: string; city?: string; lat?: number; lon?: number; discipline?: string[]; hasOutdoorWall?: boolean; website?: string; slug8a?: string }

// The visited gyms of the climber (C38): the gym slugs of the stored sessions and of the stored routes, each slug once.
// "Visited" is any stored session or route at the gym (decided by the user on 2026-12-22); a gym list of the climber is not stored.
export const visitedSlugs = (...lists: string[][]): string[] => [...new Set(lists.flat())];

export type SortKey = "name" | "country";
const collator = new Intl.Collator("en", { sensitivity: "base" });
const byName = (a: Gym, b: Gym): number => collator.compare(a.name, b.name);

// C18: the disciplines that occur in the data, in the order of their first appearance.
export function disciplinesOf(gyms: Gym[]): string[] {
  const seen: string[] = [];
  for (const g of gyms) for (const d of g.discipline ?? []) if (!seen.includes(d)) seen.push(d);
  return seen;
}

// C16 to C20, C38: filter first, then sort. With no discipline checked, every gym shows. `visited` is a list of slugs: only those
// gyms show. The sort is by name, or by country and then name; ascending, ignoring case.
export function visibleGyms(gyms: Gym[], key: SortKey, checked: string[], visited: string[] | null = null): Gym[] {
  let list = checked.length ? gyms.filter((g) => (g.discipline ?? []).some((d) => checked.includes(d))) : [...gyms];
  if (visited) list = list.filter((g) => visited.includes(g.slug));
  return list.sort(key === "country" ? (a, b) => collator.compare(a.country, b.country) || byName(a, b) : byName);
}
