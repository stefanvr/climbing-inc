// The dock of helpers and its three dialogs (concept/04-track/helpers.md, H1 to H3). It follows the pattern of the Stopwatch dock
// (stopwatch-view.ts): the element `.dock` fixed at the bottom, a modal dialog for each button. The content of a dialog comes from the
// caller: `build` makes it at each opening, and `refresh` makes it again while the dialog is open (a read of the page ended). The dock
// writes nothing to the database.
import { replaceKeepingFocus } from "./keep-focus";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

export type HelperId = "warmup" | "routes" | "cheat";

// Label, dialog title and id of each helper, in the order of the buttons. PROVISIONAL: the labels and the order (helpers.md, Dock).
const HELPERS: { id: HelperId; label: string }[] = [
  { id: "warmup", label: "Warm-up" },
  { id: "routes", label: "Available routes" },
  { id: "cheat", label: "Cheat sheet" },
];

export interface HelpersOptions {
  build(id: HelperId): El[]; // the content of a dialog; an empty list while the data loads
  opened?(id: HelperId): void; // a dialog is about to open, before its content is built
  closed?(id: HelperId): void; // a dialog closed, by Close, by Esc or by a change of view
}

export interface HelpersDock {
  show(view: string | null): void; // the view that shows the dock (Session, Training), or null: hidden; a change of view drops an open dialog
  refresh(): void; // builds the content of an open dialog again
}

export function mountHelpers(o: HelpersOptions): HelpersDock {
  const dock = el("div", { class: "dock", hidden: "" }, [el("div", { class: "dock-bar" })]);
  const dialogs = new Map<HelperId, { dialog: HTMLDialogElement; fill: () => void }>();

  for (const h of HELPERS) {
    const button = el("button", { type: "button" }, [h.label]);
    const body = el("div", { class: "helper-body" });
    const close = el("button", { type: "button", class: "ghost" }, ["Close"]);
    const dialog = el("dialog", { id: `helper-${h.id}`, class: "helper", "aria-labelledby": `helper-${h.id}-title` }, [
      el("h2", { id: `helper-${h.id}-title`, tabindex: "-1", autofocus: "" }, [h.label]), body, // the heading takes the focus, so the dialog opens at its top
      el("div", { class: "helper-foot" }, [close]),
    ]) as HTMLDialogElement;
    const fill = (): void => {
      const kids = o.build(h.id);
      replaceKeepingFocus(body, kids.length ? kids : [el("p", { class: "empty" }, ["Loading…"])]);
    };
    button.addEventListener("click", () => { o.opened?.(h.id); fill(); dialog.showModal(); });
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => o.closed?.(h.id)); // Close, Esc and a change of view all end here
    dialogs.set(h.id, { dialog, fill });
    dock.firstElementChild!.append(button);
  }

  // The nodes enter the page when the dock shows for the first time: the signed-out screens hold no button of the helpers.
  let mounted = false;
  let current: string | null = null;
  return {
    show(view) {
      if (view !== null && !mounted) { document.body.append(dock, ...[...dialogs.values()].map((d) => d.dialog)); mounted = true; }
      if (view !== current) for (const d of dialogs.values()) if (d.dialog.open) d.dialog.close();
      dock.hidden = view === null;
      if (view !== null) document.body.classList.add("has-dock");
      else if (current !== null) document.body.classList.remove("has-dock");
      current = view;
    },
    refresh() {
      for (const d of dialogs.values()) if (d.dialog.open) d.fill();
    },
  };
}
