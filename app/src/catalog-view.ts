// The Catalog views (scenarios/catalog.md). Pure DOM functions: the data comes in as arguments.
import { EXERCISE_TYPE_ORDER, SKILL_TYPE_ORDER, exercisesOfType, skillsByLevel, skillsOfType } from "./catalog";
import type { Drill, Exercise, FitnessCatalog, SideQuestSet, Skill, TrainingCatalog } from "./catalog";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}
const items = (list: string[]): El => el("ul", {}, list.map((t) => el("li", {}, [t])));
const line = (label: string, text: string, cls?: string): El => el("p", cls ? { class: cls } : {}, [el("span", { class: "label" }, [label + ":"]), " " + text]);
const byId = <T extends { id: string }>(list: T[]): Record<string, T> => Object.fromEntries(list.map((r) => [r.id, r]));

// Display labels of the concept (concept/01-catalog.md); the data holds lowercase ids.
const SKILL_TYPE: Record<string, string> = { feet: "FEET", body: "BODY", move: "MOVE", tactics: "TACTICS" };
// The label of a skill type on a chip of Training (Move, Body, Feet, Tactics); the Cheat sheet uses it for its headings.
export const skillTypeChip = (type: string): string => SKILL_TYPE[type][0] + SKILL_TYPE[type].slice(1).toLowerCase();
const LEVEL: Record<string, string> = { beginner: "Beginner · up to 5b", intermediate: "Intermediate · 5c–6b", advanced: "Advanced · 6b+" };
const EXERCISE_TYPE: Record<string, string> = { warmup: "Warm-up", core: "Core", mobility: "Mobility", strength: "Strength", balance: "Balance" };
const UNIT_CARD: Record<string, string> = { seconds: "Seconds", reps: "Reps", kg: "Kg", "mm-edge": "Edge mm" };
const SIDE_CARD: Record<string, string> = { leg: "per leg", hand: "per hand" };

function drillBlock(d: Drill): El {
  return el("details", { class: "dr" }, [
    el("summary", {}, [el("b", { class: "dr-title" }, [d.title]), el("span", { class: "dr-short" }, [d.short_description])]),
    el("div", { class: "dr-desc" }, [items(d.complete_description)]),
    el("div", { class: "dr-check" }, [el("span", { class: "label" }, ["Check:"]), " " + d.check]),
  ]);
}

function skillCard(skill: Skill, drills: Record<string, Drill>): El {
  return el("article", { class: "skill", id: "skill-" + skill.id }, [
    el("h2", {}, [skill.title]),
    el("p", { class: "meta" }, [el("span", { class: "type" }, [SKILL_TYPE[skill.type]]), " · ", el("span", { class: "level" }, [LEVEL[skill.level]])]),
    el("p", { class: "desc" }, [skill.description]),
    el("h3", {}, ["What to look at"]), items(skill.look_at),
    el("h3", {}, ["Common errors"]), items(skill.common_errors),
    el("h3", {}, ["Sources"]),
    el("ul", {}, skill.sources.map((src) => el("li", {}, [src.url ? el("a", { href: src.url, rel: "noopener" }, [src.title]) : src.title]))),
    el("h3", {}, ["Drills"]),
    el("div", { class: "drills" }, skill.drills.map((id) => drillBlock(drills[id]))),
  ]);
}

// A press jumps to a heading or card, just under the sticky top bar. Instant with reduced motion.
function jumpTo(target: El): void {
  const bar = document.querySelector("nav.top, header.top");
  const top = target.getBoundingClientRect().top + window.scrollY - (bar ? bar.getBoundingClientRect().bottom : 0);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: Math.max(0, top), behavior: reduce ? "instant" : "smooth" });
}

// The view title (h1) is the caller's. Skills sort by level; skills of one level keep the data order.
// The dock holds the single-choice chips Move, Body, Feet and Tactics (C40): Move is pressed at the start; one chip is always pressed; a press jumps to the top of the list.
export function renderTraining(catalog: TrainingCatalog): El[] {
  const drills = byId(catalog.drills);
  const sorted = skillsByLevel(catalog.skills);
  const cards = sorted.map((s) => skillCard(s, drills));
  const chips = el("div", { class: "chips types", role: "group", "aria-label": "Skill type" });
  const show = (type: string): void => {
    for (const b of chips.children) b.setAttribute("aria-pressed", String(b.getAttribute("data-type") === type));
    const ids = new Set(skillsOfType(sorted, type).map((s) => s.id));
    for (const c of cards) c.hidden = !ids.has(c.id.replace("skill-", ""));
  };
  for (const t of SKILL_TYPE_ORDER) {
    const b = el("button", { type: "button", class: "chip", "data-type": t, "aria-pressed": "false" }, [skillTypeChip(t)]);
    b.addEventListener("click", () => {
      show(t);
      const first = cards.find((c) => !c.hidden);
      if (first) jumpTo(first);
    });
    chips.append(b);
  }
  show(SKILL_TYPE_ORDER[0]);
  return [...cards, el("div", { class: "dock skill-dock" }, [chips])];
}

// The picture of a card: a wide button under the text. A click opens it at full size in a dialog; a click on it or Escape closes it (C32).
function pictureBlock(e: Exercise, url: string): El {
  const alt = e.picture!.alt;
  const full = el("img", { alt, src: url });
  const dialog = el("dialog", { class: "pic-full", "aria-label": alt }, [full]) as HTMLDialogElement;
  const button = el("button", { type: "button", class: "pic", "aria-label": "Open picture full size: " + alt }, [el("img", { alt, src: url })]);
  const close = (): void => dialog.close();
  dialog.addEventListener("click", close);
  dialog.addEventListener("close", () => { dialog.remove(); button.focus(); });
  button.addEventListener("click", () => { document.body.append(dialog); dialog.showModal(); });
  const kids: El[] = [button];
  if (e.picture!.caption) kids.push(el("figcaption", {}, [e.picture!.caption]));
  return el("figure", { class: "pic-fig" }, kids);
}

function exerciseCard(e: Exercise, pictureUrl: (id: string) => string): El {
  const meta: (El | string)[] = [EXERCISE_TYPE[e.type]];
  if (e.draft) meta.push(" · ", el("span", { class: "draft" }, ["Draft"]));
  const kids: (El | string)[] = [el("h3", {}, [e.title]), el("p", { class: "meta" }, meta)];
  if (e.suggested_dose) kids.push(line("Suggested dose", e.suggested_dose));
  // No unit: no line. It stands after the dose and before How (C7).
  const units = ([] as string[]).concat(e.unit ?? []);
  if (units.length) kids.push(line("Log unit", units.map((u) => UNIT_CARD[u]).join(", ") + (e.per_side ? " " + SIDE_CARD[e.per_side] : "")));
  if (e.how) kids.push(line("How", e.how));
  if (e.look_at?.length) kids.push(el("h4", {}, ["Look at"]), items(e.look_at));
  if (e.common_errors?.length) kids.push(el("h4", {}, ["Common errors"]), items(e.common_errors));
  if (e.stop) kids.push(line("Stop", e.stop));
  if (e.coaching_note) kids.push(line("Coaching note", e.coaching_note));
  if (e.safety_note) kids.push(line("Safety note", e.safety_note, "safety"));
  // Content gaps of a warm-up exercise (C29).
  if (e.content_gaps?.length) kids.push(el("div", { class: "gaps" }, [el("span", { class: "label" }, ["Content gaps"]), items(e.content_gaps)]));
  if (e.picture) kids.push(pictureBlock(e, pictureUrl(e.id)));
  return el("article", { class: "ex", id: "ex-" + e.id }, kids);
}

function sideQuestCard(sq: SideQuestSet, exercises: Record<string, Exercise>): El {
  const title = (id: string): string => exercises[id].title;
  const kids: El[] = [el("h3", {}, [sq.title])];
  if (sq.form === "set") {
    // A set: a plain list in data order, no step numbers and no arrows (C10).
    kids.push(items((sq.exercises ?? []).map(title)));
  } else {
    // A ladder: points on a line, all alike, because done and current steps are climber data.
    kids.push(el("ol", { class: "lsteps" }, (sq.steps ?? []).map((id) => el("li", {}, [title(id)]))));
  }
  return el("li", { class: "lcard" }, kids);
}

const defaultPictureUrl = (id: string): string => `pictures/${id}.webp`;

// The Fitness view (C6): intro, side quest cards, the cards of the chosen type, footer, and the dock with the exercise filter (C30, C37).
// The view brings its own h1, the hero title (C27). Nothing is saved: the chip state lives in this view only (C30). `pictureUrl` gives the file of a picture.
export function renderFitness(catalog: FitnessCatalog, pictureUrl: (id: string) => string = defaultPictureUrl): El[] {
  const exercises = byId(catalog.exercises);
  const howto = items(catalog.how_to_use);
  howto.className = "howto";
  const intro = el("header", { class: "intro" }, [
    el("h1", { class: "hero-title" }, [catalog.hero.title]),
    el("p", { class: "tagline" }, [catalog.hero.tagline]),
    howto,
  ]);
  const list = el("div", { class: "ex-list" });
  const entries = el("h2", {}, ["Exercise entries"]);
  // A press jumps to the heading of the cards, just under the sticky top bar; the focus stays on the chip. Instant with reduced motion.
  const jumpToEntries = (): void => jumpTo(entries);
  const chips = el("div", { class: "chips types", role: "group", "aria-label": "Exercise type" });
  const show = (type: string): void => {
    for (const b of chips.children) b.setAttribute("aria-pressed", String(b.getAttribute("data-type") === type));
    list.replaceChildren(...exercisesOfType(catalog, type).map((e) => exerciseCard(e, pictureUrl)));
  };
  for (const t of EXERCISE_TYPE_ORDER) {
    const b = el("button", { type: "button", class: "chip", "data-type": t, "aria-pressed": "false" }, [EXERCISE_TYPE[t]]);
    b.addEventListener("click", () => { show(t); jumpToEntries(); });
    chips.append(b);
  }
  show(EXERCISE_TYPE_ORDER[0]);
  return [
    intro,
    el("h2", {}, ["Progression sets and ladders"]),
    el("ul", { class: "lgrid" }, catalog.side_quest_sets.map((sq) => sideQuestCard(sq, exercises))),
    entries,
    list,
    el("p", { class: "foot" }, [catalog.footer]),
    el("div", { class: "dock types-dock" }, [chips]),
  ];
}
