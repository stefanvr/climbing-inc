// The types of the Basecamp record (data/maintained/basecamp.json). Domain module: no DOM.
export interface HealthItem { id: string; name: string; start: string; end?: string; treatment: string; current_state: string; next_step: string }
export interface Location { id: string; name: string; activities: string[]; equipment?: string[]; walls?: string[]; gym?: string }
export interface Basecamp {
  profile: { birth_date: string; health?: HealthItem[] };
  setup: { base_location_id: string; locations: Location[] };
}
