// The reads of Progress (scenarios/analyse.md, AN39): the plan record plans/{uid} and the day records climbers/{uid}/days/{date} of the chosen period, read-only. The
// security rules let the owner read both, so Progress needs no rule and no index. A read asks the server: a cached read would answer with
// "no record" without a network, and Progress would then show a share too low. The measures of the trends (AN52) come the same way.
import { collection, doc, documentId, getDocFromServer, getDocsFromServer, orderBy, query, where, type Firestore } from "firebase/firestore";
import type { ProgressStore } from "./progress";
import type { StoredDay } from "./today-log";

export function progressStore(db: Firestore, uid: string): ProgressStore {
  return {
    async plan() {
      const snap = await getDocFromServer(doc(db, "plans", uid));
      return snap.exists() ? (snap.data() as unknown) : null;
    },
    // One query for the range of the dates asked: the cost is the days that exist, not one read for each date of a year. A day outside the
    // list stays out; a missing day is null. The security rules let the owner read the collection, so the query needs no rule and no index.
    async days(dates) {
      if (!dates.length) return [];
      const sorted = [...dates].sort();
      const snap = await getDocsFromServer(query(collection(db, "climbers", uid, "days"), where(documentId(), ">=", sorted[0]), where(documentId(), "<=", sorted[sorted.length - 1])));
      const by = new Map(snap.docs.map((d) => [d.id, d.data() as StoredDay]));
      return dates.map((date) => by.get(date) ?? null);
    },
    // AN52: the measures with a date from `from` to `to`, both included, oldest first; null leaves that end open. The range is on the field `date`
    // (equal to the document id), so the query needs no index. The cost is the measures that exist in the range.
    async measures(from, to) {
      const bounds = [...(from === null ? [] : [where("date", ">=", from)]), ...(to === null ? [] : [where("date", "<=", to)])];
      const snap = await getDocsFromServer(query(collection(db, "climbers", uid, "measures"), ...bounds, orderBy("date")));
      return snap.docs.map((d) => d.data() as unknown);
    },
  };
}
