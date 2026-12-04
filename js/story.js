/* ==========================================================================
   Barako Trails — scroll scene state engine
   --------------------------------------------------------------------------
   Owns scroll-driven scene state and the navbar's tone and chapter.
   Navigation links, filters, planner, dialogs, and the lightbox remain in
   js/script.js.

   Writes:
     #siteHeader[data-tone]            (always, even with reduced motion)
     .nav-chapter-num / -name text      (always)
     body[data-past-hero]               (always)
     html.has-story
     body[data-active-chapter]
     body style="--story-progress: <0–1>"
     .story-scene[data-active-step] style="--scene-progress: <0–1>"
     .scene-step.is-active
     .hero style="--hero-lift: <0–1>"
   ========================================================================== */

(() => {
  'use strict';

  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---- Navbar: tone of the section beneath, current chapter, past hero ---- */
  const header = document.getElementById('siteHeader');
  const capsule = header && header.querySelector('.nav-shell');
  const toned = Array.from(document.querySelectorAll('main > section[data-tone], footer[data-tone]'));
  const hero = document.getElementById('home');
  const chapterButton = document.querySelector('.nav-chapter');
  const chapterNum = document.querySelector('.nav-chapter-num');
  const chapterName = document.querySelector('.nav-chapter-name');

  function updateNav() {
    navTicking = false;
    if (!capsule) return;

    const box = capsule.getBoundingClientRect();
    const middle = box.top + box.height / 2;
    const section = toned.find((el) => {
      const rect = el.getBoundingClientRect();
      return rect.top <= middle && rect.bottom > middle;
    });

    if (section) {
      header.dataset.tone = section.dataset.tone;
      /* The footer has no scene, so it keeps the closing chapter. */
      const scene = section.querySelector('.story-scene[data-chapter]');
      if (scene && chapterNum && chapterName) {
        const [num, ...name] = scene.dataset.chapter.split(' ');
        chapterNum.textContent = num;
        chapterName.textContent = name.join(' ');
      }
    }

    document.body.toggleAttribute('data-past-hero', Boolean(hero) && hero.getBoundingClientRect().bottom < box.bottom);
  }

  let navTicking = false;
  function requestNavUpdate() {
    if (navTicking) return;
    navTicking = true;
    window.requestAnimationFrame(updateNav);
  }

  ['scroll', 'resize', 'hashchange', 'load'].forEach((type) => {
    window.addEventListener(type, requestNavUpdate, { passive: true });
  });
  updateNav();

  if (chapterButton) {
    chapterButton.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    });
  }

  /* ---- Scene engine: only when motion is allowed ---- */
  if (reduceMotion.matches) return;

  const scenes = Array.from(document.querySelectorAll('.story-scene'));
  if (!scenes.length) return;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  root.classList.add('has-story');

  function computeSceneProgress(scene) {
    const rect = scene.getBoundingClientRect();
    const scrollable = Math.max(rect.height - window.innerHeight, 1);
    return clamp(-rect.top / scrollable, 0, 1);
  }

  function setSceneState(scene, progress, activeStep) {
    scene.style.setProperty('--scene-progress', progress.toFixed(4));
    scene.dataset.activeStep = String(activeStep);

    scene.querySelectorAll('.scene-step').forEach((step, index) => {
      step.classList.toggle('is-active', index === activeStep);
    });
  }

  function setActiveChapter(chapter) {
    if (document.body.dataset.activeChapter === chapter) return;
    document.body.dataset.activeChapter = chapter;
  }

  function update() {
    const viewportCenter = window.innerHeight / 2;
    let chapterAtCenter = '';
    let progressAtCenter = 0;

    scenes.forEach((scene) => {
      const rect = scene.getBoundingClientRect();
      const progress = computeSceneProgress(scene);
      const steps = Array.from(scene.querySelectorAll('.scene-step'));

      /* The step with the most visible area owns the scene. Center distance
         only breaks ties, so tall grids stay readable when they fill the view. */
      let activeStep = 0;
      let bestScore = -Infinity;
      steps.forEach((step, index) => {
        const stepRect = step.getBoundingClientRect();
        const visible = Math.max(0, Math.min(stepRect.bottom, window.innerHeight) - Math.max(stepRect.top, 0));
        const centerDistance = Math.abs(stepRect.top + stepRect.height / 2 - viewportCenter);
        const score = visible - centerDistance / 10000;
        if (score > bestScore) {
          bestScore = score;
          activeStep = index;
        }
      });

      setSceneState(scene, progress, activeStep);

      if (rect.top <= viewportCenter && rect.bottom >= viewportCenter) {
        chapterAtCenter = scene.dataset.chapter || '';
        progressAtCenter = progress;
      }
    });

    if (chapterAtCenter) setActiveChapter(chapterAtCenter);

    /* Hero lift: 0 at rest, 1 once the hero has scrolled fully away. */
    if (hero) {
      const heroRect = hero.getBoundingClientRect();
      hero.style.setProperty('--hero-lift', clamp(-heroRect.top / Math.max(heroRect.height, 1), 0, 1).toFixed(4));
    }

    const scrollable = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    document.body.style.setProperty('--story-progress', clamp(window.scrollY / scrollable, 0, 1).toFixed(4));
    document.body.style.setProperty('--active-progress', progressAtCenter.toFixed(4));

    ticking = false;
  }

  let ticking = false;
  function requestUpdate() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  }

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  window.addEventListener('load', requestUpdate);
  update();
})();
