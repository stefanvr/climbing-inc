// Routes: the hash names a view. Every group has views.
// Track > Training has the hash #training-log: #training is the Catalog view.
export interface View { id: string; label: string }
export interface Group { id: string; label: string; views: View[] }

export const GROUPS: Group[] = [
  { id: "basecamp", label: "Basecamp", views: [{ id: "profile", label: "Profile" }, { id: "setup", label: "Setup" }] },
  { id: "plan", label: "Plan", views: [{ id: "strategy", label: "Strategy" }, { id: "program", label: "Program" }, { id: "schedule", label: "Schedule" }, { id: "planning", label: "Planning" }, { id: "progress", label: "Progress" }] },
  { id: "track", label: "Track", views: [{ id: "measure", label: "Measure" }, { id: "today", label: "Today" }, { id: "session", label: "Session" }, { id: "training-log", label: "Training" }] },
  { id: "analyse", label: "Analyse", views: [{ id: "stats", label: "Stats" }, { id: "effort", label: "Effort" }, { id: "trends", label: "Trends" }] },
  { id: "catalog", label: "Catalog", views: [{ id: "training", label: "Training" }, { id: "fitness", label: "Fitness" }, { id: "location", label: "Location" }] },
];
const ROUTES = GROUPS.flatMap((g) => g.views.map((v) => v.id));

export function groupOf(route: string): Group {
  return GROUPS.find((g) => g.id === route || g.views.some((v) => v.id === route)) ?? GROUPS[0];
}

export function routeFromHash(hash: string): string {
  const r = hash.replace(/^#/, "");
  if (r === "plan") return "strategy"; // #plan keeps working
  if (r === "analyse") return "stats"; // #analyse keeps working
  if (r === "gyms") return "location"; // #gyms keeps working. PROVISIONAL: the hash #location and the alias #gyms are defaults of the director (concept/01-catalog.md).
  return ROUTES.includes(r) ? r : "today"; // an empty or unknown hash opens Today (A10)
}

// Today is the first view of Track; the other groups open on their first view.
export function firstRoute(g: Group): string {
  return g.id === "track" ? "today" : g.views[0].id;
}

export function viewLabel(route: string): string {
  return groupOf(route).views.find((v) => v.id === route)?.label ?? groupOf(route).label;
}

// True when the hash names a view (an alias counts). An empty or unknown hash opens the default view.
export function namesView(hash: string): boolean {
  const r = hash.replace(/^#/, "");
  return r === "plan" || r === "analyse" || r === "gyms" || ROUTES.includes(r);
}

// Catalog is public: signed out, its views open directly. The other groups need a sign-in.
export function isPublic(route: string): boolean {
  return groupOf(route).id === "catalog";
}
