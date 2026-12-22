// The logged routes for Stats (scenarios/analyse.md, AN13): every route of the climber, across all dates, read-only:
// climbers/{uid}/routes. The security rules let the owner read the collection, so Stats needs no rule and no index. The read asks the
// server: without a network a cached read would answer with the routes that the device holds, and Stats would show too little.
import { collection, getDocsFromServer, type Firestore } from "firebase/firestore";
import type { StatsStore } from "./stats";

export function statsStore(db: Firestore, uid: string): StatsStore {
  return {
    async all() {
      const snap = await getDocsFromServer(collection(db, "climbers", uid, "routes"));
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as unknown }));
    },
  };
}
