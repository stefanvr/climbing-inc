// The reads of Stats (scenarios/analyse.md, AN13, AN27): every route of the climber, across all dates, climbers/{uid}/routes, and the plan
// record plans/{uid}, read-only. The security rules let the owner read both, so Stats needs no rule and no index. The read asks the
// server: without a network a cached read would answer with the routes that the device holds, and Stats would show too little.
import { collection, doc, getDocFromServer, getDocsFromServer, type Firestore } from "firebase/firestore";
import type { StatsStore } from "./stats";

export function statsStore(db: Firestore, uid: string): StatsStore {
  return {
    async all() {
      const snap = await getDocsFromServer(collection(db, "climbers", uid, "routes"));
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as unknown }));
    },
    // AN27: the plan record, for the test dates of Planning; null when the climber has none.
    async plan() {
      const snap = await getDocFromServer(doc(db, "plans", uid));
      return snap.exists() ? (snap.data() as unknown) : null;
    },
  };
}
