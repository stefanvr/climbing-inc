// The session record in Cloud Firestore (concept/04-track/session.md, Session record): climbers/{uid}/sessions/{date}.
// The order of saves and reads of one date is orderedSessionStore (session.ts). A read asks the server: without a network a
// cached read would answer "no record", and the form would show the defaults, which a save could then use to overwrite a
// session that the app never read. A save is a transaction, as the day save is: without a server it rejects and writes
// nothing later. It replaces the session of the date as a whole.
import { collection, doc, getDocFromServer, getDocsFromServer, runTransaction, type Firestore } from "firebase/firestore";
import { orderedSessionStore, type SessionStore, type StoredSession } from "./session";

export function sessionStore(db: Firestore, uid: string): SessionStore {
  const ref = (date: string) => doc(db, "climbers", uid, "sessions", date);
  // The visited gyms are the gyms of the stored sessions. One read of the sessions answers it for the whole run of the app;
  // a good save adds its gym. A failed read is not kept, so that the next form asks again.
  let visited: Promise<string[]> | null = null;
  return orderedSessionStore({
    async read(date) {
      const snap = await getDocFromServer(ref(date));
      return snap.exists() ? snap.data() : null;
    },
    async save(date, session: StoredSession) {
      await runTransaction(db, async (tx) => {
        await tx.get(ref(date)); // the read makes the transaction need a server: it rejects offline and queues nothing
        tx.set(ref(date), session);
      }, { maxAttempts: 3 });
      const slug = session.gym_slug;
      if (visited && slug) visited = visited.then((l) => (l.includes(slug) ? l : [...l, slug]), () => [slug]);
    },
    visited() {
      visited ??= getDocsFromServer(collection(db, "climbers", uid, "sessions")).then(
        (snap) => [...new Set(snap.docs.map((d) => d.data().gym_slug).filter((s): s is string => typeof s === "string"))],
        (e) => { visited = null; throw e; },
      );
      return visited;
    },
  });
}
