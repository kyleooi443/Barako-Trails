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
  },

  3: async (results) => {
    /* Scroll so the header sits 200px inside the section. */
    const into = (page, id) => page.evaluate((target) => {
      const el = document.getElementById(target);
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + 200, behavior: 'instant' });
    }, id);
    const nav = (page) => page.evaluate(() => ({
      tone: document.getElementById('siteHeader').dataset.tone,
      num: document.querySelector('.nav-chapter-num').textContent,
      name: document.querySelector('.nav-chapter-name').textContent
    }));

    const { browser, page } = await createPage();

    results.push(await check('navbar tone follows the section under it', async () => {
      const tones = [];
      for (const id of ['province', 'experiences', 'guide', 'gallery']) {
        await into(page, id);
        await page.waitForTimeout(150);
        tones.push((await nav(page)).tone);
      }
      assert.deepStrictEqual(tones, ['light', 'dark', 'light', 'dark']);
    }));

    results.push(await check('navbar shows the current chapter', async () => {
      await into(page, 'culture');
      await page.waitForTimeout(150);
      const n = await nav(page);
      assert.deepStrictEqual([n.num, n.name], ['05', 'Culture']);
    }));

    results.push(await check('chapter rail and bottom bar are gone', async () => {
      assert.strictEqual(await page.locator('.story-rail').count(), 0);
      assert.strictEqual(await page.evaluate(() => getComputedStyle(document.body, '::after').content), 'none');
    }));
    await browser.close();

    results.push(await check('deep link sets tone and chapter on load', async () => {
      const raw = await rawPage({ width: 1440, height: 900 });
      await raw.page.goto(`${URL}#food`, { waitUntil: 'load' });
      await raw.page.waitForTimeout(200);
      const n = await nav(raw.page);
      await raw.browser.close();
      assert.deepStrictEqual([n.tone, n.num], ['dark', '06']);
    }));

    results.push(await check('phone: chapter replaces wordmark past hero', async () => {
      const phone = await createPage({ viewport: { width: 390, height: 844 } });
      await into(phone.page, 'destinations');
      await phone.page.waitForTimeout(700);
      const o = await phone.page.evaluate(() => ({
        chapter: getComputedStyle(document.querySelector('.nav-chapter')).opacity,
        brand: getComputedStyle(document.querySelector('.brand')).opacity
      }));
      await phone.browser.close();
      assert.deepStrictEqual(o, { chapter: '1', brand: '0' });
    }));
  },

  4: async (results) => {
    /* Hero visual style with the page scrolled halfway through the hero. */
    const heroAtHalf = async (reducedMotion) => {
      const { browser, page } = await createPage({ reducedMotion });
      await page.evaluate(() => window.scrollTo({ top: document.getElementById('home').offsetHeight * 0.5, behavior: 'instant' }));
      await page.waitForTimeout(200);
      const s = await page.locator('.hero .scene-visual').evaluate((el) => {
        const cs = getComputedStyle(el);
        return { radius: cs.borderTopLeftRadius, transform: cs.transform };
      });
      await browser.close();
      return s;
    };

    results.push(await check('hero lifts into a rounded card on scroll', async () => {
      const s = await heroAtHalf('no-preference');
      assert.ok(parseFloat(s.radius) > 0, `radius ${s.radius}`);
      assert.notStrictEqual(s.transform, 'none');
    }));

    results.push(await check('hero is static under reduced motion', async () => {
      assert.deepStrictEqual(await heroAtHalf('reduce'), { radius: '0px', transform: 'none' });
    }));

    results.push(await check('province overlaps the hero like a sheet', async () => {
      const { browser, page } = await createPage();
      const s = await page.locator('#province').evaluate((el) => {
        const cs = getComputedStyle(el);
        return { radius: cs.borderTopLeftRadius, margin: cs.marginTop };
      });
      await browser.close();
      assert.deepStrictEqual(s, { radius: '20px', margin: '-20px' });
    }));
  },

  5: async (results) => {
    const LIGHT = ['province', 'destinations', 'culture', 'guide'];
    const { browser, page } = await createPage();

    results.push(await check('light sections are Crema with no ghost photo', async () => {
      const found = await page.evaluate((ids) => ids.map((id) => {
        const el = document.getElementById(id);
        return `${id}|${getComputedStyle(el).backgroundColor}|${el.querySelectorAll('.scene-visual').length}`;
      }), LIGHT);
      assert.deepStrictEqual(found, LIGHT.map((id) => `${id}|rgb(245, 237, 227)|0`));
    }));

    results.push(await check('one label per section head, with chapter number', async () => {
      const bad = await page.evaluate((ids) => ids.filter((id) => {
        const labels = document.getElementById(id).querySelectorAll('.section-label');
        const num = labels[0] && labels[0].querySelector('.section-num');
        return labels.length !== 1 || !num || !/^\d\d$/.test(num.textContent);
      }), LIGHT);
      assert.deepStrictEqual(bad, []);
    }));

    results.push(await check('no numbering outside chapters and planner', async () => {
      assert.strictEqual(await page.locator('.card-number, .culture-feature-index, .guide-fact-number').count(), 0);
      const prefixed = await page.locator('.culture-chapter-label').evaluateAll((els) => els.filter((el) => /^\d/.test(el.textContent.trim())).length);
      assert.strictEqual(prefixed, 0);
    }));

    results.push(await check('destination cards are Oat with nested radii', async () => {
      const s = await page.locator('.destination-card').first().evaluate((el) => ({
        bg: getComputedStyle(el).backgroundColor,
        radius: getComputedStyle(el).borderTopLeftRadius,
        media: getComputedStyle(el.querySelector('.card-media')).borderTopLeftRadius
      }));
      assert.deepStrictEqual(s, { bg: 'rgb(232, 220, 203)', radius: '20px', media: '12px' });
    }));

    results.push(await check('destinations content is in the first screen', async () => {
      await page.evaluate(() => {
        const el = document.getElementById('destinations');
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 68, behavior: 'instant' });
      });
      await page.waitForTimeout(300);
      const top = await page.locator('.filter').first().evaluate((el) => el.getBoundingClientRect().top);
      assert.ok(top < 900, `first filter at ${Math.round(top)}px`);
    }));

    results.push(await check('planner route line and day labels', async () => {
      const s = await page.evaluate(() => {
        const day = getComputedStyle(document.querySelector('.stop-day'));
        return {
          line: getComputedStyle(document.querySelector('.result-stops'), '::before').width,
          family: day.fontFamily,
          transform: day.textTransform
        };
      });
      assert.strictEqual(s.line, '2px');
      assert.match(s.family, /^"?Fraunces/);
      assert.strictEqual(s.transform, 'none');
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
