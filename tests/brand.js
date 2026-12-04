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
      tone: document.getElementById('siteHeader').dataset.tone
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

    results.push(await check('navbar has no chapter text or progress line', async () => {
      await into(page, 'culture');
      await page.waitForTimeout(150);
      const s = await page.evaluate(() => ({
        chapter: document.querySelectorAll('.nav-chapter, .nav-chapter-name').length,
        line: getComputedStyle(document.querySelector('.nav-shell'), '::after').content
      }));
      assert.deepStrictEqual(s, { chapter: 0, line: 'none' });
    }));

    results.push(await check('chapter rail and bottom bar are gone', async () => {
      assert.strictEqual(await page.locator('.story-rail').count(), 0);
      assert.strictEqual(await page.evaluate(() => getComputedStyle(document.body, '::after').content), 'none');
    }));
    await browser.close();

    results.push(await check('deep link paints the right navbar tone from the first frame', async () => {
      /* Log the header after every painted frame, from before any script runs. */
      const raw = await rawPage({ width: 1440, height: 900 }, (p) => p.addInitScript(() => {
        window.__frames = [];
        const log = () => {
          const h = document.getElementById('siteHeader');
          if (h) window.__frames.push([Math.round(window.scrollY), h.dataset.tone || '']);
          requestAnimationFrame(() => setTimeout(log, 0));
        };
        requestAnimationFrame(() => setTimeout(log, 0));
      }));
      await raw.page.goto(`${URL}#guide`, { waitUntil: 'load' });
      await raw.page.waitForTimeout(400);
      const frames = await raw.page.evaluate(() => window.__frames);
      await raw.browser.close();
      const away = frames.filter(([y]) => y > 1000);
      assert.ok(away.length > 0, 'never reached #guide');
      assert.deepStrictEqual(away.filter(([, tone]) => tone !== 'light'), []);
    }));

    results.push(await check('phone: wordmark stays past the hero', async () => {
      const phone = await createPage({ viewport: { width: 390, height: 844 } });
      await into(phone.page, 'destinations');
      await phone.page.waitForTimeout(700);
      const o = await phone.page.evaluate(() => {
        const cs = getComputedStyle(document.querySelector('.brand'));
        return { opacity: cs.opacity, visibility: cs.visibility };
      });
      await phone.browser.close();
      assert.deepStrictEqual(o, { opacity: '1', visibility: 'visible' });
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

    results.push(await check('one unnumbered label per section head', async () => {
      const bad = await page.evaluate((ids) => ids.filter((id) => {
        const labels = document.getElementById(id).querySelectorAll('.section-label');
        return labels.length !== 1 || /\d/.test(labels[0].textContent);
      }), LIGHT);
      assert.deepStrictEqual(bad, []);
    }));

    results.push(await check('no numbering anywhere', async () => {
      const found = await page.evaluate(() => {
        const out = [];
        if (document.querySelector('.section-num, .nav-chapter-num, .card-number, .culture-feature-index, .guide-fact-number')) out.push('number elements');
        document.querySelectorAll('[data-chapter]').forEach((el) => {
          if (/\d/.test(el.dataset.chapter)) out.push(`data-chapter ${el.dataset.chapter}`);
        });
        document.querySelectorAll('body *').forEach((el) => {
          const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ');
          if (/(^|\s)0\d(\s|$)/.test(own)) out.push(`${el.className || el.tagName}: ${own.slice(0, 24)}`);
        });
        return out;
      });
      assert.deepStrictEqual(found, []);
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

    results.push(await check('dark section heads: one unnumbered label', async () => {
      const bad = await page.evaluate(() => ['#experiences', '#food', '#gallery', '.closing'].filter((sel) => {
        const labels = document.querySelector(sel).querySelectorAll('.section-label');
        return labels.length !== 1 || /\d/.test(labels[0].textContent);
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
            /* Header text sits on the capsule's glass over a dark section. */
            if (node.classList.contains('nav-shell')) {
              layers.push(parse(getComputedStyle(node, '::before').backgroundColor));
              break;
            }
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

    results.push(await check('reveals fire on scroll even when JS reports no scroll timelines', async () => {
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
        const allowed = '.section-label, .hero-title, .brand-word, .footer-wordmark';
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
  },

  /* Final whole-branch review fixes. */
  10: async (results) => {
    const { browser, page } = await createPage();

    results.push(await check('header paints no band behind the capsule', async () => {
      const at = async (y) => {
        await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
        await page.waitForTimeout(150);
        return page.evaluate(() => getComputedStyle(document.getElementById('siteHeader')).backgroundColor);
      };
      const culture = await page.evaluate(() => document.getElementById('culture').offsetTop + 400);
      assert.deepStrictEqual([await at(0), await at(culture)], ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)']);
    }));

    results.push(await check('image mask reveal animates', async () => {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await page.waitForTimeout(150);
      await page.locator('.intro-figure').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.waitForTimeout(120);
      const clips = await page.locator('.intro-figure img').evaluate((img) =>
        img.getAnimations().filter((a) => a.transitionProperty === 'clip-path').length
      );
      assert.ok(clips > 0, 'no clip-path transition on the revealed image');
    }));

    results.push(await check('scrolling writes no custom properties on body', async () => {
      await page.evaluate(() => window.scrollTo({ top: document.getElementById('food').offsetTop + 300, behavior: 'instant' }));
      await page.waitForTimeout(200);
      const body = await page.evaluate(() => [...document.body.style].filter((p) => p.startsWith('--')));
      assert.deepStrictEqual(body, []);
    }));

    results.push(await check('dark sections print dark text on white', async () => {
      await page.emulateMedia({ media: 'print' });
      await page.waitForTimeout(600); /* let colour transitions settle */
      const low = await page.evaluate(() => {
        const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const out = [];
        for (const el of document.querySelectorAll('[data-tone="dark"] *')) {
          const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          const cs = getComputedStyle(el);
          if (!own || cs.display === 'none' || cs.visibility === 'hidden' || !el.getClientRects().length) continue;
          const [r, g, b, a = 1] = cs.color.match(/[\d.]+/g).map(Number);
          const mix = (c) => c * a + 255 * (1 - a);
          const L = 0.2126 * lin(mix(r)) + 0.7152 * lin(mix(g)) + 0.0722 * lin(mix(b));
          const ratio = 1.05 / (L + 0.05);
          if (ratio < 4.5) out.push(`${el.className || el.tagName} ${ratio.toFixed(2)}`);
        }
        return [...new Set(out)].slice(0, 10);
      });
      await page.emulateMedia({ media: 'screen' });
      assert.deepStrictEqual(low, []);
    }));
    await browser.close();

    const phone = await createPage({ viewport: { width: 390, height: 844 } });
    await phone.page.evaluate(() => window.scrollTo({ top: document.getElementById('culture').offsetTop + 400, behavior: 'instant' }));
    await phone.page.waitForTimeout(300);
    await phone.page.locator('.menu-toggle').click();
    await phone.page.waitForTimeout(300);

    results.push(await check('menu Tab wraps back to the first control', async () => {
      await phone.page.locator('.menu-toggle').focus();
      await phone.page.keyboard.press('Tab');
      const name = await phone.page.evaluate(() => document.activeElement.className);
      assert.notStrictEqual(name, 'menu-toggle', 'focus stuck on the menu toggle');
    }));

    await phone.browser.close();

    /* Text over photos: hide all text, screenshot each text box, and composite
       the text colour over every backdrop pixel. 5th percentile must pass. */
    const groups = [
      '.hero .hero-desc, .hero .scroll-cue span:first-child, .hero .map-promo strong, .hero .map-promo-tag',
      '#experiences .experience-kicker, #experiences .experience-copy > p:not(.experience-kicker), #experiences .experience-copy .text-link',
      '#food .section-head .section-label, #food .section-note, #food .food-footnote',
      '#gallery .section-head .section-label, #gallery .section-aside, #gallery .gallery-credit',
      '#gallery .gallery-caption span, #gallery .gallery-caption strong',
      '.closing .section-label, .closing .closing-copy'
    ].join(', ');
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const photo = await createPage({ viewport, reducedMotion: 'reduce' });
      results.push(await check(`text over photos meets 4.5:1 at ${viewport.width}px`, async () => {
        const low = [];
        const items = photo.page.locator(groups);
        const n = await items.count();
        for (let i = 0; i < n; i++) {
          const item = items.nth(i);
          await item.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await photo.page.waitForTimeout(80);
          await photo.page.evaluate(() => Promise.all([...document.images]
            .filter((im) => { const r = im.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })
            .map((im) => (im.complete ? 0 : new Promise((res) => { im.onload = im.onerror = res; })))));
          const info = await item.evaluate((el) => {
            const cs = getComputedStyle(el);
            /* Sample the content box: text never sits in padding, and a pill's
               rounded corners would otherwise count the surface behind it. */
            const b = el.getBoundingClientRect();
            const px = (k) => parseFloat(cs[k]) || 0;
            const r = {
              x: b.x + px('paddingLeft'), y: b.y + px('paddingTop'),
              right: b.right - px('paddingRight'), bottom: b.bottom - px('paddingBottom')
            };
            const x = Math.max(0, r.x);
            const y = Math.max(0, r.y);
            return {
              color: cs.color,
              large: parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700),
              text: el.textContent.trim().slice(0, 24),
              clip: { x, y, width: Math.min(r.right, innerWidth) - x, height: Math.min(r.bottom, innerHeight) - y }
            };
          });
          if (info.clip.width < 2 || info.clip.height < 2) continue;
          const style = await photo.page.addStyleTag({ content: '*{color:transparent!important;-webkit-text-fill-color:transparent!important;text-decoration-color:transparent!important;text-shadow:none!important}.site-header{visibility:hidden!important}' });
          const png = await photo.page.screenshot({ clip: info.clip });
          await style.evaluate((el) => el.remove());
          const p05 = await photo.page.evaluate(async ({ b64, color }) => {
            const img = new Image();
            img.src = `data:image/png;base64,${b64}`;
            await img.decode();
            const c = document.createElement('canvas');
            c.width = img.width;
            c.height = img.height;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0);
            const d = ctx.getImageData(0, 0, c.width, c.height).data;
            const [r, g, b, a = 1] = color.match(/[\d.]+/g).map(Number);
            const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
            const L = (x, y, z) => 0.2126 * lin(x) + 0.7152 * lin(y) + 0.0722 * lin(z);
            const ratios = [];
            for (let i = 0; i < d.length; i += 12) {
              const fg = L(r * a + d[i] * (1 - a), g * a + d[i + 1] * (1 - a), b * a + d[i + 2] * (1 - a));
              const bg = L(d[i], d[i + 1], d[i + 2]);
              ratios.push((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05));
            }
            ratios.sort((m, k) => m - k);
            return ratios[Math.floor(0.05 * (ratios.length - 1))];
          }, { b64: png.toString('base64'), color: info.color });
          if (p05 < (info.large ? 3 : 4.5)) low.push(`${info.text} ${p05.toFixed(2)}`);
        }
        assert.deepStrictEqual(low, []);
      }));
      await photo.browser.close();
    }
  },
  /* Follow-ups: deferred minors, no numbering, hero spacing, dark mode. */
  11: async (results) => {
    const at = (page, id, extra = 400) => page.evaluate(([target, add]) => {
      window.scrollTo({ top: document.getElementById(target).offsetTop + add, behavior: 'instant' });
    }, [id, extra]);
    const { browser, page } = await createPage();

    results.push(await check('map promo slides in after the hero loads', async () => {
      const promo = page.locator('.hero .map-promo');
      const early = Number(await promo.evaluate((el) => getComputedStyle(el).opacity));
      await page.waitForTimeout(2600);
      const late = Number(await promo.evaluate((el) => getComputedStyle(el).opacity));
      assert.ok(early < 1 && late === 1, `opacity ${early} then ${late}`);
    }));

    results.push(await check('map page loads and links home', async () => {
      const map = await createPage();
      const res = await map.page.goto(URL.replace('index.html', 'map/'), { waitUntil: 'load' });
      const s = {
        ok: res.ok(),
        title: await map.page.locator('h1').textContent(),
        home: await map.page.locator('a[href="../index.html"]').count()
      };
      const errors = map.consoleErrors;
      await map.browser.close();
      assert.ok(s.ok, 'map/ missing');
      assert.match(s.title, /map/i);
      assert.ok(s.home >= 1, 'no link back home');
      assert.deepStrictEqual(errors, []);
    }));

    results.push(await check('reduced transparency makes the map promo solid', async () => {
      const raw = await rawPage({ width: 1440, height: 900 });
      const cdp = await raw.page.context().newCDPSession(raw.page);
      await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
      await raw.page.goto(URL, { waitUntil: 'load' });
      const s = await raw.page.locator('.map-promo').evaluate((el) => ({
        blur: getComputedStyle(el).backdropFilter,
        bg: getComputedStyle(el).backgroundColor
      }));
      await raw.browser.close();
      assert.deepStrictEqual(s, { blur: 'none', bg: 'rgb(30, 21, 18)' });
    }));

    results.push(await check('no back-to-top button', async () => {
      assert.strictEqual(await page.locator('.back-to-top, #backToTop').count(), 0);
    }));

    results.push(await check('filters carry no counts', async () => {
      const s = await page.locator('.filter').evaluateAll((els) => ({
        badges: els.filter((el) => el.querySelector('span')).length,
        digits: els.filter((el) => /\d/.test(el.textContent)).length
      }));
      assert.deepStrictEqual(s, { badges: 0, digits: 0 });
    }));

    results.push(await check('footer wordmark is smaller with clear line spacing', async () => {
      const mark = page.locator('.footer-wordmark');
      await mark.scrollIntoViewIfNeeded();
      await page.addStyleTag({ content: '.site-header{visibility:hidden!important}' });
      await page.waitForTimeout(300);
      const fs = await mark.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      const png = await mark.screenshot();
      /* Longest ink-free band of rows between the two lines, in em. */
      const band = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        const ink = [];
        for (let y = 0; y < c.height; y++) {
          let n = 0;
          for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4] > 150) n++;
          ink.push(n > 2);
        }
        const first = ink.indexOf(true);
        const last = ink.lastIndexOf(true);
        let best = 0;
        let run = 0;
        for (let y = first; y <= last; y++) {
          run = ink[y] ? 0 : run + 1;
          best = Math.max(best, run);
        }
        return best;
      }, png.toString('base64'));
      assert.ok(fs <= 64, `font ${fs}px`);
      assert.ok(band / fs >= 0.1 && band / fs <= 0.2, `gap ${(band / fs).toFixed(3)}em`);
    }));

    results.push(await check('browser chrome colour is Espresso', async () => {
      assert.strictEqual(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#1E1512');
    }));

    results.push(await check('hover zoom survives the scroll drift', async () => {
      const card = page.locator('.destination-card').nth(1);
      await card.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      const img = card.locator('.card-media img');
      const rest = (await img.boundingBox()).width;
      await card.hover();
      await page.waitForTimeout(1400);
      const hovered = (await img.boundingBox()).width;
      await page.mouse.move(5, 450);
      assert.ok(hovered / rest > 1.03, `zoom ${(hovered / rest).toFixed(3)}`);
    }));

    results.push(await check('gallery tiles shrink on press under the tilt', async () => {
      const tile = page.locator('.gallery-item').nth(1);
      await tile.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      const b = await tile.boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForTimeout(800);
      const rest = (await tile.boundingBox()).width;
      await page.mouse.down();
      await page.waitForTimeout(400);
      const pressed = (await tile.boundingBox()).width;
      await page.mouse.up();
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      assert.ok(pressed / rest < 0.99, `press ${(pressed / rest).toFixed(3)}`);
    }));

    await browser.close();

    const phone = await createPage({ viewport: { width: 390, height: 844 } });
    results.push(await check('menu opened mid-page highlights the current section', async () => {
      await at(phone.page, 'culture');
      await phone.page.waitForTimeout(300);
      await phone.page.locator('.menu-toggle').click();
      await phone.page.waitForTimeout(300);
      assert.strictEqual(await phone.page.locator('.nav-link.is-active').getAttribute('data-nav'), 'culture');
    }));

    await phone.browser.close();

    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const promoPage = await createPage({ viewport, reducedMotion: 'reduce' });
      results.push(await check(`hero map promo links to the map at ${viewport.width}px`, async () => {
        const p = promoPage.page;
        const promo = p.locator('.hero a.map-promo');
        assert.strictEqual(await promo.count(), 1);
        assert.strictEqual(await promo.getAttribute('href'), 'map/');
        assert.strictEqual(await p.locator('.hero').getByRole('link', { name: /batangas memory/i }).count(), 1);
        assert.strictEqual(await promo.locator('button').count(), 0, 'promo has no close button');
        const s = await p.evaluate(() => {
          const box = (el) => el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' ? el.getBoundingClientRect() : null;
          const hit = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
          const promoBox = box(document.querySelector('.map-promo'));
          const title = box(document.querySelector('.hero-title'));
          return {
            opacity: getComputedStyle(document.querySelector('.map-promo')).opacity,
            tall: promoBox.height >= 44,
            onScreen: promoBox.left >= 0 && promoBox.right <= innerWidth && promoBox.top >= 0 && promoBox.bottom <= innerHeight,
            /* It heads the centred hero column, like a notification under the nav. */
            aboveTitle: promoBox.bottom <= title.top,
            noEyebrow: !document.querySelector('.hero-eyebrow') && !/katagalugan/i.test(document.querySelector('.hero').textContent),
            centred: Math.abs(promoBox.left + promoBox.width / 2 - innerWidth / 2) <= 2,
            scrollCue: Boolean(box(document.querySelector('.scroll-cue'))),
            clear: ['.hero-title', '.hero-actions', '.scroll-cue', '.hero-desc', '.site-header .nav-shell'].filter((sel) => hit(promoBox, box(document.querySelector(sel))))
          };
        });
        assert.deepStrictEqual(s, { opacity: '1', tall: true, onScreen: true, aboveTitle: true, noEyebrow: true, centred: true, scrollCue: true, clear: [] });
      }));
      await promoPage.browser.close();
    }

    /* The two stacked words get a clear gap: ink measured line by line. */
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const hero = await createPage({ viewport, reducedMotion: 'reduce' });
      results.push(await check(`hero words have breathing room at ${viewport.width}px`, async () => {
        const p = hero.page;
        await p.addStyleTag({ content: '.hero-media,.hero-scrim,.site-header,.map-promo,.hero-desc,.hero-actions,.scroll-cue{visibility:hidden!important}' });
        await p.waitForTimeout(80);
        const box = await p.locator('.hero-title').boundingBox();
        const fs = await p.locator('.hero-title').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
        const ext = [];
        for (const n of [1, 2]) {
          const tag = await p.addStyleTag({ content: `.hero-line:not(:nth-child(${n})){visibility:hidden!important}` });
          await p.waitForTimeout(80);
          const png = await p.screenshot({ clip: { x: box.x, y: box.y - 40, width: box.width, height: box.height + 80 } });
          await tag.evaluate((el) => el.remove());
          ext.push(await p.evaluate(async (b64) => {
            const img = new Image();
            img.src = `data:image/png;base64,${b64}`;
            await img.decode();
            const c = document.createElement('canvas');
            c.width = img.width;
            c.height = img.height;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0);
            const d = ctx.getImageData(0, 0, c.width, c.height).data;
            let top = -1;
            let bottom = -1;
            for (let y = 0; y < c.height; y++) {
              let ink = 0;
              for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4] > 150) ink++;
              if (ink > 2) { if (top < 0) top = y; bottom = y; }
            }
            return [top, bottom];
          }, png.toString('base64')));
        }
        const gap = (ext[1][0] - ext[0][1]) / fs;
        assert.ok(gap >= 0.1 && gap <= 0.2, `gap ${gap.toFixed(3)}em`);
      }));
      await hero.browser.close();
    }

    /* Dark mode. */
    const contrastScan = (scope) => {
      const parse = (c) => (c.match(/[\d.]+/g) || []).map(Number);
      const over = (top, base) => {
        const a = top.length > 3 ? top[3] : 1;
        return [0, 1, 2].map((i) => top[i] * a + base[i] * (1 - a));
      };
      const lum = (rgb) => {
        const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const backdrop = (el) => {
        const layers = [];
        for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
          const bg = parse(getComputedStyle(node).backgroundColor);
          if (bg.length && (bg.length === 3 || bg[3] > 0)) layers.push(bg);
          if (bg.length === 3 || bg[3] === 1) break;
        }
        return layers.reverse().reduce((base, layer) => over(layer, base), [30, 21, 18]);
      };
      const out = new Set();
      document.querySelectorAll(scope).forEach((el) => {
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        const cs = getComputedStyle(el);
        if (!own || cs.display === 'none' || cs.visibility === 'hidden' || !el.getClientRects().length || el.closest('[aria-hidden="true"]')) return;
        const bg = backdrop(el);
        const fg = over(parse(cs.color), bg);
        const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
        const ratio = (hi + 0.05) / (lo + 0.05);
        const large = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700);
        if (ratio < (large ? 3 : 4.5)) out.add(`${el.className || el.tagName}:${ratio.toFixed(2)}`);
      });
      return [...out];
    };

    const dark = await createPage();
    const dp = dark.page;
    results.push(await check('navbar has a 44px dark mode toggle', async () => {
      const t = dp.locator('.nav-shell .theme-toggle');
      assert.strictEqual(await t.count(), 1);
      assert.strictEqual(await dp.getByRole('button', { name: /dark mode/i }).count(), 1);
      assert.strictEqual(await t.getAttribute('aria-pressed'), 'false');
      const b = await t.boundingBox();
      assert.ok(b.width >= 44 && b.height >= 44, `${b.width}x${b.height}`);
    }));

    results.push(await check('dark mode turns light sections Espresso with Roast cards', async () => {
      await at(dp, 'destinations');
      await dp.locator('.theme-toggle').click();
      await dp.waitForTimeout(600);
      const s = await dp.evaluate(() => ({
        theme: document.documentElement.dataset.theme,
        pressed: document.querySelector('.theme-toggle').getAttribute('aria-pressed'),
        section: getComputedStyle(document.getElementById('destinations')).backgroundColor,
        text: getComputedStyle(document.getElementById('destinations')).color,
        card: getComputedStyle(document.querySelector('.destination-card')).backgroundColor,
        planner: getComputedStyle(document.querySelector('.planner')).backgroundColor,
        capsule: getComputedStyle(document.querySelector('.nav-shell'), '::before').backgroundColor
      }));
      assert.deepStrictEqual(s, {
        theme: 'dark',
        pressed: 'true',
        section: 'rgb(30, 21, 18)',
        text: CREMA,
        card: 'rgb(58, 38, 32)',
        planner: 'rgb(58, 38, 32)',
        capsule: 'rgba(30, 21, 18, 0.45)'
      });
    }));

    results.push(await check('dark mode text meets contrast', async () => {
      await dp.waitForTimeout(400);
      const bad = await dp.evaluate(contrastScan, '[data-tone="light"] *');
      await dp.locator('[data-open-destination="taal"]').first().click();
      await dp.waitForTimeout(500);
      const modal = await dp.evaluate(contrastScan, '#destinationModal *');
      await dp.keyboard.press('Escape');
      await dp.waitForTimeout(300);
      assert.deepStrictEqual([...bad, ...modal], []);
    }));

    results.push(await check('dark mode uses palette colours only', async () => {
      const bad = await dp.evaluate(() => {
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

    results.push(await check('dark mode choice survives a reload', async () => {
      await dp.reload({ waitUntil: 'load' });
      assert.strictEqual(await dp.evaluate(() => document.documentElement.dataset.theme), 'dark');
      await dp.locator('.theme-toggle').click();
      await dp.reload({ waitUntil: 'load' });
      assert.strictEqual(await dp.evaluate(() => document.documentElement.dataset.theme), 'light');
    }));
    await dark.browser.close();

    results.push(await check('dark mode follows the system setting by default', async () => {
      const sys = await createPage({ colorScheme: 'dark' });
      const s = await sys.page.evaluate(() => ({
        theme: document.documentElement.dataset.theme,
        pressed: document.querySelector('.theme-toggle') && document.querySelector('.theme-toggle').getAttribute('aria-pressed')
      }));
      await sys.browser.close();
      assert.deepStrictEqual(s, { theme: 'dark', pressed: 'true' });
    }));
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
