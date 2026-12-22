// The type of a gym of the Gym list. Domain module: no DOM.
export interface Gym { slug: string; name: string; country: string; city?: string; lat?: number; lon?: number; discipline?: string[]; hasOutdoorWall?: boolean; website?: string; slug8a?: string }

// The visited gyms of the climber (C38): the gym slugs of the stored sessions and of the stored routes, each slug once.
// PROVISIONAL: "visited" is read as the glossary reads it (Visited gyms: sessions and logged routes); a gym list of the climber is not stored.
export const visitedSlugs = (...lists: string[][]): string[] => [...new Set(lists.flat())];
