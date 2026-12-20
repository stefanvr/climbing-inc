// The order of the saves and reads of one date (concept/04-track/index.md, Common log rules), shared by the stores of Today
// and Session. The runs of one date go one after the other; a read of a date waits until the saves of that date have ended
// (good or failed). A read of a date without a run does not wait. The failure of a save whose view is gone waits for the
// next view. The wrapper belongs to the store of the signed-in user, so it outlives the view.
export interface OrderedRuns {
  after<T>(date: string, run: () => Promise<T>): Promise<T>;
  busy(date: string): boolean;
  reportFailure(date: string, error: unknown): void;
  onFailure(listener: (date: string, error: unknown) => boolean): () => void;
}

export function orderedRuns(): OrderedRuns {
  const tails = new Map<string, Promise<unknown>>();
  const after = <T>(date: string, run: () => Promise<T>): Promise<T> => {
    const p = (tails.get(date) ?? Promise.resolve()).then(run);
    const tail = p.then(() => undefined, () => undefined);
    tails.set(date, tail);
    tail.then(() => { if (tails.get(date) === tail) tails.delete(date); });
    return p;
  };
  const listeners = new Set<(date: string, error: unknown) => boolean>();
  const unseen: { date: string; error: unknown }[] = [];
  return {
    after,
    busy: (date) => tails.has(date),
    reportFailure(date, error) {
      for (const l of [...listeners]) if (l(date, error)) return;
      unseen.push({ date, error });
    },
    onFailure(listener) {
      listeners.add(listener);
      for (const f of unseen.splice(0)) if (!listener(f.date, f.error)) unseen.push(f);
      return () => { listeners.delete(listener); };
    },
  };
}
