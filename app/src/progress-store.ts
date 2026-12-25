// The reads of Progress (scenarios/analyse.md, AN39): the plan record plans/{uid} and the day records climbers/{uid}/days/{date}, read-only. The
// security rules let the owner read both, so Progress needs no rule and no index. A read asks the server: a cached read would answer with
// "no record" without a network, and Progress would then show a share too low.
import { doc, getDocFromServer, type Firestore } from "firebase/firestore";
import type { ProgressStore } from "./progress";
import type { StoredDay } from "./today-log";

export function progressStore(db: Firestore, uid: string): ProgressStore {
  return {
    async plan() {
      const snap = await getDocFromServer(doc(db, "plans", uid));
      return snap.exists() ? (snap.data() as unknown) : null;
    },
    async days(dates) {
      return Promise.all(dates.map(async (date) => {
        const snap = await getDocFromServer(doc(db, "climbers", uid, "days", date));
        return snap.exists() ? (snap.data() as StoredDay) : null;
      }));
    },
  };
}
