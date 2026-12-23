// The training notes in Cloud Firestore (concept/04-track/training.md, Note record): climbers/{uid}/notes/{id}. The order of saves
// and reads of one date is orderedNoteStore (training-notes.ts). A read asks the server: without a network a cached read would
// answer "no notes", and the view would show an empty day. A save, a change and a delete are transactions: without a server they
// reject and write nothing later (a plain delete would wait in a queue and land later). The delete of a route (route-log-store.ts)
// unlinks the notes in its own transaction.
import { collection, doc, getDocsFromServer, query, runTransaction, where, type Firestore } from "firebase/firestore";
import { orderedNoteStore, type NoteStore, type StoredNote } from "./training-notes";

export function noteStore(db: Firestore, uid: string): NoteStore {
  const col = collection(db, "climbers", uid, "notes");
  const ref = (id: string) => doc(col, id);
  return orderedNoteStore({
    async read(date) {
      const snap = await getDocsFromServer(query(col, where("date", "==", date)));
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as unknown }));
    },
    // N15: the transaction reads the id that it wants, and takes the next number while that id exists. A second device that took the
    // same id first makes the commit fail, and the transaction runs again with the new state.
    async add(date, hint, build) {
      return runTransaction(db, async (tx): Promise<StoredNote> => {
        for (let n = Math.max(1, hint); n < hint + 1000; n++) {
          const id = `${date}-app-${n}`;
          if ((await tx.get(ref(id))).exists()) continue;
          const r = build(id);
          tx.set(ref(id), r);
          return r;
        }
        throw new Error("No free note number.");
      }, { maxAttempts: 3 });
    },
    // N5, N12: the change applies to the document that the transaction reads, so a value that another device saved stays.
    async change(date, id, apply) {
      return runTransaction(db, async (tx): Promise<StoredNote> => {
        const snap = await tx.get(ref(id));
        if (!snap.exists()) throw Object.assign(new Error(`The note ${id} no longer exists.`), { code: "note-gone" });
        const r = apply(snap.data());
        tx.set(ref(id), r);
        return r;
      }, { maxAttempts: 3 });
    },
    // N22: the merge of an automatic note reads the stored document in its transaction, so that two devices that import at the same time
    // lose no route. A missing document gives `null`.
    async merge(_date, id, apply) {
      return runTransaction(db, async (tx): Promise<StoredNote> => {
        const snap = await tx.get(ref(id));
        const r = apply(snap.exists() ? snap.data() : null);
        tx.set(ref(id), r);
        return r;
      }, { maxAttempts: 3 });
    },
    async remove(_date, id) {
      await runTransaction(db, async (tx) => {
        await tx.get(ref(id)); // the read makes the transaction need a server
        tx.delete(ref(id));
      }, { maxAttempts: 3 });
    },
  });
}
