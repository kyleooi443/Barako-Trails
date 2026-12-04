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
  },

  6: async (results) => {
    const { browser, page } = await createPage();
    const ESPRESSO = 'rgb(30, 21, 18)';

    results.push(await check('dark sections are Espresso with Crema text', async () => {
      const found = await page.evaluate(() => ['#experiences', '#food', '#gallery', '.closing', '.site-footer'].map((sel) => {
        const cs = getComputedStyle(document.querySelector(sel));
        return `${sel}|${cs.backgroundColor}|${cs.color}`;
      }));
      found.forEach((f) => assert.match(f, new RegExp(`\\|${ESPRESSO.replace(/[()]/g, '\\$&')}\\|${CREMA.replace(/[()]/g, '\\$&')}$`), f));
    }));

    results.push(await check('only dark scenes pin a visual', async () => {
      const bad = await page.locator('.scene-visual').evaluateAll((els) => els
        .filter((el) => !el.closest('[data-tone="dark"]') || getComputedStyle(el).position !== 'sticky').length);
      assert.strictEqual(bad, 0);
    }));

    results.push(await check('no numbering in dark sections', async () => {
      assert.strictEqual(await page.locator('.food-number, .experience-number').count(), 0);
    }));

    results.push(await check('dark section heads: one label with chapter number', async () => {
      const bad = await page.evaluate(() => ['#experiences', '#food', '#gallery', '.closing'].filter((sel) => {
        const labels = document.querySelector(sel).querySelectorAll('.section-label');
        const num = labels[0] && labels[0].querySelector('.section-num');
        return labels.length !== 1 || !num || !/^\d\d$/.test(num.textContent);
      }));
      assert.deepStrictEqual(bad, []);
    }));

    results.push(await check('brand name in copyright', async () => {
      const text = await page.locator('.site-footer').innerText();
      assert.ok(text.includes('© 2026 Barako Trails'), 'missing brand copyright');
      assert.ok(!text.includes('© 2026 Batangas'), 'old copyright still there');
    }));

    results.push(await check('footer wordmark uses Barabara', async () => {
      assert.match(await page.locator('.footer-wordmark').evaluate((el) => getComputedStyle(el).fontFamily), /^"?Barabara/);
    }));

    results.push(await check('dark text contrast', async () => {
      const bad = await page.evaluate(() => {
        const parse = (c) => (c.match(/[\d.]+/g) || []).map(Number);
        const over = (top, base) => {
          const a = top.length > 3 ? top[3] : 1;
          return [0, 1, 2].map((i) => top[i] * a + base[i] * (1 - a));
        };
        const lum = (rgb) => {
          const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        /* Composite the element's ancestor backgrounds over Espresso. */
        const backdrop = (el) => {
          const layers = [];
          for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
            const bg = parse(getComputedStyle(node).backgroundColor);
            if (bg.length && (bg.length === 3 || bg[3] > 0)) layers.push(bg);
            if (bg.length === 3 || bg[3] === 1) break;
          }
          return layers.reverse().reduce((base, layer) => over(layer, base), [30, 21, 18]);
        };
        const out = [];
        document.querySelectorAll('[data-tone="dark"] *').forEach((el) => {
          const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          if (!own || cs.display === 'none' || cs.visibility === 'hidden' || r.width === 0 || el.closest('[aria-hidden="true"]')) return;
          const bg = backdrop(el);
          const fg = over(parse(cs.color), bg);
          const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
          const ratio = (hi + 0.05) / (lo + 0.05);
          if (ratio < 4.5) out.push(`${el.className || el.tagName}:${ratio.toFixed(2)}`);
        });
        return out;
      });
      assert.deepStrictEqual(bad, []);
    }));
    await browser.close();
  },

  7: async (results) => {
    const { browser, page } = await createPage({ viewport: { width: 390, height: 844 } });
    const control = (sel) => page.locator(sel).evaluate((el) => ({
      h: el.getBoundingClientRect().height,
      blur: getComputedStyle(el).backdropFilter
    }));

    await page.locator('.card-media[data-open-destination="taal"]').click();
    await page.waitForTimeout(700);

    results.push(await check('destination sheet on phones', async () => {
      const s = await page.locator('#destinationModal').evaluate((el) => ({
        radius: getComputedStyle(el).borderRadius,
        gap: Math.round(window.innerHeight - el.getBoundingClientRect().bottom)
      }));
      assert.deepStrictEqual(s, { radius: '20px 20px 0px 0px', gap: 0 });
    }));

    results.push(await check('modal surface is Crema', async () => {
      assert.strictEqual(await page.locator('#destinationModal').evaluate((el) => getComputedStyle(el).backgroundColor), CREMA);
    }));

    results.push(await check('dialog controls are glass and 44px', async () => {
      const close = await control('#destinationModal .modal-close');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      await page.locator('.gallery-item').first().click();
      await page.waitForTimeout(500);
      const prev = await control('#lightboxPrev');
      for (const c of [close, prev]) {
        assert.ok(c.h >= 44, `height ${c.h}`);
        assert.notStrictEqual(c.blur, 'none');
      }
    }));
    await browser.close();
  },

  8: async (results) => {
    const { browser, page } = await createPage();

    results.push(await check('display headings are split into lines', async () => {
      assert.ok(await page.locator('#destinations .display .line-inner').count() >= 2);
    }));

    results.push(await check('no step fades remain', async () => {
      const faded = await page.locator('.scene-step').evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity !== '1').length);
      assert.strictEqual(faded, 0);
    }));

    results.push(await check('rapid filter taps settle on the last filter', async () => {
      /* Raw taps 60ms apart: no actionability waits, like a person correcting a tap. */
      await page.locator('.filter[data-filter="mountains"]').scrollIntoViewIfNeeded();
      for (const f of ['mountains', 'beaches', 'all']) {
        const r = await page.locator(`.filter[data-filter="${f}"]`).boundingBox();
        await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
        await page.waitForTimeout(60);
      }
      await page.waitForTimeout(900);
      const s = await page.evaluate(() => ({
        visible: [...document.querySelectorAll('.destination-card')].filter((c) => !c.hidden).length,
        active: document.querySelector('.filter.is-active').dataset.filter
      }));
      assert.deepStrictEqual(s, { visible: 8, active: 'all' });
    }));
    await browser.close();

    results.push(await check('reveals work without scroll timelines', async () => {
      const raw = await rawPage({ width: 1440, height: 900 }, (p) => p.addInitScript(() => { CSS.supports = () => false; }));
      await raw.page.goto(URL, { waitUntil: 'load' });
      const height = await raw.page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += 400) {
        await raw.page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
        await raw.page.waitForTimeout(40);
      }
      await raw.page.waitForTimeout(500);
      const hidden = await raw.page.locator('[data-reveal]:not(.is-visible)').count();
      await raw.browser.close();
      assert.strictEqual(hidden, 0);
    }));

    results.push(await check('reduced motion: nothing hidden or transformed', async () => {
      const reduced = await createPage({ reducedMotion: 'reduce' });
      const bad = await reduced.page.locator('.line-inner, [data-reveal], [data-reveal] img').evaluateAll((els) => els
        .map((el) => { const cs = getComputedStyle(el); return `${el.className || el.tagName}|${cs.transform}|${cs.opacity}|${cs.clipPath}`; })
        .filter((s) => !s.endsWith('|none|1|none')));
      await reduced.browser.close();
      assert.deepStrictEqual(bad, []);
    }));
  },

  9: async (results) => {
    results.push(await check('reduced transparency makes glass solid', async () => {
      const raw = await rawPage({ width: 1440, height: 900 });
      const cdp = await raw.page.context().newCDPSession(raw.page);
      await cdp.send('Emulation.setEmulatedMedia', { features: [
        { name: 'prefers-reduced-transparency', value: 'reduce' },
        { name: 'prefers-reduced-motion', value: 'reduce' }
      ] });
      await raw.page.goto(URL, { waitUntil: 'load' });
      const s = await raw.page.evaluate(() => {
        const glass = getComputedStyle(document.querySelector('.nav-shell'), '::before');
        return {
          blur: glass.backdropFilter,
          bg: glass.backgroundColor,
          faded: [...document.querySelectorAll('[data-reveal]')].filter((el) => getComputedStyle(el).opacity !== '1').length
        };
      });
      await raw.browser.close();
      assert.strictEqual(s.blur, 'none');
      assert.ok(['rgb(245, 237, 227)', 'rgb(30, 21, 18)'].includes(s.bg), `glass bg ${s.bg}`);
      assert.strictEqual(s.faded, 0);
    }));

    const { browser, page } = await createPage();

    results.push(await check('only palette colours in use', async () => {
      const bad = await page.evaluate(() => {
        const allowed = new Set(['30,21,18', '58,38,32', '92,74,63', '245,237,227', '232,220,203', '168,80,31', '224,122,63', '255,255,255', '0,0,0']);
        const out = new Set();
        document.querySelectorAll('body *').forEach((el) => {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || el.getClientRects().length === 0) return;
          ['color', 'backgroundColor', 'borderTopColor'].forEach((prop) => {
            const parts = (cs[prop].match(/[\d.]+/g) || []).map(Number);
            if (parts.length < 3 || parts[3] === 0) return;
            const key = parts.slice(0, 3).join(',');
            if (!allowed.has(key)) out.add(`${el.className || el.tagName}.${prop}=${key}`);
          });
        });
        return [...out];
      });
      assert.deepStrictEqual(bad, []);
    }));

    results.push(await check('radius tokens only', async () => {
      const bad = await page.evaluate(() => {
        const ok = new Set(['0px', '12px', '20px', '999px', '50%']);
        const out = new Set();
        document.querySelectorAll('body *').forEach((el) => {
          const r = getComputedStyle(el).borderTopLeftRadius;
          if (!ok.has(r)) out.add(`${el.className || el.tagName}=${r}`);
        });
        return [...out];
      });
      assert.deepStrictEqual(bad, []);
    }));

    results.push(await check('uppercase only on labels and logo', async () => {
      const s = await page.evaluate(() => {
        const allowed = '.section-label, .hero-eyebrow, .hero-title, .brand-word, .footer-wordmark';
        const upper = [...document.querySelectorAll('body *')].filter((el) => {
          const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          return own && el.getClientRects().length && getComputedStyle(el).textTransform === 'uppercase';
        });
        return { total: upper.length, stray: upper.filter((el) => !el.closest(allowed)).map((el) => el.className || el.tagName) };
      });
      assert.deepStrictEqual(s.stray, []);
      assert.ok(s.total <= 20, `${s.total} uppercase elements`);
    }));

    results.push(await check('section headings keep clear of their asides', async () => {
      const tight = await page.evaluate(() => [...document.querySelectorAll('.section-head')].flatMap((head) => {
        const h = head.querySelector('.display');
        const aside = head.querySelector('.section-aside');
        if (!h || !aside) return [];
        const a = h.getBoundingClientRect();
        const b = aside.getBoundingClientRect();
        const sideBySide = b.left >= a.right || b.right <= a.left;
        return sideBySide || b.top - a.bottom >= 16 ? [] : [`${head.className} gap ${Math.round(b.top - a.bottom)}`];
      }));
      assert.deepStrictEqual(tight, []);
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
