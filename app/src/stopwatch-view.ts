// The dock and the dialog of the stopwatch (concept/04-track/index.md, Stopwatch). They render the model of stopwatch.ts and wire the
// events. The clipboard and the screen wake lock are the platform edges: a failure shows "<n> s (copy failed)", and a browser without
// a wake lock runs without it. The stopwatch writes nothing to the database.
import { COPIED_MS, copiedLine, copyText, createStopwatch, type Stopwatch } from "./stopwatch";

function el(tag: string, attrs: Record<string, string> = {}, kids: (HTMLElement | string)[] = []): HTMLElement {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

export interface StopwatchDock {
  show(on: boolean): void; // the dock shows on Today and Measure only; hiding it drops an open dialog without a result
}

// The clipboard: the Clipboard API, then a copy command on a hidden field. false when both fail.
async function copyToClipboard(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through to the copy command */ }
  const field = el("textarea", { readonly: "", "aria-hidden": "true" }) as HTMLTextAreaElement;
  field.value = text;
  field.style.cssText = "position:fixed;opacity:0;left:-9999px";
  document.body.append(field);
  try { field.select(); return document.execCommand("copy"); } catch { return false; } finally { field.remove(); }
}

// The screen wake lock: held while the stopwatch runs. A browser without it, or a refusal, changes nothing. The browser drops the lock
// when the tab hides, so a tab that shows again while the lock is wanted requests it again.
function wakeLock(): { hold(): void; release(): void } {
  let sentinel: { release(): Promise<void> } | null = null;
  let wanted = false;
  const drop = (s: { release(): Promise<void> } | null): void => { try { s?.release().catch(() => {}); } catch { /* already released */ } };
  const request = (): void => {
    try {
      const api = (navigator as unknown as { wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock;
      api?.request("screen").then((s) => { if (wanted && !sentinel) sentinel = s; else drop(s); }, () => {});
    } catch { /* no wake lock */ }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !wanted) return;
    drop(sentinel); sentinel = null; // the browser released it at the hide
    request();
  });
  return {
    hold() { wanted = true; request(); },
    release() { wanted = false; drop(sentinel); sentinel = null; },
  };
}

export function mountStopwatch(clock: () => number = Date.now): StopwatchDock {
  const sw: Stopwatch = createStopwatch(clock);
  const wake = wakeLock();
  let ticker: number | undefined;
  let clearLine: number | undefined;

  const open = el("button", { type: "button" }, ["Stopwatch"]);
  const line = el("span", { id: "sw-copied", role: "status", "aria-live": "polite" });
  const dock = el("div", { class: "dock", hidden: "" }, [el("div", { class: "dock-bar" }, [open, line])]);

  const digits = el("div", { class: "sw-digits num", "aria-live": "off" }, ["0:00"]);
  const secs = el("p", { class: "sw-secs" }, ["0 s"]);
  const start = el("button", { type: "button" }, ["Start"]);
  const stopBtn = el("button", { type: "button" }, ["Stop"]);
  const minus = el("button", { type: "button", class: "ghost" }, ["\u22121 s"]);
  const close = el("button", { type: "button", class: "ghost" }, ["Close"]);
  const dialog = el("dialog", { id: "sw", "aria-labelledby": "sw-title" }, [
    el("h2", { id: "sw-title" }, ["Stopwatch"]), digits, secs,
    el("div", { class: "sw-btns" }, [start, stopBtn, minus]),
    el("p", { class: "sw-hint" }, ["Starts after 5 seconds. Close copies the seconds."]),
    el("div", { class: "sw-foot" }, [close]),
  ]) as HTMLDialogElement;

  const paint = (): void => {
    const v = sw.view();
    digits.textContent = v.digits;
    digits.classList.toggle("lead", v.lead);
    secs.textContent = v.secsText;
    start.textContent = v.startLabel;
    start.hidden = !v.showStart;
    stopBtn.hidden = !v.showStop;
    (stopBtn as HTMLButtonElement).disabled = v.stopDisabled;
    minus.hidden = !v.showMinus;
    (minus as HTMLButtonElement).disabled = v.minusDisabled;
  };
  const tick = (): void => { paint(); if (sw.view().phase !== "running") stopTicking(); };
  const stopTicking = (): void => { window.clearInterval(ticker); ticker = undefined; };
  const keepFocus = (to: HTMLElement): void => { if (to.hidden || (to as HTMLButtonElement).disabled) close.focus(); else to.focus(); };

  start.addEventListener("click", () => {
    sw.start(); wake.hold(); paint();
    stopTicking(); ticker = window.setInterval(tick, 200);
    keepFocus(close);
  });
  stopBtn.addEventListener("click", () => { sw.stop(); stopTicking(); wake.release(); paint(); keepFocus(start); });
  minus.addEventListener("click", () => { sw.minusOne(); paint(); });

  const finish = async (): Promise<void> => {
    const result = sw.close();
    stopTicking(); wake.release();
    if (dialog.open) dialog.close();
    window.clearTimeout(clearLine);
    if (result === null) { line.textContent = ""; return; }
    const ok = await copyToClipboard(copyText(result));
    line.textContent = copiedLine(result, ok);
    clearLine = window.setTimeout(() => { line.textContent = ""; }, COPIED_MS);
  };
  close.addEventListener("click", () => { void finish(); });
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); void finish(); }); // Esc closes the same way

  open.addEventListener("click", () => {
    sw.reset(); paint();
    dialog.showModal();
  });

  // The nodes enter the page when the dock shows for the first time: the signed-out screens hold no button of the stopwatch.
  let mounted = false;
  let shown = false;
  return {
    show(on) {
      if (on && !mounted) { document.body.append(dock, dialog); mounted = true; }
      dock.hidden = !on;
      // The dock of helpers shares the class has-dock (helpers-view.ts): each dock changes it only for its own show and hide.
      if (on) document.body.classList.add("has-dock");
      else if (shown) document.body.classList.remove("has-dock");
      shown = on;
      if (!on) { window.clearTimeout(clearLine); line.textContent = ""; } // a pending "Copied" line does not outlive the hide
      if (!on && dialog.open) { sw.reset(); stopTicking(); wake.release(); dialog.close(); }
    },
  };
}
