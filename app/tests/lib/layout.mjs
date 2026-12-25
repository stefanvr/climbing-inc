// The shared layout assertions of the scenario rules V5 and V6 (the area scenarios, for example scenarios/basecamp.md). Layout stays in the browser (architecture.md);
// each view check calls these two functions on its own page, so the rule is written once.

export const DARK_BG = "rgb(26, 26, 26)"; // the dark token of the page background

// V5: the page is not wider than the window (no horizontal scroll). Call it with the window at 375 px.
export const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
export async function noHorizontalScroll(p, what = "the page") {
  const o = await overflow(p);
  if (o > 0) throw new Error(`${what} overflows by ${o}px`);
}

// V6: with a dark system, the page uses the dark tokens. The page background is always checked. Each probe checks one more value:
// { selector, prop, is } for an exact value, or { selector, prop, isNot } for "not this value" (a surface that stays light).
// A prop that starts with "--" is a custom property of the element.
export async function darkTokens(p, what, probes = []) {
  const got = await p.evaluate((list) => ({
    bg: getComputedStyle(document.body).backgroundColor,
    probes: list.map((q) => {
      const e = document.querySelector(q.selector);
      if (!e) return null;
      const s = getComputedStyle(e);
      return q.prop.startsWith("--") ? s.getPropertyValue(q.prop).trim() : s[q.prop];
    }),
  }), probes);
  if (got.bg !== DARK_BG) throw new Error(`${what}: page background ${got.bg}, want ${DARK_BG}`);
  probes.forEach((q, i) => {
    const v = got.probes[i];
    if (v === null) throw new Error(`${what}: no element ${q.selector}`);
    if ("is" in q && v !== q.is) throw new Error(`${what}: ${q.selector} ${q.prop} is ${v}, want ${q.is}`);
    if ("isNot" in q && v === q.isNot) throw new Error(`${what}: light surface in dark: ${q.selector} ${q.prop} is ${v}`);
  });
}

// The page background is dark (the sum of its colour channels is low). For a check that proves the light scheme stays light.
export const bodyIsDark = (p) => p.evaluate(() => { const m = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number); return m[0] + m[1] + m[2] < 300; });
