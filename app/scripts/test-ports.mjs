// The emulator ports of every check run. The one source is firebase.test.json; `npm run dev` and the preview keep the
// ports of firebase.json (9099, 8080), so a preview and a check run side by side.
import { readFileSync } from "node:fs";

const config = JSON.parse(readFileSync(new URL("../firebase.test.json", import.meta.url), "utf8")).emulators;
export const testAuthHost = `${config.auth.host}:${config.auth.port}`;
export const testFirestoreHost = `${config.firestore.host}:${config.firestore.port}`;
export const testAuthPort = config.auth.port;
export const testFirestorePort = config.firestore.port;
