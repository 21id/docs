// Clicks every section link of the built site in a real browser, served as nginx serves it.
// A link that only works after a full page load (or not at all) fails here.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { after, before, test } from "node:test";
import { chromePath, openPage } from "./browser.mjs";

const skip = !existsSync("build/client/en/index.html") ? "run `bun run build` first" : !chromePath ? "no Chrome (set CHROME)" : false;
const port = 8100 + 20 + Math.floor(Math.random() * 700);
const origin = `http://127.0.0.1:${port}`;
let server, page;

before(async () => {
  if (skip) return;
  server = spawn(process.execPath, ["scripts/preview.mjs"], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${origin}/en`).then((r) => r.ok, () => false)) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  page = await openPage();
});
after(async () => {
  await page?.close();
  server?.kill();
});

// React marks nodes before it commits them; give hydration a moment to finish.
const settle = () => page.evaluate("new Promise((done) => setTimeout(() => requestIdleCallback(() => done(true), { timeout: 1000 }), 200))");
const open = async (path) => {
  await page.goto(origin + path);
  // Hydrated: React has attached to the links.
  await page.until(`[...document.querySelectorAll("a")].some((a) => Object.keys(a).some((k) => k.startsWith("__reactProps")))`, `hydrate ${path}`);
  await settle();
};
const links = (selector, lang) => page.evaluate(`[...new Set([...document.querySelectorAll(${JSON.stringify(selector)})]
  .map((a) => a.getAttribute("href")).filter((h) => h?.startsWith("/${lang}/") && !h.includes("#")))]`);
/** Clicks a link and expects the new page without a document reload. */
const click = async (from, href) => {
  const quoted = JSON.stringify(href);
  if (!(await page.evaluate(`!!document.querySelector('a[href=${quoted}]')`))) await open(from);
  // Before hydration a link loads a page, which is fine for a reader but would hide a broken router.
  await page.until(`Object.keys(document.querySelector('a[href=${quoted}]') ?? {}).some((k) => k.startsWith("__reactProps"))`, `hydrate link ${href}`);
  await page.evaluate(`window.__sameDocument = true; document.querySelector('a[href=${quoted}]').click()`);
  await page.until(`location.pathname === ${quoted} && !!document.querySelector("h1")`, `click ${from} -> ${href}`);
  assert.ok(await page.evaluate("window.__sameDocument === true"), `${from} -> ${href} reloaded the whole page`);
};
const reload = async (path) => {
  await open(path);
  const heading = await page.until(`document.querySelector("h1")?.textContent`, `heading of ${path}`);
  assert.doesNotMatch(heading, /Page not found|Something went wrong/, path);
  assert.deepEqual(await page.evaluate("window.__errors"), [], `errors on ${path}`);
  return heading;
};

for (const lang of ["en", "ru"]) {
  test(`${lang}: home cards, header links, section tabs and sidebar links open`, { skip, timeout: 240_000 }, async () => {
    const home = `/${lang}`;
    await reload(home);
    const cards = await links(".cards a", lang);
    assert.equal(cards.length, 8);
    for (const href of new Set([...cards, ...(await links("header a", lang))])) {
      await open(home);
      await click(home, href);
    }
    const seen = new Set();
    for (const section of cards) {
      await reload(section);
      // Tabs, sidebar and in-page section links of this section.
      for (const href of await links("#nd-subnav a, #nd-sidebar a, #nd-nav a", lang)) {
        if (seen.has(href) || href === section) continue;
        seen.add(href);
        await open(section);
        await click(section, href);
      }
    }
    assert.ok(seen.size > 30, `only ${seen.size} links found`);
    for (const href of seen) await reload(href);
  });
}
