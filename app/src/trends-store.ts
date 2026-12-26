// The reads of Trends (scenarios/analyse.md, AN52): the plan record plans/{uid} and the measures climbers/{uid}/measures/{date} of the chosen
// period, read-only. The security rules let the owner read both, so Trends needs no rule and no index. A read asks the server: a cached read
// would answer with "no record" without a network, and Trends would then show empty charts.
import { collection, doc, getDocFromServer, getDocsFromServer, orderBy, query, where, type Firestore } from "firebase/firestore";
import type { TrendsStore } from "./trends";

export function trendsStore(db: Firestore, uid: string): TrendsStore {
  return {
    async plan() {
      const snap = await getDocFromServer(doc(db, "plans", uid));
      return snap.exists() ? (snap.data() as unknown) : null;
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
