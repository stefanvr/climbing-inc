// Loads a domain module of app/src (TypeScript) for a script: builds it with Vite as an ES module in a temporary folder and imports it. The app code
// has extensionless imports, so Node cannot load it directly. The checks use the same way.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";

const SRC = fileURLToPath(new URL("../src/", import.meta.url));

export async function loadDomain(file) {
  const out = mkdtempSync(join(tmpdir(), "domain-"));
  await build({ configFile: false, logLevel: "silent", build: { outDir: out, emptyOutDir: true, minify: false, lib: { entry: join(SRC, file), formats: ["es"], fileName: "m" } } });
  return import(pathToFileURL(join(out, "m.js")).href);
}
