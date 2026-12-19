// The Profile and Setup views (scenarios/basecamp.md, B1-B12). Pure DOM functions: the record comes in as an argument.
export interface HealthItem { id: string; name: string; start: string; end?: string; treatment: string; current_state: string; next_step: string }
export interface Location { id: string; name: string; activities: string[]; equipment?: string[]; walls?: string[]; gym?: string }
export interface Basecamp {
  profile: { birth_date: string; health?: HealthItem[] };
  setup: { base_location_id: string; locations: Location[] };
}

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ym = (s: string) => ({ y: s.slice(0, 4), m: MONTHS[parseInt(s.slice(5, 7), 10) - 1] });

// Today as YYYY-MM-DD. The check sets the date with ?today=YYYY-MM-DD (the test hook of B2).
export function today(): string {
  const t = new URLSearchParams(location.search).get("today");
  if (t && /^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// B2: whole years on the given date.
export function age(birth: string, now: string): number {
  const b = birth.split("-").map(Number), n = now.split("-").map(Number);
  let a = n[0] - b[0];
  if (n[1] < b[1] || (n[1] === b[1] && n[2] < b[2])) a--;
  return a;
}

// B4-B6: the period text of a health item.
export function period(h: { start: string; end?: string }): string {
  const s = ym(h.start);
  if (!h.end) return `Since ${s.m} ${s.y} · active`;
  if (h.end === h.start) return `${s.m} ${s.y}`;
  const e = ym(h.end);
  return s.y === e.y ? `${s.m} – ${e.m} ${e.y}` : `${s.m} ${s.y} – ${e.m} ${e.y}`;
}

function line(label: string, text: string): El {
  return el("p", {}, [el("span", { class: "label" }, [label + ":"]), " " + text]);
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// B2, B3: the age and the health timeline, newest start first.
export function renderProfile(b: Basecamp, now: string = today()): El[] {
  const out: El[] = [el("dl", { class: "facts" }, [el("dt", {}, ["Age"]), el("dd", {}, [String(age(b.profile.birth_date, now))])])];
  const health = [...(b.profile.health ?? [])].sort((x, y) => (x.start < y.start ? 1 : x.start > y.start ? -1 : 0));
  if (health.length) {
    out.push(el("h2", {}, ["Health"]));
    out.push(el("ol", { class: "timeline" }, health.map((h) => el("li", {}, [
      el("p", { class: "event" }, [`${period(h)} · ${h.name}`]),
      line("Treatment", h.treatment),
      line("Current state", h.current_state),
      line("Next step", h.next_step),
    ]))));
  }
  return out;
}

// B9-B11: each location; empty parts stay out; the base location carries a mark.
export function renderSetup(b: Basecamp): El[] {
  return [el("ul", { class: "setup" }, b.setup.locations.map((l) => {
    const kids: El[] = [el("b", {}, [l.name])];
    if (l.id === b.setup.base_location_id) kids.push(el("span", { class: "mark" }, ["Base location"]));
    kids.push(line("Activities", l.activities.map(cap).join(", ")));
    if (l.equipment?.length) {
      kids.push(el("p", {}, [el("span", { class: "label" }, ["Equipment:"])]));
      kids.push(el("ul", { class: "equipment" }, l.equipment.map((n) => el("li", {}, [n]))));
    }
    if (l.walls?.length) kids.push(line("Walls", l.walls.join(", ")));
    return el("li", {}, kids);
  }))];
}

// B8: a climber without a record.
export function renderNoRecord(): El {
  return el("p", { class: "empty" }, ["No Basecamp data yet."]);
}
