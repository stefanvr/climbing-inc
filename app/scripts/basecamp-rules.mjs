// B13 to B17 (scenarios/basecamp.md): the rules for data/maintained/basecamp.json against the gym list.
// Returns the list of problems; an empty list means the data is valid.
export const ACTIVITIES = ["climbing", "fitness"];
const isText = (v) => typeof v === "string" && v.trim() !== "";

export function validateBasecamp(basecamp, gyms) {
  const problems = [];
  const slugs = new Set(gyms.map((g) => g.slug));
  const ids = (name, list) => {
    const seen = new Set();
    list.forEach((r, i) => {
      if (!isText(r.id)) problems.push(`${name} #${i + 1}: id is required`);
      else if (seen.has(r.id)) problems.push(`${name}: repeated id "${r.id}"`);
      else seen.add(r.id);
    });
    return seen;
  };
  const health = basecamp.profile?.health ?? [];
  const locations = basecamp.setup?.locations ?? [];
  ids("health item", health);
  const locationIds = ids("location", locations);

  const gymSeen = new Set();
  for (const l of locations) {
    const at = `location ${l.id ?? "?"}`;
    const activities = Array.isArray(l.activities) ? l.activities : [];
    if (activities.length === 0) problems.push(`${at}: no activity`);
    for (const a of activities) if (!ACTIVITIES.includes(a)) problems.push(`${at}: activity "${a}" is not in the concept`);
    const hasGym = l.gym !== undefined && l.gym !== null && l.gym !== "";
    if (activities.includes("climbing") && !hasGym) problems.push(`${at}: a climbing location needs a gym; without a gym its only activity is fitness`);
    if (hasGym) {
      if (!slugs.has(l.gym)) problems.push(`${at}: gym "${l.gym}" is no slug of the gym list`);
      if (gymSeen.has(l.gym)) problems.push(`${at}: repeated gym slug "${l.gym}"`);
      gymSeen.add(l.gym);
    }
  }

  const baseId = basecamp.setup?.base_location_id;
  if (!locationIds.has(baseId)) problems.push(`base location "${baseId}" refers to no location`);
  else {
    const base = locations.find((l) => l.id === baseId);
    if (!(base.activities ?? []).includes("climbing")) problems.push(`base location "${baseId}" has no climbing activity`);
    if (!base.gym) problems.push(`base location "${baseId}" has no gym`);
  }
  return problems;
}
