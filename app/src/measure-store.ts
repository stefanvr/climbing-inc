// The measures in Cloud Firestore (concept/04-track/measure.md, Measure record): climbers/{uid}/measures/{date}. The order of saves and
// reads of one date is orderedMeasureStore (measure.ts). A read asks the server: without a network a cached read would answer "no
// measure", and the form would show an empty day. A save is a transaction: without a server it rejects and writes nothing later (a
// plain write would wait in a queue and land later). The change applies to the record that the transaction reads, so a result that
// another device saved meanwhile stays.
import { collection, doc, getDocFromServer, getDocsFromServer, orderBy, query, runTransaction, type Firestore } from "firebase/firestore";
import { orderedMeasureStore, type MeasureStore, type StoredMeasure } from "./measure";

export function measureStore(db: Firestore, uid: string): MeasureStore {
  const col = collection(db, "climbers", uid, "measures");
  const ref = (date: string) => doc(col, date);
  return orderedMeasureStore({
    async read(date) {
      const snap = await getDocFromServer(ref(date));
      return snap.exists() ? snap.data() : null;
    },
    // M13: the history is a query on `date`, newest first.
    async list() {
      const snap = await getDocsFromServer(query(col, orderBy("date", "desc")));
      return snap.docs.map((d) => d.data() as unknown);
    },
    async save(date, apply) {
      return runTransaction(db, async (tx): Promise<StoredMeasure> => {
        const snap = await tx.get(ref(date)); // the read makes the transaction need a server: it rejects offline and queues nothing
        const rec = apply(snap.exists() ? snap.data() : null);
        tx.set(ref(date), rec);
        return rec;
      }, { maxAttempts: 3 });
    },
  });
}
