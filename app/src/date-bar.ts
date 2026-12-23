// The date bar of Track (concept/04-track/index.md, Track date), shared by Today, Session, Training and Measure: the date as "Sun 20 Dec 2026"
// with the buttons "Previous day", "Next day" and "Today", and a date input over the date text (a press opens the native picker), and a live region that announces the new date. A press changes the
// bar in place, so the pressed button keeps the keyboard focus. `onStep` tells the view which date the climber chose.
import { addDays, fullDayLabel } from "./plan-logic";

export interface DateBar {
  bar: HTMLElement; // the bar; the view may set `dataset.log` on it
  live: HTMLElement; // the live region: it stays in the page next to the bar
  show(date: string): void; // shows another date in the bar, without a call of `onStep`
}

function el(tag: string, attrs: Record<string, string> = {}, kids: (HTMLElement | string)[] = []): HTMLElement {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

export function dateBar(o: { date: string; now: string; onStep: (date: string) => void }): DateBar {
  let date = o.date;
  const dateText = el("span", { class: "datetext" });
  const input = el("input", { type: "date", "aria-label": "Choose a date", "data-keep": "date" }) as HTMLInputElement;
  const datepick = el("div", { class: "datepick" }, [dateText, input]);
  const live = el("p", { class: "sr-only", role: "status" }); // announces the new date, empty at the start
  const show = (d: string): void => {
    date = d;
    dateText.textContent = fullDayLabel(d);
    input.value = d;
    if (d === o.now) datepick.setAttribute("aria-current", "date"); else datepick.removeAttribute("aria-current");
  };
  const go = (d: string): void => { show(d); live.textContent = fullDayLabel(d); o.onStep(d); };
  // A pick opens the native picker of the device (T52). An empty value, or a year before 1000 (a half-typed year), keeps the date: the input shows it again.
  input.addEventListener("change", () => { if (input.value && Number(input.value.split("-")[0]) >= 1000) go(input.value); else input.value = date; });
  const button = (keep: string, text: string, label: string | null, cls: string, to: () => string): HTMLElement => {
    const b = el("button", { type: "button", class: cls, "data-keep": keep, ...(label ? { "aria-label": label } : {}) }, [text]);
    b.addEventListener("click", () => go(to()));
    return b;
  };
  const bar = el("div", { class: "daynav t-nav" }, [
    button("prev", "‹", "Previous day", "arrow ghost", () => addDays(date, -1)),
    datepick,
    button("next", "›", "Next day", "arrow ghost", () => addDays(date, 1)),
    Object.assign(button("today", "Today", null, "ghost", () => o.now), { id: "t-today" }),
  ]);
  show(date);
  return { bar, live, show };
}
