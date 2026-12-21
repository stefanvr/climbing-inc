// The types of the Catalog records (data/catalog/). Domain module: no DOM.
export interface Source { title: string; url?: string }
export interface Skill { id: string; title: string; type: string; level: string; description: string; look_at: string[]; common_errors: string[]; sources: Source[]; drills: string[] }
export interface Drill { id: string; title: string; short_description: string; complete_description: string[]; check: string }
export interface TrainingCatalog { skills: Skill[]; drills: Drill[] }
export interface Exercise { id: string; title: string; type: string; unit?: string | string[]; per_side?: string; draft?: boolean; how?: string; look_at?: string[]; common_errors?: string[]; stop?: string; suggested_dose?: string }
export interface SideQuestSet { id: string; title: string; form: string; steps?: string[]; levels?: Record<string, string[]> }
export interface FitnessCatalog { exercises: Exercise[]; side_quest_sets: SideQuestSet[] }
