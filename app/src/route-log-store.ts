// The route records in Cloud Firestore (concept/04-track/routes.md, Route record): climbers/{uid}/routes/{id}, and the gym route
// lists that give the wall chips: climbers/{uid}/gymRouteLists/{gym}. The order of saves and reads of one date is
// orderedRouteStore (route-log.ts). A read asks the server: without a network a cached read would answer "no routes", and the
// view would show an empty day. A save, a change and a delete are transactions: without a server they reject and write nothing
// later (a plain delete would wait in a queue and land later).
import { collection, doc, getDocFromServer, getDocsFromServer, query, runTransaction, where, type Firestore } from "firebase/firestore";
import { orderedRouteStore, type RouteStore, type StoredRoute } from "./route-log";
import { unlinkRoute } from "./training-notes";

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

export function routeStore(db: Firestore, uid: string): RouteStore {
  const col = collection(db, "climbers", uid, "routes");
  const ref = (id: string) => doc(col, id);
  // The gyms of the stored routes: one read answers it for the whole run of the app; a good add adds its gym. A failed read is
  // not kept, so that the next form asks again.
  let gyms: Promise<string[]> | null = null;
  return orderedRouteStore({
    async read(date) {
      const snap = await getDocsFromServer(query(col, where("date", "==", date)));
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as unknown }));
    },
    // R8: the transaction reads the id that it wants, and takes the next number while that id exists. A second device that
    // took the same id first makes the commit fail, and the transaction runs again with the new state.
    async add(date, hint, build) {
      const rec = await runTransaction(db, async (tx): Promise<StoredRoute> => {
        for (let n = Math.max(1, hint); n < hint + 1000; n++) {
          const id = `${date}-app-${n}`;
          if ((await tx.get(ref(id))).exists()) continue;
          const r = build(id);
          tx.set(ref(id), r);
          return r;
        }
        throw new Error("No free route number.");
      }, { maxAttempts: 3 });
      const slug = rec.gym_slug;
      if (gyms && slug) gyms = gyms.then((l) => (l.includes(slug) ? l : [...l, slug]), () => [slug]);
      return rec;
    },
    // R12: the change applies to the document that the transaction reads, so a value that another device saved stays.
    async change(date, id, apply) {
      return runTransaction(db, async (tx): Promise<StoredRoute> => {
        const snap = await tx.get(ref(id));
        if (!snap.exists()) throw Object.assign(new Error(`The route ${id} no longer exists.`), { code: "route-gone" });
        const r = apply(snap.data());
        tx.set(ref(id), r);
        return r;
      }, { maxAttempts: 3 });
    },
    // N17: the delete of a route takes the route out of each training note of its date that links it, in the same transaction; a
    // note with no route and no text goes. A transaction cannot run a query, so the notes of the date come from a read before it,
    // and the transaction reads each of them again. A note that another device added in between keeps the dead route id, and the
    // next change of that note drops it.
    async remove(date, id) {
      const notes = collection(db, "climbers", uid, "notes");
      const linked = (await getDocsFromServer(query(notes, where("date", "==", date)))).docs
        .filter((d) => { const r = (d.data() as { routes?: unknown }).routes; return Array.isArray(r) && r.includes(id); }).map((d) => d.id);
      await runTransaction(db, async (tx) => {
        await tx.get(ref(id)); // the read makes the transaction need a server
        const writes: (() => void)[] = [];
        for (const nid of linked) {
          const snap = await tx.get(doc(notes, nid));
          if (!snap.exists()) continue;
          const u = unlinkRoute(snap.data(), id, nid);
          if (u.kind === "delete") writes.push(() => tx.delete(doc(notes, nid)));
          else if (u.kind === "set") writes.push(() => tx.set(doc(notes, nid), u.rec));
        }
        tx.delete(ref(id));
        for (const w of writes) w();
      }, { maxAttempts: 3 });
    },
    // I-import: the day import writes the record under its own id. The transaction reads the document first, so that it needs a server.
    async put(_date, rec) {
      await runTransaction(db, async (tx) => { await tx.get(ref(rec.id)); tx.set(ref(rec.id), rec); }, { maxAttempts: 3 });
    },
    // R4: the walls of the gym route list of the gym: each once, trimmed, in name order.
    async walls(slug) {
      const snap = await getDocFromServer(doc(db, "climbers", uid, "gymRouteLists", slug));
      const rows = snap.exists() && Array.isArray(snap.data().gym_routes) ? (snap.data().gym_routes as unknown[]) : [];
      const walls = new Set<string>();
      for (const r of rows) {
        const w = typeof r === "object" && r !== null ? (r as { wall?: unknown }).wall : null;
        if (typeof w === "string" && w.trim() !== "") walls.add(w.trim());
      }
      return [...walls].sort((a, b) => collator.compare(a, b));
    },
    gyms() {
      gyms ??= getDocsFromServer(col).then(
        (snap) => [...new Set(snap.docs.map((d) => d.data().gym_slug).filter((s): s is string => typeof s === "string"))],
        (e) => { gyms = null; throw e; },
      );
      return gyms;
    },
  });
}
