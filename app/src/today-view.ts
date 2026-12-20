// The Today view (scenarios/track.md, T1 to T16): the planned work of one date, read-only. Pure DOM functions: the plan
// record and the Catalog come in as arguments. The date bar changes the date in place, so the pressed button keeps the
// keyboard focus. `onDate` tells the caller which date the climber browsed to, so that a render that comes from another
// read can show the same date (main.ts).
import type { FitnessCatalog } from "./catalog-view";
import { addDays, fullDayLabel } from "./plan-logic";
import type { Plan } from "./plan-view";
import { plannedWork, type TodayPlan, type TodayRow } from "./today";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

export interface TodayOptions {
  plan: Plan & TodayPlan;
  cat: FitnessCatalog;
  date: string; // the date to show
  now: string; // the current date (YYYY-MM-DD)
  onDate: (date: string) => void;
}

// T11: a climber without a plan record, or with a record that lacks Schedule, Program or Planning.
export function renderNoToday(): El {
  return el("p", { class: "empty" }, ["No Plan data yet."]);
}

// A row is a list item that wraps: the name with a note under it, then the dose. A tick and value fields can join the
// row later, in front of the name and after the dose (T16).
function row(name: string, note: string | null, dose: string | null): El {
  return el("li", {}, [
    el("span", { class: "t-item" }, [el("span", { class: "t-name" }, [name]), ...(note ? [el("span", { class: "t-note" }, [note])] : [])]),
    ...(dose ? [el("span", { class: "t-dose" }, [dose])] : []),
  ]);
}

// T1 to T6, T12: the date bar and the three parts. The parts keep their nodes; a change of the date fills them again.
export function renderToday(o: TodayOptions): El[] {
  let date = o.date;
  const dateText = el("span", { class: "datetext" });
  const datepick = el("div", { class: "datepick" }, [dateText]);
  const button = (keep: string, text: string, label: string | null, cls: string, to: () => string): El => {
    const b = el("button", { type: "button", class: cls, "data-keep": keep, ...(label ? { "aria-label": label } : {}) }, [text]);
    b.addEventListener("click", () => { show(to()); o.onDate(date); });
    return b;
  };
  const bar = el("div", { class: "daynav t-nav" }, [
    button("prev", "‹", "Previous day", "arrow ghost", () => addDays(date, -1)),
    datepick,
    button("next", "›", "Next day", "arrow ghost", () => addDays(date, 1)),
    Object.assign(button("today", "Today", null, "ghost", () => o.now), { id: "t-today" }),
  ]);
  const part = (title: string, none: string | null) => {
    const list = el("ul", { class: "ticks" });
    const empty = el("p", { class: "empty" }, [none ?? ""]);
    return { h: el("h2", {}, [title]), list, empty, none };
  };
  const activity = part("Activity", null), habits = part("Habits", "No habits."), micro = part("Micro exercises", "No micro exercises.");
  const fill = (p: ReturnType<typeof part>, rows: El[]) => { p.list.replaceChildren(...rows); p.list.hidden = rows.length === 0; p.empty.hidden = rows.length > 0; };
  const rowsOf = (r: TodayRow[]) => r.map((x) => row(x.title, x.sideQuest, x.dose));
  function show(d: string): void {
    date = d;
    const w = plannedWork(o.plan, o.cat, d);
    dateText.textContent = fullDayLabel(d);
    if (d === o.now) datepick.setAttribute("aria-current", "date"); else datepick.removeAttribute("aria-current");
    fill(activity, [row(w.activity.label, w.activity.focus, null)]);
    fill(habits, rowsOf(w.habits));
    fill(micro, rowsOf(w.micro));
  }
  show(date);
  return [bar, ...[activity, habits, micro].flatMap((p) => [p.h, p.list, p.empty])];
}
