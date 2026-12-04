const { assert, createPage, check } = require('./helpers');

(async () => {
  const results = [];

  const motion = await createPage({ viewport: { width: 1440, height: 900 } });
  const bounds = await motion.page.evaluate(() => {
    const scene = document.querySelector('#province .story-scene');
    const rect = scene.getBoundingClientRect();
    return { top: rect.top + window.scrollY, height: rect.height };
  });
  await motion.page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), bounds.top + bounds.height * 0.5);
  await motion.page.waitForTimeout(600);

  results.push(await check('hero lifts into a card with motion allowed', async () => {
    await motion.page.evaluate(() => window.scrollTo({ top: document.getElementById('home').offsetHeight * 0.5, behavior: 'instant' }));
    await motion.page.waitForTimeout(200);
    const transform = await motion.page.locator('.hero .scene-visual').evaluate((el) => getComputedStyle(el).transform);
    await motion.page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), bounds.top + bounds.height * 0.5);
    await motion.page.waitForTimeout(600);
    assert.notStrictEqual(transform, 'none');
  }));

  results.push(await check('display headings rise line by line', async () => {
    const lines = await motion.page.evaluate(() => ({
      shown: [...document.querySelectorAll('#province .display .line-inner')].map((el) => getComputedStyle(el).transform),
      waiting: getComputedStyle(document.querySelector('.closing-title .line-inner')).transform
    }));
    assert.ok(lines.shown.length >= 2, `${lines.shown.length} province lines`);
    /* Shown lines have risen to (within a pixel of) their resting place. */
    lines.shown.forEach((t) => assert.ok(t === 'none' || Math.abs(Number(t.split(',')[5].replace(')', ''))) < 1, `shown line at ${t}`));
    assert.notStrictEqual(lines.waiting, 'none');
  }));
  results.push(await check('no console errors with motion allowed', async () => {
    assert.deepStrictEqual(motion.consoleErrors, []);
  }));
  await motion.browser.close();

  const reduced = await createPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });

  results.push(await check('motion class disabled under reduced motion', async () => {
    assert.strictEqual(await reduced.page.evaluate(() => document.documentElement.classList.contains('has-story')), false);
  }));

  results.push(await check('all steps fully visible under reduced motion', async () => {
    const hidden = await reduced.page.locator('.scene-step').evaluateAll((steps) =>
      steps.filter((step) => Number(getComputedStyle(step).opacity) < 0.99).length
    );
    assert.strictEqual(hidden, 0);
  }));

  results.push(await check('no parallax under reduced motion', async () => {
    const transform = await reduced.page.locator('#experiences .scene-visual img').first().evaluate((el) => getComputedStyle(el).transform);
    assert.strictEqual(transform, 'none');
  }));

  results.push(await check('no scroll snapping under reduced motion', async () => {
    const snap = await reduced.page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType);
    assert.strictEqual(snap, 'none');
  }));
  results.push(await check('no console errors under reduced motion', async () => {
    assert.deepStrictEqual(reduced.consoleErrors, []);
  }));
  await reduced.browser.close();

  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} motion checks passed`);
  process.exit(passed === results.length ? 0 : 1);
})();
