// The day record in Cloud Firestore (concept/04-track/today.md, Day record): climbers/{uid}/days/{date}.
// The order of saves and reads of one date is orderedStore (today-log.ts). A read asks the server: without a network a cached read would answer "no record", and the view would then
// show an empty day that a save could overwrite. A save is a transaction, as the gym route import is: without a
// server it rejects and writes nothing later. It writes only the item that the climber touched.
import { FieldPath, deleteField, doc, getDocFromServer, runTransaction, type Firestore } from "firebase/firestore";
import { orderedStore, type DayStore, type ItemChange, type StoredDay, type StoredItem } from "./today-log";

export function dayStore(db: Firestore, uid: string): DayStore {
  const ref = (date: string) => doc(db, "climbers", uid, "days", date);
  return orderedStore({
    async read(date) {
      const snap = await getDocFromServer(ref(date));
      return snap.exists() ? (snap.data() as StoredDay) : null;
    },
    async save(date, key, change: ItemChange) {
      // The change applies to the item that the transaction reads, so a value that another device saved stays.
      return runTransaction(db, async (tx): Promise<StoredItem> => {
        const snap = await tx.get(ref(date));
        const item = change(snap.exists() ? (snap.data() as StoredDay).items?.[key] ?? null : null);
        // FieldPath keeps a key with a dot or another special character as one name.
        if (snap.exists()) tx.update(ref(date), new FieldPath("items", key), item);
        else tx.set(ref(date), { date, items: { [key]: item } });
        return item;
      }, { maxAttempts: 3 });
    },
    // The remove of an added item deletes the key from `items`. A day without a record has nothing to remove.
    async remove(date, key) {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref(date));
        if (snap.exists()) tx.update(ref(date), new FieldPath("items", key), deleteField());
      }, { maxAttempts: 3 });
    },
  });
}
