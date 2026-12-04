/* Brand system checks. `node tests/brand.js` runs everything;
   `node tests/brand.js 3` runs only the checks for tasks 1–3. */
const { chromium } = require('/Users/kylemasilang/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const { assert, createPage, check, URL } = require('./helpers');

const EXECUTABLE = '/Users/kylemasilang/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const upTo = Number(process.argv[2]) || Infinity;
const CREMA = 'rgb(245, 237, 227)';

/* A page whose setup (routes, init scripts) must run before navigation. */
async function rawPage(viewport, setup = async () => {}) {
  const browser = await chromium.launch({ executablePath: EXECUTABLE, headless: true });
  const page = await (await browser.newContext({ viewport })).newPage();
  await setup(page);
  return { browser, page };
}

/* Visible text elements whose own text is non-empty. Runs in the page. */
const visibleTextFamilies = () => {
  const out = new Set();
  for (const el of document.querySelectorAll('body *')) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const cs = getComputedStyle(el);
    if (own && cs.display !== 'none' && cs.visibility !== 'hidden') out.add(cs.fontFamily);
  }
  return [...out];
};

const tasks = {
  1: async (results) => {
    const { browser, page } = await createPage();

    results.push(await check('no Playfair or Barlow anywhere', async () => {
      const families = await page.evaluate(visibleTextFamilies);
      const bad = families.filter((f) => /Playfair|Barlow/.test(f));
      assert.deepStrictEqual(bad, []);
    }));

    results.push(await check('hero headline uses Barabara', async () => {
      const family = await page.locator('.hero-title').evaluate((el) => getComputedStyle(el).fontFamily);
      assert.match(family, /^"?Barabara/);
    }));

    results.push(await check('section headings use Fraunces', async () => {
      const families = await page.locator('main h2').evaluateAll((els) => els.map((el) => getComputedStyle(el).fontFamily));
      assert.ok(families.length > 0);
      families.forEach((f) => assert.match(f, /^"?Fraunces/));
    }));

    results.push(await check('body text uses the system stack', async () => {
      const family = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
      assert.match(family, /-apple-system/);
      assert.match(family, /Inter/);
    }));

    results.push(await check('page background is Crema', async () => {
      assert.strictEqual(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), CREMA);
    }));
    await browser.close();

    for (const width of [390, 1440]) {
      results.push(await check(`fonts blocked: no overflow at ${width}px`, async () => {
        const raw = await rawPage({ width, height: 900 }, (p) => p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort()));
        await raw.page.goto(URL, { waitUntil: 'load' });
        const overflow = await raw.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        await raw.browser.close();
        assert.ok(overflow <= 0, `overflow ${overflow}px`);
      }));
    }
  },

  2: async (results) => {
    const { browser, page } = await createPage({ viewport: { width: 390, height: 844 } });

    results.push(await check('buttons are pills in sentence case', async () => {
      const styles = await page.locator('.btn').evaluateAll((els) => els.map((el) => {
        const cs = getComputedStyle(el);
        return `${el.textContent.trim()}|${cs.borderRadius}|${cs.textTransform}|${cs.fontSize}`;
      }));
      assert.ok(styles.length > 0);
      styles.forEach((s) => assert.match(s, /\|999px\|none\|16px$/, s));
    }));

    results.push(await check('primary button is Ember on light', async () => {
      const bg = await page.locator('#guide .btn--primary').first().evaluate((el) => getComputedStyle(el).backgroundColor);
      assert.strictEqual(bg, 'rgb(168, 80, 31)');
    }));

    results.push(await check('filters and chips are 44px pills', async () => {
      const bad = await page.locator('.filter, .chip-row label, .season-tab').evaluateAll((els) => els
        .map((el) => ({ t: el.textContent.trim(), h: el.getBoundingClientRect().height, r: getComputedStyle(el).borderRadius }))
        .filter((x) => x.h < 44 || x.r !== '999px'));
      assert.deepStrictEqual(bad, []);
    }));

    results.push(await check('segmented thumb is raised Crema', async () => {
      const s = await page.locator('label[for="days-mid"]').evaluate((el) => {
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, shadow: cs.boxShadow };
      });
      assert.strictEqual(s.bg, CREMA);
      assert.notStrictEqual(s.shadow, 'none');
    }));
    await browser.close();
  }
};

(async () => {
  const results = [];
  for (const [n, run] of Object.entries(tasks)) {
    if (Number(n) <= upTo) await run(results);
  }
  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} brand checks passed`);
  process.exit(passed === results.length ? 0 : 1);
})();
