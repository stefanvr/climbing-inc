// A28 (scenarios/app-shell.md): the app icons in the production build (dist/) show the designed icon.
// Needs `vite build` first. Reads PNG files with node only.
import { readFileSync, existsSync } from "node:fs";
import { inflateSync } from "node:zlib";

let failed = 0;
const check = (msg, fn) => {
  try { fn(); console.log(`PASS A28 ${msg}`); } catch (e) { failed++; console.log(`FAIL A28 ${msg}: ${e.message}`); }
};
const DIST = "dist/";

// Decode an 8-bit, non-interlaced PNG into { w, h, px(x, y) -> [r, g, b, a] }.
const decode = (file) => {
  const buf = readFileSync(file);
  if (buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") throw new Error(`${file} is not a PNG`);
  let o = 8, w = 0, h = 0, bd = 0, ct = 0, il = 0;
  const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), type = buf.toString("ascii", o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (type === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; il = d[12]; }
    if (type === "IDAT") idat.push(d);
    o += 12 + len;
  }
  if (bd !== 8 || il !== 0 || (ct !== 2 && ct !== 6)) throw new Error(`${file}: unsupported PNG format`);
  const bpp = ct === 6 ? 4 : 3, stride = w * bpp, raw = inflateSync(Buffer.concat(idat));
  const out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const x = raw[y * (stride + 1) + 1 + i];
      const a = i >= bpp ? out[y * stride + i - bpp] : 0;
      const b = y ? out[(y - 1) * stride + i] : 0;
      const c = y && i >= bpp ? out[(y - 1) * stride + i - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      out[y * stride + i] = (x + [0, a, b, (a + b) >> 1, pr][f]) & 255;
    }
  }
  const px = (x, y) => { const i = y * stride + x * bpp; return [out[i], out[i + 1], out[i + 2], bpp === 4 ? out[i + 3] : 255]; };
  return { w, h, px };
};

const near = (c, hex, tol = 6) => [1, 3, 5].every((k, i) => Math.abs(c[i] - parseInt(hex.slice(k, k + 2), 16)) <= tol);
const TEAL = "#41c7c7";
// The design: teal sky, a white range, the grey mark in the centre (x 171-341, y 236-406 of 512).
const looksLikeDesign = (img) => {
  const at = (fx, fy) => img.px(Math.min(img.w - 1, Math.round(fx * img.w)), Math.min(img.h - 1, Math.round(fy * img.h)));
  if (!near(at(0.02, 0.02), TEAL)) throw new Error(`top-left pixel is ${at(0.02, 0.02)}, not the teal sky ${TEAL}`);
  if (!near(at(0.5, 0.98), "#ffffff")) throw new Error("bottom-centre pixel is not the white mountain");
  let mark = 0;
  for (let fy = 0.47; fy <= 0.79; fy += 0.01)
    for (let fx = 0.34; fx <= 0.66; fx += 0.01) {
      const [r, g, b] = at(fx, fy);
      if (Math.abs(r - g) < 40 && Math.abs(g - b) < 40 && r < 200) mark++; // a dark grey pixel
    }
  if (mark < 20) throw new Error(`the centre holds no grey mark (${mark} grey samples)`);
};

const manifest = JSON.parse(readFileSync(`${DIST}manifest.webmanifest`, "utf8"));
for (const size of [192, 512]) {
  for (const purpose of ["any", "maskable"]) {
    check(`manifest lists ${size} PNG with purpose ${purpose}`, () => {
      const e = manifest.icons.find((i) => i.sizes === `${size}x${size}` && i.type === "image/png" && (i.purpose ?? "any").split(" ").includes(purpose));
      if (!e) throw new Error("no such entry");
    });
  }
  check(`icon-${size}.png is ${size} x ${size} and shows the designed icon`, () => {
    const img = decode(`${DIST}icon-${size}.png`);
    if (img.w !== size || img.h !== size) throw new Error(`size is ${img.w} x ${img.h}`);
    looksLikeDesign(img);
  });
}
const html = readFileSync(`${DIST}index.html`, "utf8");
const links = [...html.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]);
check('index.html links a PNG with rel="icon" that exists and shows the designed icon', () => {
  const icons = links.filter((l) => /rel="icon"/.test(l) && /type="image\/png"/.test(l));
  if (!icons.length) throw new Error('no <link rel="icon" type="image/png">');
  for (const l of icons) {
    const href = l.match(/href="([^"]+)"/)?.[1];
    if (!href || !existsSync(DIST + href.replace(/^\//, ""))) throw new Error(`${href} is missing in dist`);
    looksLikeDesign(decode(DIST + href.replace(/^\//, "")));
  }
});
check("index.html links no apple-touch-icon", () => {
  if (links.some((l) => /apple-touch-icon/.test(l))) throw new Error("apple-touch-icon is linked");
});
process.exit(failed ? 1 : 0);
