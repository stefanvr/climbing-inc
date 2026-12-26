// Drives L1-L21 (scenarios/style.md) in Chromium, in the light and the dark theme: the computed styles of the
// built app (signed out, `vite preview` of dist/) and of a fixture page with the elements that no view renders yet.
import { spawn } from "node:child_process";
import { previewPort } from "../scripts/ports.mjs";
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";

const PORT = previewPort(4175);
const URL_ = `http://127.0.0.1:${PORT}/`;
const DIST = `${process.env.CLIMBING_INC_DIST ? `${process.env.CLIMBING_INC_DIST}/` : new URL("../dist/", import.meta.url).pathname}assets/`;
const css = readdirSync(DIST).filter((f) => f.endsWith(".css")).map((f) => readFileSync(DIST + f, "utf8")).join("\n");
const fixture = readFileSync(new URL("./fixtures/style-fixture.html", import.meta.url), "utf8");

let failed = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { timeout: 8000 };

const preview = spawn("npx", ["vite", "preview", "--bypass-lock", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
const stop = () => preview.kill();
process.on("exit", stop);
for (let i = 0; i < 50; i++) {
  try { if ((await fetch(URL_)).ok) break; } catch {}
  await sleep(200);
}

const browser = await launchOffline(chromium);

for (const scheme of ["light", "dark"]) {
  const context = await browser.newContext({ colorScheme: scheme, viewport: { width: 390, height: 800 } });
  context.setDefaultTimeout(8000);
  const app = await context.newPage();
  const fx = await context.newPage();
  await fx.setContent(fixture);
  await fx.addStyleTag({ content: css });

  const check = async (id, msg, fn) => {
    try { await fn(); console.log(`PASS ${id} (${scheme}) ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} (${scheme}) ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
  };
  const open = async (hash) => {
    await app.goto(URL_ + hash);
    await app.reload();
    await app.getByRole("heading", { level: 1 }).first().waitFor(T);
  };
  // A token as the browser resolves it: "rgb(...)".
  const token = (p, name, prop = "backgroundColor") => p.evaluate(([n, pr]) => { const d = document.createElement("div"); d.style[pr] = `var(${n})`; document.body.append(d); const c = getComputedStyle(d)[pr]; d.remove(); return c; }, [name, prop]);
  const cs = (p, sel, props) => p.evaluate(([s, ps]) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return Object.fromEntries(ps.map((x) => [x, c[x]])); }, [sel, props]);
  const must = (cond, msg) => { if (!cond) throw new Error(msg); };
  const SHADOW = "rgba(0, 0, 0, 0.06) 0px 6px 20px 0px";
  const card = async (p, sel) => {
    const s = await cs(p, sel, ["borderTopWidth", "borderRadius", "boxShadow"]);
    must(s, `${sel}: not found`);
    must(s.borderTopWidth === "0px" && s.borderRadius === "18px" && s.boxShadow.includes(SHADOW), `${sel}: ${JSON.stringify(s)}`);
  };

  await check("L1", "cards have no border, an 18px radius and the soft shadow", async () => {
    await open("#training");
    for (const sel of ["article.skill", "details.dr"]) await card(app, sel);
    await open("#fitness");
    for (const sel of ["article.ex", "ul.lgrid > li.lcard"]) await card(app, sel);
    for (const sel of ["#form", "#table-on-page", ".ticks", ".chart", ".add-panel", ".datepick", ".recent", "#card-with-table", ".notice", ".empty", ".stat", ".hcard", ".spark", ".sq", ".trbox", ".trresults"]) {
      if (sel === ".empty") { const s = await cs(fx, sel, ["borderTopWidth", "borderRadius"]); must(s.borderTopWidth === "0px" && s.borderRadius === "18px", `${sel}: ${JSON.stringify(s)}`); }
      else await card(fx, sel);
    }
  });

  await check("L2", "the top bar is flush with the top and side edges: top 0, full width, no margin, no border, square corners, shadow, stays on scroll", async () => {
    const want = async (p, sel) => {
      const s = await p.evaluate((q) => { const e = document.querySelector(q); const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return { pos: c.position, top: c.top, b: c.borderTopWidth, r: c.borderRadius, m: c.margin, sh: c.boxShadow, left: Math.round(r.left), right: Math.round(window.innerWidth - r.right), y: Math.round(r.top) }; }, sel);
      must(s.pos === "sticky" && s.top === "0px" && s.b === "0px" && s.r === "0px" && s.m === "0px" && s.sh.includes("0px 10px 28px") && s.left === 0 && s.right <= 1, `${sel}: ${JSON.stringify(s)}`);
    };
    await open("#training");
    await want(app, "nav.top");
    await want(fx, "header.top");
    await app.evaluate(() => { document.getElementById("app").style.minHeight = "3000px"; window.scrollTo(0, 1200); });
    await sleep(300);
    const top = await app.evaluate(() => Math.round(document.querySelector("nav.top").getBoundingClientRect().top));
    must(top === 0, `after scrolling the bar is at ${top}px`);
    // The safe-area insets cannot be set in Chromium; the check reads the rule as written.
    const rule = await app.evaluate(() => { let found = null; for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch { continue; } for (const r of rules) if (r.selectorText === "nav.top, header.top" && r.style.getPropertyValue("top")) found = { top: r.style.getPropertyValue("top"), padding: r.style.getPropertyValue("padding") }; } return found; });
    must(rule && rule.top === "0px" && rule.padding.includes("env(safe-area-inset-top") && rule.padding.includes("env(safe-area-inset-left") && rule.padding.includes("env(safe-area-inset-right"), `safe-area rule: ${JSON.stringify(rule)}`);
  });

  await check("L3", "the view title is hidden from view: no space, still read by a screen reader; Fitness is the exception and shows its hero title as a visible h1 (C27)", async () => {
    for (const h of ["#training", "#location"]) {
      await open(h);
      const s = await app.evaluate(() => {
        const e = document.querySelector("h1.view-title"); const c = getComputedStyle(e); const r = e.getBoundingClientRect();
        return { display: c.display, visibility: c.visibility, position: c.position, w: r.width, h: r.height, text: e.textContent, inFlow: e.nextElementSibling ? e.nextElementSibling.getBoundingClientRect().top - e.getBoundingClientRect().top : null };
      });
      must(s.display !== "none" && s.visibility === "visible" && s.position === "absolute" && s.w <= 1 && s.h <= 1 && s.text.length > 0, `${h}: ${JSON.stringify(s)}`);
    }
    await open("#fitness");
    const f = await app.evaluate(() => { const hs = document.querySelectorAll("#app h1"); const e = hs[0]; const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return { n: hs.length, cls: e.className, text: e.textContent, position: c.position, w: r.width, h: r.height }; });
    must(f.n === 1 && f.cls === "hero-title" && f.text === "Fitness catalog" && f.position !== "absolute" && f.w > 100 && f.h > 20, `fitness h1: ${JSON.stringify(f)}`);
    const fx1 = await cs(fx, "h1.view-title", ["position"]);
    must(fx1.position === "absolute", `fixture: ${JSON.stringify(fx1)}`);
  });

  await check("L4", "inputs and unpressed chips have a 1px inset ring in --muted", async () => {
    const muted = await token(fx, "--muted", "color");
    const ring = `${muted} 0px 0px 0px 1px inset`;
    for (const sel of ["#f-date", "#f-focus", "#f-note", "#tr-note", "#pk", '.chip[aria-pressed="false"]', ".feel label:not(:has(input:checked))"]) {
      const s = await cs(fx, sel, ["borderTopWidth", "borderRadius", "boxShadow"]);
      must(s.borderTopWidth === "0px" && s.boxShadow.includes(ring), `${sel}: ${JSON.stringify(s)} (want ${ring})`);
      if (!sel.startsWith(".chip") && !sel.startsWith(".feel")) must(s.borderRadius === "12px", `${sel}: radius ${s.borderRadius}`);
    }
  });

  await check("L5", "a pressed chip has the accent fill, no border, no ring, no check mark", async () => {
    const sel = '.chip[aria-pressed="true"]';
    const muted = await token(fx, "--muted", "color");
    const s = await cs(fx, sel, ["backgroundColor", "color", "borderTopWidth", "boxShadow"]);
    must(s.boxShadow.includes("0px 4px 14px"), `accent shadow: ${s.boxShadow}`);
    must(s.backgroundColor === await token(fx, "--accent-fill") && s.color === await token(fx, "--on-accent") && s.borderTopWidth === "0px", JSON.stringify(s));
    must(!s.boxShadow.includes(`${muted} 0px 0px 0px 1px inset`), `ring: ${s.boxShadow}`);
    const pseudo = await fx.evaluate((q) => { const e = document.querySelector(q); return [getComputedStyle(e, "::before").content, getComputedStyle(e, "::after").content, e.textContent]; }, sel);
    must(pseudo.slice(0, 2).every((c) => c === "none" || c === "normal") && pseudo[2] === "5b", JSON.stringify(pseudo));
  });

  await check("L21", "a toggle chip keeps the chip ring when off, takes the accent fill and a check mark before the label when on; a single-choice chip has no check mark", async () => {
    const muted = await token(fx, "--muted", "color");
    const off = await cs(fx, '.chip.toggle[aria-pressed="false"]', ["borderTopWidth", "borderRadius", "boxShadow"]);
    must(off.borderTopWidth === "0px" && off.borderRadius === "999px" && off.boxShadow.includes(`${muted} 0px 0px 0px 1px inset`), `off: ${JSON.stringify(off)}`);
    const on = await cs(fx, '.chip.toggle[aria-pressed="true"]', ["backgroundColor", "color"]);
    must(on.backgroundColor === await token(fx, "--accent-fill") && on.color === await token(fx, "--on-accent"), `on: ${JSON.stringify(on)}`);
    const mark = (sel) => fx.evaluate((q) => { const e = document.querySelector(q); return [getComputedStyle(e, "::before").content, e.textContent]; }, sel);
    const m = await mark('.chip.toggle[aria-pressed="true"]');
    must(m[0] === '"\u2713" / ""' || m[0] === '"✓" / ""', `on mark: ${JSON.stringify(m)}`);
    must(m[1] === "Body", `label: ${JSON.stringify(m)}`);
    must(await fx.getByRole("button", { name: "Body", exact: true }).count() === 1, "the accessible name of a pressed toggle chip is its label only (no check mark)");
    const o = await mark('.chip.toggle[aria-pressed="false"]');
    must(o[0] === "none" || o[0] === "normal", `off mark: ${JSON.stringify(o)}`);
    const s = await mark('#tabs .chip[aria-pressed="true"]');
    must(s[0] === "none" || s[0] === "normal", `single-choice mark: ${JSON.stringify(s)}`);
  });

  await check("L6", "buttons and chips are pills with no border", async () => {
    for (const [sel, shadow] of [["button:not(.ghost):not(.chip)", "0px 4px 12px"], ["button.ghost:not(.arrow)", "0px 2px 10px"], [".chip", "0px 2px 8px"]]) {
      const s = await cs(fx, sel, ["borderTopWidth", "borderRadius", "boxShadow"]);
      must(s.borderTopWidth === "0px" && s.borderRadius === "999px" && s.boxShadow.includes(shadow), `${sel}: ${JSON.stringify(s)}`);
    }
  });

  await check("L7", "a legend sits inside its card, above the first field, as a card title (18px, weight 600)", async () => {
    const r = await fx.evaluate(() => {
      const f = document.querySelector("#form"), l = f.querySelector("legend"), first = f.querySelector(".fields");
      const fr = f.getBoundingClientRect(), lr = l.getBoundingClientRect(), nr = first.getBoundingClientRect(), c = getComputedStyle(l);
      return { fTop: fr.top, lTop: lr.top, lBottom: lr.bottom, lLeft: lr.left - fr.left, nTop: nr.top, fs: c.fontSize, fw: c.fontWeight };
    });
    must(r.lTop - r.fTop >= 10 && r.lLeft >= 10 && r.lBottom <= r.nTop && r.fs === "18px" && r.fw === "600", JSON.stringify(r));
  });

  // L17, L18: one look for each kind of heading.
  const look = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return { fs: c.fontSize, fw: c.fontWeight, tt: c.textTransform, color: c.color, ff: c.fontFamily, bt: c.borderTopWidth, bb: c.borderBottomWidth }; }, sel);
  await check("L17", "a section heading is 16px, weight 600, display font, uppercase, muted, with no rule", async () => {
    const muted = await token(fx, "--muted", "color"), display = await token(fx, "--display", "fontFamily");
    for (const sel of [".wrap > h2", "#t-routes > h2", "#t-notes > h2", "#t-period > h2"]) {
      const l = await look(fx, sel);
      must(l && l.fs === "16px" && l.fw === "600" && l.tt === "uppercase" && l.color === muted && l.ff === display && l.bt === "0px" && l.bb === "0px", `${sel}: ${JSON.stringify(l)}`);
    }
  });

  await check("L17", "the Fitness hero title (h1.hero-title) has the section heading look", async () => {
    await open("#fitness");
    const l = await look(app, "h1.hero-title");
    const muted = await token(app, "--muted", "color"), display = await token(app, "--display", "fontFamily");
    must(l && l.fs === "16px" && l.fw === "600" && l.tt === "uppercase" && l.color === muted && l.ff === display && l.bt === "0px", JSON.stringify(l));
  });

  await check("L18", "a card title is 18px, weight 600, display font, normal case, --fg", async () => {
    const fg = await token(fx, "--fg", "color"), display = await token(fx, "--display", "fontFamily");
    for (const sel of ["#t-skill > h2", "#t-ncard > h3", "#card-with-table > h3", "ul.lgrid h3", "#t-week > h3", "#t-fold > summary", "#form > legend", "dialog#sw h2"]) {
      const l = await look(fx, sel);
      must(l && l.fs === "18px" && l.fw === "600" && l.tt === "none" && l.color === fg && l.ff === display, `${sel}: ${JSON.stringify(l)}`);
    }
  });

  await check("L19", "a sub-heading inside a card is 14px, weight 600, normal case, muted", async () => {
    const muted = await token(fx, "--muted", "color");
    for (const sel of ["#t-skill > h3", "#t-week h4"]) {
      const l = await look(fx, sel);
      must(l && l.fs === "14px" && l.fw === "600" && l.tt === "none" && l.color === muted, `${sel}: ${JSON.stringify(l)}`);
    }
  });

  await check("L8", "a table in a card is flat with row hairlines; a table on the page has the card surface", async () => {
    const flat = await cs(fx, "#table-in-card", ["borderRadius", "boxShadow", "backgroundColor"]);
    must(flat.borderRadius === "0px" && flat.boxShadow === "none" && flat.backgroundColor === "rgba(0, 0, 0, 0)", `in card: ${JSON.stringify(flat)}`);
    const rows = await fx.evaluate(() => [...document.querySelectorAll("#table-in-card tbody tr")].map((tr) => getComputedStyle(tr.cells[1]).borderBottomWidth));
    must(rows.join() === "1px,1px,0px", `row hairlines: ${rows}`);
    await card(fx, "#table-on-page");
    must((await cs(fx, "#table-on-page", ["backgroundColor"])).backgroundColor === await token(fx, "--surface"), "page table fill");
  });

  await check("L9", "a hold colour dot is 14px and round; a pair is split", async () => {
    const a = await cs(fx, ".swatch:not(.split)", ["width", "height", "borderRadius"]);
    const b = await cs(fx, ".swatch.split", ["backgroundImage"]);
    must(a.width === "14px" && a.height === "14px" && a.borderRadius === "50%" && b.backgroundImage.includes("linear-gradient"), JSON.stringify([a, b]));
  });

  await check("L10", "a chip row switches two panels: one chip pressed, the other panel hidden", async () => {
    const state = () => fx.evaluate(() => ({ pressed: [...document.querySelectorAll("#tabs .chip")].map((c) => c.getAttribute("aria-pressed")), add: getComputedStyle(document.getElementById("p-add")).display, imp: getComputedStyle(document.getElementById("p-import")).display }));
    let s = await state();
    must(s.pressed.join() === "true,false" && s.add !== "none" && s.imp === "none", `before: ${JSON.stringify(s)}`);
    await fx.getByRole("button", { name: "Import" }).click();
    s = await state();
    must(s.pressed.join() === "false,true" && s.add === "none" && s.imp !== "none", `after: ${JSON.stringify(s)}`);
  });

  await check("L11", "an empty block and a notice keep a 1px inset line", async () => {
    for (const sel of [".empty", ".notice"]) {
      const s = await cs(fx, sel, ["boxShadow"]);
      must(s.boxShadow.includes("0px 0px 0px 1px inset"), `${sel}: ${s.boxShadow}`);
    }
    must((await cs(fx, ".notice", ["boxShadow"])).boxShadow.includes(await token(fx, "--warn", "color")), "notice line colour");
  });

  await check("L12", "an alert is a card surface with a 1px inset --danger line", async () => {
    const s = await cs(fx, "#alert", ["borderTopWidth", "borderRadius", "boxShadow"]);
    const danger = await token(fx, "--danger", "color");
    must(s.borderTopWidth === "0px" && s.borderRadius === "18px" && s.boxShadow.includes(SHADOW) && s.boxShadow.includes(`${danger} 0px 0px 0px 1px inset`), JSON.stringify(s));
  });

  await check("L13", "tags, the fold button, the hold meter cells and link buttons are pills", async () => {
    for (const sel of [".tchip", ".dates li", ".ticks .fold", ".hmeter li", ".tag", ".mark", "a.btn", "button.mini"]) {
      const s = await cs(fx, sel, ["borderRadius"]);
      must(s && s.borderRadius === "999px", `${sel}: ${JSON.stringify(s)}`);
    }
    const b = await cs(fx, "a.btn", ["boxShadow"]);
    must(b.boxShadow.includes("0px 4px 12px"), `a.btn: ${b.boxShadow}`);
  });

  await check("L13", "every fold card and fold section shows the fold button of Today on the right: a 44 px round outline with a chevron, down when closed and up when open", async () => {
    // The pseudo elements of the summary: ::before is the outline, ::after is the chevron.
    const part = (p, sel, pseudo) => p.evaluate(([s, ps]) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e, ps), r = e.getBoundingClientRect(), sr = e.parentElement.getBoundingClientRect();
      return { w: c.width, h: c.height, radius: c.borderTopLeftRadius, border: c.borderTopWidth, borderColor: c.borderTopColor, transform: c.transform, content: c.content, right: c.right, pad: getComputedStyle(e).paddingRight, rightGap: Math.round(sr.right - r.right) }; }, [sel, pseudo]);
    const line = await token(fx, "--line", "color");
    // Every kind of fold card or fold section of the app, closed (the open ones follow).
    for (const sel of ["#f-measure", "#t-fold", "#f-dr", "#f-import", "#f-dr-open", "#f-section"]) {
      const open = await fx.evaluate((s) => document.querySelector(s).open, sel);
      const b = await part(fx, `${sel} > summary`, "::before"), a = await part(fx, `${sel} > summary`, "::after");
      must(b && a, `${sel}: no summary`);
      must(b.content !== "none" && b.w === "44px" && b.h === "44px" && b.radius === "999px" && b.border === "1px" && b.borderColor === line, `${sel}::before: ${JSON.stringify(b)}`);
      must(a.content !== "none" && a.w === "16px" && a.h === "16px", `${sel}::after: ${JSON.stringify(a)}`);
      must(open ? a.transform !== "none" && a.transform.startsWith("matrix(-1,") : a.transform === "none", `${sel}: chevron ${open ? "up" : "down"}: ${a.transform}`);
      must(b.pad === "64px", `${sel}: the summary keeps 64px on the right for the button: ${b.pad}`);
    }
    // The button is the size of the fold button of Today (.ticks .fold.t-fold, 44 px) and sits on the right of the card.
    const today = await cs(fx, ".ticks .fold", ["borderRadius"]);
    must(today.borderRadius === "999px", `the fold button of Today: ${JSON.stringify(today)}`);
    // The Catalog drill card of the built app has the same button.
    await open("#training");
    const dr = await part(app, "details.dr > summary", "::before");
    must(dr && dr.w === "44px" && dr.h === "44px" && dr.radius === "999px", `details.dr in the app: ${JSON.stringify(dr)}`);
  });

  await check("L14", "the week block, banner, note, tail, dock and dialog keep the line of the style guide", async () => {
    const line = await token(fx, "--line", "color");
    const w = await cs(fx, ".week", ["borderTopWidth", "borderTopColor"]);
    must(w.borderTopWidth === "1px" && w.borderTopColor === line, `.week: ${JSON.stringify(w)}`);
    const n = await cs(fx, ".note", ["borderLeftWidth", "borderLeftColor"]);
    must(n.borderLeftWidth === "4px" && n.borderLeftColor === await token(fx, "--tr", "color"), `.note: ${JSON.stringify(n)}`);
    const bn = await cs(fx, ".banner", ["borderTopWidth", "borderTopColor", "backgroundColor"]);
    must(bn.borderTopWidth === "1px" && bn.borderTopColor === await token(fx, "--muted", "color") && bn.backgroundColor === await token(fx, "--surface"), `.banner: ${JSON.stringify(bn)}`);
    const sb = await cs(fx, ".stat b", ["display", "fontSize"]);
    must(sb.display === "block" && sb.fontSize === "26px", `.stat b: ${JSON.stringify(sb)}`);
    const t = await cs(fx, ".tail", ["borderTopWidth", "backgroundColor"]);
    must(t.borderTopWidth === "1px" && t.backgroundColor === await token(fx, "--tint"), `.tail: ${JSON.stringify(t)}`);
    const d = await cs(fx, ".dock", ["backgroundColor", "borderTopWidth"]);
    must(d.backgroundColor === await token(fx, "--shell") && d.borderTopWidth === "1px", `.dock: ${JSON.stringify(d)}`);
    const g = await cs(fx, "dialog", ["borderTopWidth", "backgroundColor"]);
    must(g.borderTopWidth === "1px" && g.backgroundColor === await token(fx, "--surface"), `dialog: ${JSON.stringify(g)}`);
  });

  await check("L15", "the first visible element of a view starts 12px below the top bar", async () => {
    const seen = [];
    for (const h of ["#training", "#fitness", "#location", "#planning", "#strategy", "#program", "#schedule", "#setup"]) {
      await open(h);
      await app.evaluate(() => window.scrollTo(0, 0));
      const g = await app.evaluate(() => {
        const bar = document.querySelector("nav.top, header.top").getBoundingClientRect();
        let first = [...document.getElementById("app").children].find((e) => !e.matches("h1.view-title") && !e.hidden);
        return { tag: first.tagName.toLowerCase() + (first.className ? "." + first.className : ""), gap: first.getBoundingClientRect().top - bar.bottom };
      });
      seen.push(`${h} ${g.tag}`);
      must(Math.abs(g.gap - 12) < 0.5, `${h}: first element ${g.tag} is ${g.gap}px below the top bar`);
    }
    must(seen.some((x) => x.endsWith(" h2")) && seen.some((x) => !x.endsWith(" h2")), `want a view that starts with a section heading and one that does not: ${seen.join(", ")}`);
  });

  await check("L16", "a column name breaks over lines when space is short: no header cell holds its text on one line", async () => {
    // The rule: no style rule for a header cell (th) sets white-space: nowrap.
    const rules = await fx.evaluate(() => [...document.styleSheets].flatMap((s) => [...s.cssRules]).flatMap(function walk(r) { return r.cssRules && !(r instanceof CSSStyleRule) ? [...r.cssRules].flatMap(walk) : [r]; })
      .filter((r) => r.selectorText && /(^|[\s,>+~])th\b/.test(r.selectorText) && r.style.whiteSpace === "nowrap").map((r) => r.selectorText));
    must(!rules.length, `th rules with nowrap: ${rules.join("; ")}`);
    // The effect: in a narrow box, long column names wrap and the table keeps the box width.
    const m = await fx.evaluate(() => {
      const box = document.createElement("div");
      box.className = "scroll"; box.style.width = "240px";
      box.innerHTML = "<table><thead><tr><th>Micro exercise days</th><th>Warm-up routine items</th></tr></thead><tbody><tr><td>Mon</td><td>Tue</td></tr></tbody></table>";
      document.body.append(box);
      const th = box.querySelector("th");
      const r = { ws: getComputedStyle(th).whiteSpace, h: th.getBoundingClientRect().height, line: parseFloat(getComputedStyle(th).lineHeight) || 16, over: box.scrollWidth - box.clientWidth };
      box.remove();
      return r;
    });
    must(m.ws !== "nowrap" && m.ws !== "pre", `white-space ${m.ws}`);
    must(m.h > 2 * m.line, `the header did not wrap: height ${m.h}`);
    must(m.over <= 0, `the table is ${m.over}px wider than its box`);
  });

  await context.close();
}

await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
