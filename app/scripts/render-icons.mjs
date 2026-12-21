// Renders design/app-icon.svg (repo root) into the PNG icons in app/public/.
// Run from app/ in the firebase-web devshell (direnv loads it): node scripts/render-icons.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");

const APP = new URL("..", import.meta.url).pathname;
const svg = readFileSync(new URL("../../design/app-icon.svg", import.meta.url), "utf8");
const OUT = { "public/icon-192.png": 192, "public/icon-512.png": 512, "public/favicon-32.png": 32, "public/favicon-48.png": 48 };

const browser = await chromium.launch();
for (const [file, size] of Object.entries(OUT)) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0"><img width="${size}" height="${size}" src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}">`);
  await page.locator("img").evaluate((i) => i.decode());
  await page.screenshot({ path: APP + file, omitBackground: true });
  await page.close();
  console.log(`wrote ${file} (${size} x ${size})`);
}
await browser.close();
