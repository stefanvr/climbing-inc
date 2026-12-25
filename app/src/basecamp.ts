// The types of the Basecamp record (data/maintained/basecamp.json). Domain module: no DOM.
export interface HealthItem { id: string; name: string; start: string; end?: string; treatment: string; current_state: string; next_step: string }
export interface Location { id: string; name: string; activities: string[]; equipment?: string[]; walls?: string[]; gym?: string }
export interface Basecamp {
  profile: { birth_date: string; health?: HealthItem[] };
  setup: { base_location_id: string; locations: Location[] };
}

// B2: a clock value as the local date YYYY-MM-DD.
export const dayKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// B2: today as YYYY-MM-DD. The clock is an input. A valid date of the test hook (?today=YYYY-MM-DD) wins over the clock.
export const todayOf = (hook: string | null, clock: Date): string => (hook && /^\d{4}-\d{2}-\d{2}$/.test(hook) ? hook : dayKey(clock));

// B3: the health items, newest start first. Items with the same start keep their order. The input stays as it is.
export const newestFirst = (health: HealthItem[] | undefined): HealthItem[] => [...(health ?? [])].sort((x, y) => (x.start < y.start ? 1 : x.start > y.start ? -1 : 0));

// B24: the location that carries the mark "Base location".
export const isBaseLocation = (b: Basecamp, l: Location): boolean => l.id === b.setup.base_location_id;
