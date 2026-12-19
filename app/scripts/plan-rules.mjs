// P8 and P9 (scenarios/plan.md): the rules for data/plan/plan.json.
// Returns the list of problems; an empty list means the data is valid.
const isText = (v) => typeof v === "string" && v.trim() !== "";

export function validatePlan(plan) {
  const problems = [];
  const s = plan?.strategy;
  if (!s || typeof s !== "object") return ["strategy is required"];
  const ids = (name, list) => {
    const seen = new Set();
    list.forEach((r, i) => {
      if (!isText(r?.id)) problems.push(`${name} #${i + 1}: id is required`);
      else if (seen.has(r.id)) problems.push(`${name}: repeated id "${r.id}"`);
      else seen.add(r.id);
    });
  };
  const texts = (name, list) => list.forEach((r, i) => { if (!isText(r?.text)) problems.push(`${name} #${i + 1}: text is required`); });

  if (!isText(s.theme)) problems.push("theme is required");
  const yp = s.year_plan ?? {};
  if (yp.year === undefined || yp.year === null || yp.year === "") problems.push("year is required");
  if (!isText(yp.year_goal)) problems.push("year goal is required");
  const quarters = Array.isArray(yp.quarter_goals) ? yp.quarter_goals : [];
  if (quarters.length === 0) problems.push("year plan needs at least one quarter");
  ids("quarter", quarters);
  quarters.forEach((q, i) => {
    const at = `quarter ${q?.id ?? `#${i + 1}`}`;
    if (!isText(q?.quarter)) problems.push(`${at}: label is required`);
    const goals = Array.isArray(q?.goals) ? q.goals : [];
    if (goals.length === 0) problems.push(`${at}: needs at least one goal`);
    ids(`${at} goal`, goals);
    texts(`${at} goal`, goals);
  });
  const rules = Array.isArray(s.how_it_works) ? s.how_it_works : [];
  if (rules.length === 0) problems.push("how it works needs at least one rule");
  ids("rule", rules);
  texts("rule", rules);
  return problems;
}
