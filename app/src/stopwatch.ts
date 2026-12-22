// The stopwatch of Track (concept/04-track/index.md, Stopwatch): a lead-in of 5 s, a count up, Stop, "−1 s" and the seconds that Close
// copies. A pure model with an injected clock: no DOM, no clipboard, no wake lock, no database. The dock and the dialog only render
// `view()` (stopwatch-view.ts).

export const LEAD_MS = 5000;
// PROVISIONAL: how long the dock shows the line after Close ("a few seconds" is not fixed): 6 s.
export const COPIED_MS = 6000;

export type Phase = "idle" | "running" | "stopped";

export interface StopwatchView {
  phase: Phase;
  lead: boolean; // the lead-in runs
  digits: string; // "5" to "1" in the lead-in, then m:ss
  secsText: string; // "Get ready" in the lead-in, then "<n> s"
  startLabel: "Start" | "Restart";
  showStart: boolean;
  showStop: boolean;
  stopDisabled: boolean;
  showMinus: boolean;
  minusDisabled: boolean;
}

export interface Stopwatch {
  start(): void; // Start and Restart: a new lead-in and a count from 0
  stop(): void; // freezes the time; does nothing in the lead-in
  minusOne(): void; // one second off a stopped time, not below 0
  close(): number | null; // the seconds to copy (a stopped time, or a running one after the lead-in, stopped first); null for nothing. The stopwatch is idle after it.
  reset(): void; // drops everything without a result
  view(): StopwatchView;
}

export const clockText = (secs: number): string => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

// The text that Close puts on the clipboard: the seconds only.
export const copyText = (secs: number): string => String(secs);

// The line in the dock after Close.
export const copiedLine = (secs: number, copied: boolean): string => (copied ? `Copied ${secs} s` : `${secs} s (copy failed)`);

export function createStopwatch(now: () => number): Stopwatch {
  let phase: Phase = "idle";
  let startedAt = 0;
  let frozen = 0; // the seconds of a stopped time
  const elapsed = (): number => Math.max(0, now() - startedAt);
  const live = (): number => (elapsed() < LEAD_MS ? 0 : Math.floor((elapsed() - LEAD_MS) / 1000));
  const inLead = (): boolean => phase === "running" && elapsed() < LEAD_MS;

  const stop = (): void => {
    if (phase !== "running" || inLead()) return;
    frozen = live();
    phase = "stopped";
  };
  return {
    start() { phase = "running"; startedAt = now(); frozen = 0; },
    stop,
    minusOne() { if (phase === "stopped" && frozen > 0) frozen--; },
    close() {
      stop();
      const result = phase === "stopped" ? frozen : null;
      phase = "idle"; frozen = 0;
      return result;
    },
    reset() { phase = "idle"; frozen = 0; },
    view() {
      const lead = inLead();
      const secs = phase === "running" ? live() : frozen;
      return {
        phase,
        lead,
        digits: lead ? String(5 - Math.floor(elapsed() / 1000)) : clockText(secs),
        secsText: lead ? "Get ready" : `${secs} s`,
        startLabel: phase === "stopped" ? "Restart" : "Start",
        showStart: phase !== "running",
        showStop: phase === "running",
        stopDisabled: phase !== "running" || lead,
        showMinus: phase === "stopped",
        minusDisabled: phase !== "stopped" || frozen <= 0,
      };
    },
  };
}
