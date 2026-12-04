/* ==========================================================================
   Barako Trails — Batangas tourism site
   js/script.js
   --------------------------------------------------------------------------
   Vanilla JavaScript only. No dependencies, no build step.

   Contents
   01. Helpers & shared state
   02. Active link & theme
   03. Mobile navigation
   04. Smooth anchor scrolling & active section
   05. Reveal-on-scroll
   06. Destination filtering
   07. Destination detail modal
   08. Interactive trip planner
   09. Gallery lightbox
   10. Photo credits & footer year
   ========================================================================== */

(() => {
  'use strict';

  /* ==========================================================================
     01. Helpers & shared state
     ========================================================================== */

  const $ = (selector, context = document) => context.querySelector(selector);
  const $$ = (selector, context = document) => Array.from(context.querySelectorAll(selector));

  const STORAGE_KEY = 'barako-trails-planner';

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const prefersReducedMotion = () => motionQuery.matches;
  const supportsDialog =
    typeof HTMLDialogElement !== 'undefined' &&
    typeof HTMLDialogElement.prototype.showModal === 'function';


  const header = $('#siteHeader');

  /* Keep the page from scrolling behind any open dialog. */
  function syncScrollLock() {
    const hasOpenDialog = Boolean(document.querySelector('dialog[open]'));
    document.body.classList.toggle('modal-open', hasOpenDialog);
  }

  let savedScrollY = 0;

  function openDialog(dialog, trigger) {
    if (!dialog || dialog.open) return;

    savedScrollY = window.scrollY;
    dialog._trigger = trigger || document.activeElement;

    if (supportsDialog) {
      dialog.showModal();
      syncScrollLock();
    } else {
      dialog.setAttribute('open', '');
      document.body.classList.add('modal-open');
    }
  }

  function closeDialog(dialog) {
    if (!dialog || !dialog.open) return;

    const trigger = dialog._trigger;
    dialog._trigger = null;

    if (supportsDialog) {
      dialog.close();
      syncScrollLock();
    } else {
      dialog.removeAttribute('open');
      syncScrollLock();
    }

    window.scrollTo({ top: savedScrollY, left: 0, behavior: 'instant' });

    if (trigger && typeof trigger.focus === 'function' && document.contains(trigger)) {
      window.setTimeout(() => {
        if (dialog.open) return;
        trigger.focus({ preventScroll: true });
      }, 0);
    }
  }


  /* Native dialogs restore focus on close. This also handles backdrop clicks
     and keeps the scroll lock in sync for every dialog on the page. */
  $$('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeDialog(dialog);
    });

    /* Chrome fires `cancel` for Escape but may not follow it with `close`.
       Take over the close so focus and the scroll lock are always restored. */
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeDialog(dialog);
    });

    dialog.addEventListener('close', () => {
      syncScrollLock();
    });
  });

  $$('[data-close-modal]').forEach((button) => {
    button.addEventListener('click', () => closeDialog(button.closest('dialog')));
  });

  /* ==========================================================================
     02. Active link & theme
     ========================================================================== */

  /* Theme: the <head> script set html[data-theme] before the first paint.
     The toggle saves an explicit choice; without one the page follows the
     system setting, live. */
  const THEME_KEY = 'barako-trails-theme';
  const themeToggle = $('#themeToggle');
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  function savedTheme() {
    try {
      return localStorage.getItem(THEME_KEY);
    } catch (error) {
      return null;
    }
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    if (themeToggle) themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
  }

  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch (error) {
        /* Storage blocked (private mode): the choice lasts for this visit. */
      }
    });
  }

  darkQuery.addEventListener('change', (event) => {
    if (!savedTheme()) applyTheme(event.matches ? 'dark' : 'light');
  });

  let scrollTicking = false;

  function updateActiveNav(scrollTop) {
    const navLinks = $$('.nav-link');
    const sections = navLinks
      .map((link) => ({
        link,
        section: document.getElementById(link.dataset.nav)
      }))
      .filter((item) => item.section);

    if (!sections.length) return;

    const headerOffset = (header ? header.offsetHeight : 0) + Math.min(window.innerHeight * 0.18, 140);
    let current = sections[0].link;

    sections.forEach((item) => {
      if (item.section.getBoundingClientRect().top <= headerOffset) {
        current = item.link;
      }
    });

    /* Make the final section active when the page is scrolled to the end. */
    const atPageEnd =
      window.innerHeight + scrollTop >= document.documentElement.scrollHeight - 4;
    if (atPageEnd) current = sections[sections.length - 1].link;

    navLinks.forEach((link) => {
      const isActive = link === current;
      link.classList.toggle('is-active', isActive);

      if (isActive) {
        link.setAttribute('aria-current', 'true');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function updateScrollUI() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;

    /* The open menu fixes the body, collapsing scrollHeight: the last link
       would look current. Keep the highlight from before it opened. */
    if (!document.body.classList.contains('nav-open')) updateActiveNav(scrollTop);
    scrollTicking = false;
  }

  function requestScrollUpdate() {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(updateScrollUI);
  }

  window.addEventListener('scroll', requestScrollUpdate, { passive: true });
  window.addEventListener('resize', requestScrollUpdate, { passive: true });

  /* ==========================================================================
     03. Mobile navigation
     ========================================================================== */

  const nav = $('#primaryNav');
  const menuToggle = $('#menuToggle');
  let navScrollY = 0;

  function openMobileNav() {
    if (!nav || !menuToggle) return;

    navScrollY = window.scrollY;
    document.body.style.top = `-${navScrollY}px`;
    document.body.classList.add('nav-open');
    menuToggle.setAttribute('aria-expanded', 'true');
    menuToggle.setAttribute('aria-label', 'Close menu');

    /* Wait for the visibility transition to begin before moving focus;
       browsers can refuse focus on a still-hidden element. */
    const firstLink = $('.nav-link', nav);
    if (firstLink) {
      window.setTimeout(() => firstLink.focus({ preventScroll: true }), 80);
    }
  }

  function closeMobileNav(restoreFocus = true) {
    if (!menuToggle || !document.body.classList.contains('nav-open')) return;

    document.body.classList.remove('nav-open');
    document.body.style.top = '';
    window.scrollTo({ top: navScrollY, left: 0, behavior: 'instant' });
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Open menu');

    if (restoreFocus) menuToggle.focus({ preventScroll: true });
  }

  if (menuToggle && nav) {
    menuToggle.addEventListener('click', () => {
      if (document.body.classList.contains('nav-open')) {
        closeMobileNav();
      } else {
        openMobileNav();
      }
    });

    /* Keep keyboard focus inside the open menu. The header contains the
       brand, navigation, and close button in their natural tab order. */
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab' || !document.body.classList.contains('nav-open')) return;

      /* visibility: hidden keeps an offsetParent but cannot take focus. */
      const focusable = $$('a[href], button:not([disabled])', header).filter(
        (element) => element.offsetParent !== null && getComputedStyle(element).visibility !== 'hidden'
      );

      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('nav-open')) {
      /* A native dialog handles its own Escape key first. */
      if (!document.querySelector('dialog[open]')) closeMobileNav();
    }
  });

  /* ==========================================================================
     04. Smooth anchor scrolling & active section
     ========================================================================== */

  function getHeaderOffset() {
    return (header ? header.offsetHeight : 76) + 14;
  }

  /* Layout position without scroll-linked transforms still applied to scenes. */
  function getDocumentTop(element) {
    let top = 0;
    let node = element;

    while (node) {
      top += node.offsetTop;
      node = node.offsetParent;
    }

    return top;
  }

  function scrollToElement(element) {
    if (!element) return;

    /* Sections land with their top under the floating header (their own
       padding clears it), so the header takes the section's tone. */
    const offset = element.matches('main > section, .site-footer') ? 0 : getHeaderOffset();
    const top = getDocumentTop(element) - offset;

    window.scrollTo({
      top: Math.max(0, top),
      behavior: prefersReducedMotion() ? 'auto' : 'smooth'
    });
  }

  function scrollToHash(hash, updateHistory = true) {
    if (!hash || hash === '#' || hash.length < 2) return;

    const target = document.getElementById(hash.slice(1));
    if (!target) return;

    if (hash === '#home') {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth'
      });
    } else {
      scrollToElement(target);
    }

    if (updateHistory && window.history && history.pushState) {
      history.pushState(null, '', hash);
    }
  }

  $$('a[href^="#"]').forEach((link) => {
    /* The skip link should keep its native focus behaviour. */
    if (link.classList.contains('skip-link')) return;

    link.addEventListener('click', (event) => {
      const hash = link.getAttribute('href');
      if (!hash || hash === '#' || hash.length < 2) return;

      const target = document.getElementById(hash.slice(1));
      if (!target) return;

      event.preventDefault();

      const menuWasOpen = document.body.classList.contains('nav-open');

      if (menuWasOpen) {
        closeMobileNav(false);

        /* Move focus out of the overlay and into the destination section. */
        target.setAttribute('tabindex', '-1');
        window.setTimeout(() => target.focus({ preventScroll: true }), 120);
      }

      scrollToHash(hash);
    });
  });

  window.addEventListener('popstate', () => {
    if (window.location.hash) {
      scrollToHash(window.location.hash, false);
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  });

  /* ==========================================================================
     05. Reveal-on-scroll
     ========================================================================== */

  const revealElements = $$('[data-reveal]');

  /* Wrap each <br>-separated chunk of a heading in .line > .line-inner so the
     lines can rise one after another. <em> and text stay inside their chunk. */
  function splitLines(heading) {
    if (heading.querySelector('.line')) return;

    const chunks = [[]];
    Array.from(heading.childNodes).forEach((node) => {
      if (node.nodeName === 'BR') chunks.push([]);
      else chunks[chunks.length - 1].push(node);
    });

    heading.textContent = '';
    chunks
      .filter((nodes) => nodes.some((node) => node.textContent.trim()))
      .forEach((nodes, index) => {
        const line = document.createElement('span');
        const inner = document.createElement('span');
        line.className = 'line';
        inner.className = 'line-inner';
        inner.style.setProperty('--line-index', index);
        nodes.forEach((node) => inner.append(node));
        line.append(inner);
        heading.append(line);
      });
  }

  $$('.display, .closing-title').forEach(splitLines);

  /* A gentle stagger for elements that share a grid or list. A custom
     property, so it delays only the reveal, never hover or press feedback. */
  $$('.culture-chapters, .food-grid, .guide-facts').forEach((group) => {
    const children = Array.from(group.children).filter((child) =>
      child.hasAttribute('data-reveal')
    );

    children.forEach((child, index) => {
      child.style.setProperty('--reveal-delay', `${Math.min(index * 70, 280)}ms`);
    });
  });

  if ('IntersectionObserver' in window && !prefersReducedMotion()) {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;

          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      {
        threshold: 0.1,
        rootMargin: '0px 0px -7% 0px'
      }
    );

    revealElements.forEach((element) => revealObserver.observe(element));
  } else {
    revealElements.forEach((element) => element.classList.add('is-visible'));
  }

  /* ==========================================================================
     06. Destination filtering
     ========================================================================== */

  const destinationGrid = $('#destinationGrid');
  const filterButtons = $$('.filter');
  const destinationCards = destinationGrid
    ? $$('.destination-card', destinationGrid)
    : [];
  const filterCount = $('#filterCount');

  /* No view transition here: Chrome sends every tap during one to <html>,
     so a quick second tap would be lost. Cards settle in instead. */
  function setDestinationFilter(filter) {
    if (!destinationGrid) return;

    const matching =
      filter === 'all'
        ? destinationCards
        : destinationCards.filter((card) => card.dataset.category === filter);

    destinationCards.forEach((card) => {
      card.hidden = !matching.includes(card);
      card.classList.remove('is-animating');
      card.style.animationDelay = '';
    });

    destinationGrid.dataset.visible = String(matching.length);

    filterButtons.forEach((button) => {
      const isActive = button.dataset.filter === filter;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });

    if (filterCount) {
      filterCount.textContent = `Showing ${matching.length} destination${
        matching.length === 1 ? '' : 's'
      }`;
    }

    if (!prefersReducedMotion()) {
      matching.forEach((card, index) => {
        /* Force a fresh animation each time the filter changes. */
        card.classList.remove('is-animating');
        void card.offsetWidth;
        card.style.animationDelay = `${index * 55}ms`;
        card.classList.add('is-animating');
      });
    }
  }

  if (destinationGrid) {
    

    filterButtons.forEach((button) => {
      button.addEventListener('click', () => {
        setDestinationFilter(button.dataset.filter || 'all');
      });
    });

    destinationCards.forEach((card) => {
      card.addEventListener('animationend', () => {
        card.classList.remove('is-animating');
        card.style.animationDelay = '';
      });
    });
  }

  /* Card tilt: a slight 3D lean toward the cursor on desktop pointers. */
  const tiltQuery = window.matchMedia('(hover: hover) and (pointer: fine)');

  if (tiltQuery.matches && !prefersReducedMotion()) {
    const MAX_TILT = 3;

    $$('.destination-card, .food-card, .gallery-item').forEach((card) => {
      let frame = 0;

      card.addEventListener('pointermove', (event) => {
        const rect = card.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;

        window.cancelAnimationFrame(frame);
        frame = window.requestAnimationFrame(() => {
          card.style.setProperty('--tilt-x', `${(x * 2 * MAX_TILT).toFixed(2)}deg`);
          card.style.setProperty('--tilt-y', `${(-y * 2 * MAX_TILT).toFixed(2)}deg`);
        });
      });

      card.addEventListener('pointerleave', () => {
        window.cancelAnimationFrame(frame);
        card.style.removeProperty('--tilt-x');
        card.style.removeProperty('--tilt-y');
      });
    });
  }

  /* ==========================================================================
     07. Destination detail modal
     ========================================================================== */

  const destinations = {
    taal: {
      plannerValue: 'nature',
      tag: 'Nature',
      location: 'Talisay · Taal Lake',
      title: 'Taal Volcano',
      image: 'assets/images/dest-taal.jpg',
      alt: 'The crater of Taal Volcano surrounded by Taal Lake',
      desc: 'Taal Volcano is an active volcano at the centre of Taal Lake. The volcano island is a Permanent Danger Zone and may be closed to visitors during restrictions — the classic experience is viewing the caldera and lake from safe lakeshore towns and ridge roads.',
      highlights: [
        'Lakeshore views from Talisay and Agoncillo',
        'Taal Heritage Town, a short drive away',
        'Soft early-morning light over the caldera',
        'Check PHIVOLCS and local advisories before travelling'
      ],
      note: 'Taal Volcano Island is a Permanent Danger Zone. Do not enter closed areas; follow PHIVOLCS and local government advisories at all times.'
    },

    laiya: {
      plannerValue: 'beach',
      tag: 'Beaches',
      location: 'San Juan · Tayabas Bay',
      title: 'Laiya Beach',
      image: 'assets/images/dest-laiya.jpg',
      alt: 'The long sandy shoreline of Laiya Beach in San Juan, Batangas',
      desc: "Laiya is San Juan's long beachfront on Tayabas Bay: a gentle curve of sand backed by resorts and coconut palms. It is an easy coastal base for swimming, shoreline walks, and slow sunsets.",
      highlights: [
        'Swimming and long shoreline walks',
        'Resorts, inns, and homestay stays',
        'Sunset over Tayabas Bay',
        'Day trips toward Calayo and Nasugbu'
      ],
      note: 'Weekends and holidays can be busy. Book stays ahead and confirm current rates directly with your accommodation.'
    },

    masasa: {
      plannerValue: 'beach',
      tag: 'Beaches',
      location: 'Tingloy · Maricaban Island',
      title: 'Masasa Beach',
      image: 'assets/images/dest-masasa.jpg',
      alt: 'Clear turquoise water and pale sand at Masasa Beach, Tingloy',
      desc: 'Masasa Beach sits on Maricaban Island in Tingloy, reached by boat from the mainland. Its clear shallows and pale sand make it a favourite for snorkelling, swimming, and unhurried island days.',
      highlights: [
        'Snorkelling and swimming in clear water',
        'A short boat crossing from the mainland',
        'Island walks and quiet viewpoints',
        'Bring cash and carry your rubbish out'
      ],
      note: 'Boat crossings depend on weather and coast guard clearance. Confirm schedules and return times locally before you set out.'
    },

    fortune: {
      plannerValue: 'nature',
      tag: 'Nature',
      location: 'Nasugbu · Batangas',
      title: 'Fortune Island',
      image: 'assets/images/dest-fortune.jpg',
      alt: 'The ruined lighthouse and limestone cliffs of Fortune Island in Nasugbu',
      desc: 'Fortune Island lies off Nasugbu, known for limestone cliffs, a ruined lighthouse, and clear water. It is usually visited as a day trip by boat, with time for swimming, snorkelling, and photography.',
      highlights: [
        'The ruined lighthouse and limestone cliffs',
        'Swimming and snorkelling',
        'Boat day trips from Nasugbu',
        'Bring reef-safe sunscreen and drinking water'
      ],
      note: 'There are no overnight facilities on the island. Trips depend on sea conditions; arrange your boat and return time locally.'
    },

    batulao: {
      plannerValue: 'mountain',
      tag: 'Mountains',
      location: 'Nasugbu · Batangas',
      title: 'Mt. Batulao',
      image: 'assets/images/dest-batulao.jpg',
      alt: 'The rolling green ridges of Mt. Batulao in Nasugbu, Batangas',
      desc: "Mt. Batulao in Nasugbu is one of Batangas' best-known day hikes: a sequence of rolling green ridges with exposed sections and wide views. The trail can be hot and busy on weekends.",
      highlights: [
        'Ridge-line hiking and wide views',
        'Early starts and cooler morning air',
        'Trailhead registration and local guides',
        'Views toward the coast and Taal'
      ],
      note: 'Register at the trailhead, hike with a guide where required, and check the weather before setting out. Leave no trace.'
    },

    maculot: {
      plannerValue: 'mountain',
      tag: 'Mountains',
      location: 'Cuenca · Batangas',
      title: 'Mt. Maculot',
      image: 'assets/images/dest-maculot.jpg',
      alt: 'Mount Maculot rising above the fields of Cuenca, Batangas',
      desc: 'Mt. Maculot rises above Cuenca and is famous for the Rockies, a rock formation with Taal Lake spread out below. The climb is steep and exposed in places; the mountain also has cultural and religious significance for locals.',
      highlights: [
        'The Rockies viewpoint',
        'Views over Taal Lake and the surrounding towns',
        'Day hikes and camping',
        'Respect local customs and closures'
      ],
      note: 'Some sections are exposed and can be dangerous in wet weather. Go with a registered guide and follow local trail rules.'
    },

    caleruega: {
      plannerValue: 'heritage',
      tag: 'Heritage',
      location: 'Nasugbu · Batangas',
      title: 'Caleruega Church',
      image: 'assets/images/dest-caleruega.jpg',
      alt: 'The stone facade of Caleruega Church in Nasugbu, Batangas',
      desc: 'Caleruega is a hilltop retreat and chapel complex in Nasugbu, known for its gardens, stone chapel, and quiet paths. It is a place for reflection rather than a conventional tourist stop.',
      highlights: [
        'The Chapel of Transfiguration',
        'Garden paths and hilltop viewpoints',
        'Quiet spaces for reflection',
        'Check opening hours and visitor rules'
      ],
      note: 'This is an active retreat and worship site. Dress respectfully, keep noise low, and confirm visiting hours before you go.'
    },

    verde: {
      plannerValue: 'nature',
      tag: 'Nature',
      location: 'Batangas City · Verde Island Passage',
      title: 'Verde Island',
      image: 'assets/images/dest-verde.jpg',
      alt: 'Verde Island seen across the water from Batangas Bay',
      desc: 'Verde Island sits in the Verde Island Passage, a strait celebrated for exceptional marine biodiversity. The island is reached by boat and is a destination for diving and snorkelling rather than resort tourism.',
      highlights: [
        'Diving and snorkelling in the Verde Island Passage',
        'Boat trips from Batangas City',
        'Fishing communities and island walks',
        'Marine-protected area etiquette'
      ],
      note: 'Trips depend on weather and local arrangements. Never anchor on coral, and follow the guidance of your dive operator and local boat crew.'
    }
  };

  const destinationModal = $('#destinationModal');
  const destinationImage = $('#destinationImage');
  const destinationTag = $('#destinationTag');
  const destinationLocation = $('#destinationLocation');
  const destinationTitle = $('#destinationTitle');
  const destinationDesc = $('#destinationDesc');
  const destinationHighlights = $('#destinationHighlights');
  const destinationNote = $('#destinationNote');
  const planFromDestination = $('#planFromDestination');

  let activeDestination = null;

  function renderDestination(id) {
    const destination = destinations[id];
    if (!destination || !destinationModal) return;

    activeDestination = id;

    if (destinationImage) {
      destinationImage.src = destination.image;
      destinationImage.alt = destination.alt;
    }

    if (destinationTag) destinationTag.textContent = destination.tag;
    if (destinationLocation) destinationLocation.textContent = destination.location;
    if (destinationTitle) destinationTitle.textContent = destination.title;
    if (destinationDesc) destinationDesc.textContent = destination.desc;
    if (destinationNote) destinationNote.textContent = destination.note;

    if (destinationHighlights) {
      destinationHighlights.replaceChildren();

      destination.highlights.forEach((highlight) => {
        const item = document.createElement('li');
        item.textContent = highlight;
        destinationHighlights.append(item);
      });
    }

    destinationModal.scrollTop = 0;
  }

  $$('[data-open-destination]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = button.dataset.openDestination;
      if (!destinations[id]) return;

      renderDestination(id);
      openDialog(destinationModal, button);
    });
  });

  if (planFromDestination) {
    planFromDestination.addEventListener('click', () => {
      if (!activeDestination) return;

      const destination = destinations[activeDestination];
      const landscapeInput = $(`input[name="landscape"][value="${destination.plannerValue}"]`);

      if (landscapeInput) {
        landscapeInput.checked = true;
        renderItinerary({ animate: true });
      }

      /* Do not pull focus back to the card that opened the modal. */
      if (destinationModal) destinationModal._trigger = null;
      closeDialog(destinationModal);

      scrollToElement($('#tripPlanner'));

      if (landscapeInput) {
        window.setTimeout(() => landscapeInput.focus({ preventScroll: true }), 350);
      }
    });
  }

  /* ==========================================================================
     08. Interactive trip planner
     ========================================================================== */

  const plannerForm = $('#tripPlanner');
  const plannerResult = $('#plannerResult');

  const dayMeta = {
    short: { label: '1–2 days', title: '1–2 day', count: 2 },
    mid: { label: '3–4 days', title: '3–4 day', count: 3 },
    long: { label: '5+ days', title: '5+ day', count: 5 }
  };

  const landscapeMeta = {
    beach: { title: 'coastal escape' },
    mountain: { title: 'mountain escape' },
    heritage: { title: 'heritage trail' },
    nature: { title: 'lake and island route' },
    food: { title: 'flavour trail' }
  };

  const paceMeta = {
    slow: {
      label: 'Slow & scenic',
      tip: 'Leave room between stops. The best moments here are usually the unplanned ones.'
    },
    balanced: {
      label: 'Balanced',
      tip: 'A mix of movement and rest, with one flexible afternoon to follow your curiosity.'
    },
    adventure: {
      label: 'Adventure-led',
      tip: 'Start early, pack light, and keep an eye on sea and trail conditions. Build in a backup plan.'
    }
  };

  const itineraries = {
    beach: {
      short: [
        { name: 'Laiya Beach', detail: 'San Juan · calm water and an easy shoreline' },
        { name: 'Masasa Beach', detail: 'Tingloy · a short boat ride to a quieter shore' }
      ],
      mid: [
        { name: 'Laiya Beach', detail: 'San Juan · settle in, swim, and stay for sunset' },
        { name: 'Masasa Beach', detail: 'Tingloy · snorkel the shallows and walk the far shore' },
        { name: 'Fortune Island', detail: 'Nasugbu · cliffs, ruins, and clear water' }
      ],
      long: [
        { name: 'Laiya Beach', detail: 'San Juan · two unhurried nights by the bay' },
        { name: 'Calayo Beach', detail: 'Nasugbu · a slower, less developed stretch of coast' },
        { name: 'Masasa Beach', detail: 'Tingloy · an early boat and a full island day' },
        { name: 'Anilao', detail: 'Mabini · snorkel or dive the Verde Island Passage' },
        { name: 'Fortune Island', detail: 'Nasugbu · end with cliffs and a ruined lighthouse' }
      ]
    },

    mountain: {
      short: [
        { name: 'Mt. Batulao', detail: 'Nasugbu · rolling ridges on an exposed day trail' },
        { name: 'Taal Lake viewpoint', detail: 'Agoncillo · a slow finish above the water' }
      ],
      mid: [
        { name: 'Mt. Batulao', detail: 'Nasugbu · an early start for the ridgelines' },
        { name: 'Mt. Maculot', detail: 'Cuenca · the Rockies, with Taal Lake below' },
        { name: 'Taal Lake viewpoint', detail: 'Agoncillo · a gentler morning after the climbs' }
      ],
      long: [
        { name: 'Mt. Batulao', detail: 'Nasugbu · ridges, exposure, and wide views' },
        { name: 'Mt. Maculot', detail: 'Cuenca · a steep climb to the Rockies' },
        { name: 'Gulugod Baboy', detail: 'Mabini · grassland ridges above the coast' },
        { name: 'Mt. Manabu', detail: 'Santo Tomas · a forested walk and simple campsite' },
        { name: 'Taal Lake viewpoint', detail: 'Agoncillo · an easy last morning by the lake' }
      ]
    },

    heritage: {
      short: [
        { name: 'Taal Heritage Town', detail: 'Taal · ancestral houses and old streets' },
        { name: 'Basilica of St. Martin of Tours', detail: 'Taal · the hilltop landmark of the old town' }
      ],
      mid: [
        { name: 'Taal Heritage Town', detail: 'Taal · capiz windows and quiet lanes' },
        { name: 'Basilica of St. Martin of Tours', detail: "Taal · the town's great stone landmark" },
        { name: 'Marcela Agoncillo Ancestral House', detail: 'Taal · a window into 19th-century life' },
        { name: 'Caleruega Church', detail: 'Nasugbu · gardens and a quiet hilltop chapel' }
      ],
      long: [
        { name: 'Taal Heritage Town', detail: 'Taal · a slow day of streets and stories' },
        { name: 'Basilica of St. Martin of Tours', detail: 'Taal · art, devotion, and a wide nave' },
        { name: 'Marcela Agoncillo Ancestral House', detail: 'Taal · the home of a flag-maker' },
        { name: 'Caleruega Church', detail: 'Nasugbu · a retreat in the hills' },
        { name: 'Casa de Segunda', detail: 'Lipa · a preserved 19th-century home' },
        { name: 'San Sebastian Cathedral', detail: 'Lipa · a landmark in coffee country' }
      ]
    },

    nature: {
      short: [
        { name: 'Taal Lake viewpoint', detail: 'Agoncillo · look across the caldera from the shore' },
        { name: 'Fortune Island', detail: 'Nasugbu · limestone cliffs and a ruined lighthouse' }
      ],
      mid: [
        { name: 'Taal Lake viewpoint', detail: 'Agoncillo · a calm morning above the lake' },
        { name: 'Anilao', detail: 'Mabini · reefs, dive boats, and warm water' },
        { name: 'Verde Island', detail: 'Batangas City · a boat crossing into the passage' },
        { name: 'Fortune Island', detail: 'Nasugbu · cliffs and clear water to finish' }
      ],
      long: [
        { name: 'Taal Lake viewpoint', detail: 'Agoncillo · the caldera in soft morning light' },
        { name: 'Anilao', detail: 'Mabini · a full day on the reefs' },
        { name: 'Verde Island', detail: 'Batangas City · dive or snorkel the passage' },
        { name: 'Fortune Island', detail: 'Nasugbu · cliffs, ruins, and a picnic shore' },
        { name: 'Calayo Beach', detail: 'Nasugbu · a quiet coastal finish' }
      ]
    },

    food: {
      short: [
        { name: 'Taal public market', detail: 'Taal · panutsa and local sweets' },
        { name: 'Lomi in Lemery', detail: 'Lemery · the thick, glossy Batangas classic' }
      ],
      mid: [
        { name: 'Kapeng Barako', detail: 'Lipa · a strong cup in coffee country' },
        { name: 'Lomi in Lemery', detail: 'Lemery · order it piping hot' },
        { name: 'Taal public market', detail: 'Taal · sweets, preserves, and pasalubong' },
        { name: 'Bulalo lunch', detail: 'Batangas · a shared table and a long simmer' }
      ],
      long: [
        { name: 'Kapeng Barako', detail: 'Lipa · start slow with a strong cup' },
        { name: 'Lomi in Lemery', detail: 'Lemery · a bowl that counts as a meal' },
        { name: 'Gotong Batangas', detail: 'Batangas City · a gingery local breakfast' },
        { name: 'Taal public market', detail: 'Taal · panutsa and market finds' },
        { name: 'Bulalo lunch', detail: 'Batangas · the centrepiece of a shared table' },
        { name: 'Sinaing na Tulingan', detail: 'Batangas · bullet tuna, slow-cooked in clay' }
      ]
    }
  };

  /* Adventure-led adds the first of these that is not already on the route. */
  const adventureExtras = {
    beach: [
      { name: 'Anilao', detail: 'Mabini · snorkel or dive the Verde Island Passage' },
      { name: 'Verde Island', detail: 'Batangas City · a boat crossing into the passage' }
    ],
    mountain: [
      { name: 'Gulugod Baboy', detail: 'Mabini · grassland ridges above the coast' },
      { name: 'Mt. Manabu', detail: 'Santo Tomas · a forested walk and simple campsite' },
      { name: 'Fortune Island', detail: 'Nasugbu · cliff paths and a ruined lighthouse' }
    ],
    heritage: [
      { name: 'Casa de Segunda', detail: 'Lipa · a preserved 19th-century home' },
      { name: 'San Sebastian Cathedral', detail: 'Lipa · a landmark in coffee country' },
      { name: 'Taal public market', detail: 'Taal · panutsa and local sweets' }
    ],
    nature: [
      { name: 'Anilao', detail: 'Mabini · reefs, dive boats, and warm water' },
      { name: 'Verde Island', detail: 'Batangas City · a boat crossing into the passage' },
      { name: 'Masasa Beach', detail: 'Tingloy · an early boat and a full island day' }
    ],
    food: [
      { name: 'Gotong Batangas', detail: 'Batangas City · a gingery local breakfast' },
      { name: 'Sinaing na Tulingan', detail: 'Batangas · bullet tuna, slow-cooked in clay' },
      { name: 'Taal Heritage Town', detail: 'Taal · walk off lunch among ancestral houses' }
    ]
  };

  const destinationIdByTitle = Object.fromEntries(
    Object.entries(destinations).map(([id, destination]) => [destination.title, id])
  );

  let currentPlan = null;

  function buildPlan() {
    const choice = (name, fallback) => {
      const input = $(`input[name="${name}"]:checked`, plannerForm);
      return input ? input.value : fallback;
    };

    const landscape = choice('landscape', 'beach');
    const days = choice('days', 'mid');
    const pace = choice('pace', 'balanced');

    const landscapeInfo = landscapeMeta[landscape] || landscapeMeta.beach;
    const dayInfo = dayMeta[days] || dayMeta.mid;
    const paceInfo = paceMeta[pace] || paceMeta.balanced;

    let stops = ((itineraries[landscape] && itineraries[landscape][days]) || []).slice();

    if (pace === 'slow' && stops.length > 2) stops = stops.slice(0, -1);

    if (pace === 'adventure') {
      const extra = (adventureExtras[landscape] || []).find(
        (candidate) => !stops.some((stop) => stop.name === candidate.name)
      );
      if (extra) stops.push(extra);
    }

    /* One stop a day while there are days to spare; otherwise share days evenly. */
    const dayCount = dayInfo.count;
    stops = stops.map((stop, index) => ({
      ...stop,
      day: stops.length <= dayCount ? index + 1 : Math.floor((index * dayCount) / stops.length) + 1
    }));

    const lastDay = stops.length ? stops[stops.length - 1].day : 0;
    const freeDays = lastDay < dayCount
      ? (lastDay + 1 === dayCount ? `Day ${dayCount}` : `Days ${lastDay + 1}–${dayCount}`)
      : '';

    return {
      title: `A ${dayInfo.title} ${landscapeInfo.title}`,
      sub: `${paceInfo.label} pace · ${stops.length} stop${stops.length === 1 ? '' : 's'} over ${dayCount} days`,
      stops,
      freeDays,
      tip: paceInfo.tip
    };
  }

  function renderItinerary({ animate = false } = {}) {
    if (!plannerForm || !plannerResult) return;

    const plan = buildPlan();
    currentPlan = plan;

    const stopMarkup = plan.stops
      .map((stop, index) => {
        const newDay = index === 0 || plan.stops[index - 1].day !== stop.day;
        const id = destinationIdByTitle[stop.name];
        const name = id
          ? `<button type="button" class="stop-link" data-stop-destination="${id}">${stop.name}</button>`
          : stop.name;

        return `
          <li>
            ${newDay ? `<span class="stop-day">Day ${stop.day}</span>` : ''}
            <strong>${name}</strong>
            <small>${stop.detail}</small>
          </li>`;
      })
      .join('');

    const freeMarkup = plan.freeDays
      ? `<li class="is-free"><span class="stop-day">${plan.freeDays}</span><strong>Free time</strong><small>Rest, or return to a favourite stop.</small></li>`
      : '';

    plannerResult.innerHTML = `
      <p class="result-kicker">A starting point</p>
      <h4>${plan.title}</h4>
      <p class="result-sub">${plan.sub}</p>
      <ol class="result-stops">${stopMarkup}${freeMarkup}</ol>
      <p class="result-note">${plan.tip} Suggestions only — confirm schedules, permits, sea conditions, and current rates locally.</p>
    `;

    plannerResult.classList.remove('is-updated');

    if (animate && !prefersReducedMotion()) {
      void plannerResult.offsetWidth;
      plannerResult.classList.add('is-updated');
    }
  }

  if (plannerResult) {
    plannerResult.addEventListener('click', (event) => {
      const link = event.target.closest('[data-stop-destination]');
      if (!link) return;

      renderDestination(link.dataset.stopDestination);
      openDialog(destinationModal, link);
    });
  }

  if (plannerForm) {
    plannerForm.addEventListener('submit', (event) => {
      event.preventDefault();
      savePlannerChoices();
      renderItinerary({ animate: true });
    });

    /* The itinerary stays live as people change their choices. */
    plannerForm.addEventListener('change', () => {
      savePlannerChoices();
      renderItinerary({ animate: true });
    });

    restorePlannerChoices();
    renderItinerary();
  }


  /* ==========================================================================
     Planner extras: saved choices, copyable route, and seasonal guidance
     ========================================================================== */

  function savePlannerChoices() {
    if (!plannerForm) return;

    const choices = {};
    ['landscape', 'days', 'pace'].forEach((name) => {
      const input = $(`input[name="${name}"]:checked`, plannerForm);
      if (input) choices[name] = input.value;
    });

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(choices));
    } catch (error) {
      /* Storage can be unavailable in private browsing; the planner still works. */
    }
  }

  function restorePlannerChoices() {
    if (!plannerForm) return;

    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (error) {
      return;
    }

    if (!saved) return;

    ['landscape', 'days', 'pace'].forEach((name) => {
      if (!saved[name]) return;
      const input = $(`input[name="${name}"][value="${saved[name]}"]`, plannerForm);
      if (input) input.checked = true;
    });
  }

  const shareItinerary = $('#shareItinerary');

  function itineraryText(plan) {
    return [
      plan.title,
      plan.sub,
      ...plan.stops.map((stop) => `Day ${stop.day}: ${stop.name} — ${stop.detail}`),
      plan.freeDays ? `${plan.freeDays}: free time` : '',
      'Suggestions only — confirm schedules, permits, sea conditions, and current rates locally.'
    ].filter(Boolean).join('\n');
  }

  if (shareItinerary) {
    const label = shareItinerary.textContent;
    let resetTimer;

    const flash = (message) => {
      shareItinerary.textContent = message;
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        shareItinerary.textContent = label;
      }, 1800);
    };

    shareItinerary.addEventListener('click', async () => {
      if (!currentPlan) return;
      const text = itineraryText(currentPlan);

      if (navigator.share) {
        try {
          await navigator.share({ title: currentPlan.title, text });
          return;
        } catch (error) {
          if (error.name === 'AbortError') return;
        }
      }

      try {
        await navigator.clipboard.writeText(text);
        flash('Copied to clipboard');
      } catch (error) {
        flash('Sharing unavailable');
      }
    });
  }

  const seasonNotes = {
    dry: 'November to April brings calmer seas and clear trail days — the easiest window for beaches and climbs.',
    festival: 'May to August fills the calendar with town fiestas and the Sublian — expect crowds, and book rooms early.',
    wet: 'September to December brings short afternoon rain and greener trails. Check sea conditions before any boat trip.'
  };

  const seasonTabs = $$('.season-tab');
  const seasonNote = $('#seasonNote');

  seasonTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      seasonTabs.forEach((other) => {
        const active = other === tab;
        other.classList.toggle('is-active', active);
        other.setAttribute('aria-pressed', String(active));
      });

      const note = seasonNotes[tab.dataset.season];
      if (seasonNote && note) seasonNote.textContent = note;
    });
  });

  /* ==========================================================================
     09. Gallery lightbox
     ========================================================================== */

  const galleryItems = $$('.gallery-item');
  const lightbox = $('#lightbox');
  const lightboxImage = $('#lightboxImage');
  const lightboxCaption = $('#lightboxCaption');
  const lightboxCounter = $('#lightboxCounter');
  const lightboxPrev = $('#lightboxPrev');
  const lightboxNext = $('#lightboxNext');
  const lightboxClose = $('#lightboxClose');

  let galleryIndex = 0;

  function showGalleryImage(index) {
    if (!lightboxImage || !galleryItems.length) return;

    galleryIndex = (index + galleryItems.length) % galleryItems.length;

    const item = galleryItems[galleryIndex];
    const thumbnail = $('img', item);
    const fullSource = item.dataset.full || (thumbnail ? thumbnail.src : '');
    const caption = item.dataset.caption || '';

    lightboxImage.classList.add('is-loading');
    lightboxImage.src = fullSource;
    lightboxImage.alt = thumbnail ? thumbnail.alt : caption;

    if (lightboxCaption) lightboxCaption.textContent = caption;
    if (lightboxCounter) {
      lightboxCounter.textContent = `${galleryIndex + 1} / ${galleryItems.length}`;
    }

    if (lightboxImage.complete && lightboxImage.naturalWidth > 0) {
      window.requestAnimationFrame(() => lightboxImage.classList.remove('is-loading'));
    }
  }

  function openLightbox(index, trigger) {
    if (!lightbox) return;

    showGalleryImage(index);
    openDialog(lightbox, trigger);
  }

  galleryItems.forEach((item, index) => {
    item.addEventListener('click', () => openLightbox(index, item));
  });

  if (lightboxImage) {
    lightboxImage.addEventListener('load', () => lightboxImage.classList.remove('is-loading'));
    lightboxImage.addEventListener('error', () => lightboxImage.classList.remove('is-loading'));
  }

  if (lightboxPrev) {
    lightboxPrev.addEventListener('click', () => showGalleryImage(galleryIndex - 1));
  }

  if (lightboxNext) {
    lightboxNext.addEventListener('click', () => showGalleryImage(galleryIndex + 1));
  }

  if (lightboxClose && lightbox) {
    lightboxClose.addEventListener('click', () => closeDialog(lightbox));
  }

  document.addEventListener('keydown', (event) => {
    if (!lightbox || !lightbox.open) return;

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      showGalleryImage(galleryIndex - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      showGalleryImage(galleryIndex + 1);
    }
  });

  /* Touch swipe navigation. */
  if (lightbox) {
    let pointerStartX = null;
    let pointerStartY = null;

    lightbox.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse') return;
      pointerStartX = event.clientX;
      pointerStartY = event.clientY;
    });

    lightbox.addEventListener('pointerup', (event) => {
      if (pointerStartX === null || pointerStartY === null) return;

      const deltaX = event.clientX - pointerStartX;
      const deltaY = event.clientY - pointerStartY;

      pointerStartX = null;
      pointerStartY = null;

      if (Math.abs(deltaX) > 48 && Math.abs(deltaX) > Math.abs(deltaY)) {
        showGalleryImage(galleryIndex + (deltaX < 0 ? 1 : -1));
      }
    });

    lightbox.addEventListener('pointercancel', () => {
      pointerStartX = null;
      pointerStartY = null;
    });
  }

  /* ==========================================================================
     10. Photo credits & footer year
     ========================================================================== */

  /* One entry per unique photograph used on the page. */
  const photoCredits = [
    { title: 'A view of Taal Volcano from Tanauan, Batangas', author: 'micluna', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:A_view_of_Taal_Volcano_from_Tanauan,_Batangas.jpg' },
    { title: 'Ancestral House in Taal, Batangas', author: 'Elmer B. Domingo', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Ancestral_House_in_Taal,_Batangas.jpg' },
    { title: 'Anilao, Batangas (sunset)', author: 'Heinrich Balbuena', license: 'CC BY 3.0', url: 'https://commons.wikimedia.org/wiki/File:Anilao,_Batanagas.JPG' },
    { title: 'Batangas Lomi in Lemery, Batangas', author: 'Ralff Nestor Nacor', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Batangas_Lomi_in_Lemery,_Batangas,_May_2026.jpg' },
    { title: 'Batulao', author: 'Allan Jay Quesada', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Batulao_-_Allan_Jay_Quesada.jpg' },
    { title: 'Beauty before the eruption (Taal Volcano crater)', author: 'LemuelSalibio', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Beauty_before_the_eruption_(Taal_Volcano_crater).jpg' },
    { title: 'Boats of Anilao, Batangas', author: 'Aldrin J. Garces', license: 'CC BY-SA 3.0', url: 'https://commons.wikimedia.org/wiki/File:Boats_of_Anilao,_Batangas.jpg' },
    { title: 'Bulalo from the Philippines', author: 'Obsidian Soul', license: 'CC0', url: 'https://commons.wikimedia.org/wiki/File:Bulalo_from_the_Philippines.jpg' },
    { title: 'Calayo Beach, Nasugbu, Batangas', author: 'Ten Thousand Strangers', license: 'CC BY 4.0', url: 'https://commons.wikimedia.org/wiki/File:Calayo_Beach,_Nasugbu,_Batangas.jpg' },
    { title: 'Caleruega Church', author: 'Emman A. Foronda', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Caleruega_Church.jpg' },
    { title: 'Gotong Batangas', author: 'CNEcija12345', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Gotong_Batangas_CNE.jpg' },
    { title: 'Jeepney on the Batangas City–Lobo route', author: 'Fiszi37', license: 'CC0', url: 'https://commons.wikimedia.org/wiki/File:Jeepney_on_the_Batangas_City%E2%80%93Lobo_route_(2025).jpg' },
    { title: 'Kapeng Barako', author: 'Ej Afable', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Kapeng_Barako.jpg' },
    { title: 'Laiya Beach Resorts', author: 'Ten Thousand Strangers', license: 'CC BY 4.0', url: 'https://commons.wikimedia.org/wiki/File:Laiya_Beach_Resorts.jpg' },
    { title: 'Laiya Beach, San Juan, Batangas', author: 'Marvinsinag', license: 'CC BY 4.0', url: 'https://commons.wikimedia.org/wiki/File:Laiya_Beach_San_Juan_Batangas.jpg' },
    { title: 'Marcela Agoncillo Ancestral House, Taal', author: 'Ralff Nestor Nacor', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Marcela_Agoncillo_Ancestral_House,_Taal,_Batangas,_May_2026.jpg' },
    { title: 'Masasa Beach, Tingloy, Batangas', author: 'Joshmagtunao', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Masasa_Beach,_Tingloy_Batangas.jpg' },
    { title: 'Minor Basilica of Saint Martin of Tours (Taal Basilica)', author: 'ImaheNiNiño1989', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Minor_Basilica_of_Saint_Martin_of_Tours_or_Taal_Basilica_85M7772.jpg' },
    { title: 'Mount Macolod', author: 'Lawrence Ruiz', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Mount_Macolod.jpg' },
    { title: 'Mount Macolod peak hidden by clouds', author: 'Ramon FVelasquez', license: 'CC BY-SA 3.0', url: 'https://commons.wikimedia.org/wiki/File:Mount_Macolod_peak_hidden_by_clouds.jpg' },
    { title: 'Panutsa', author: 'Richmond Chi', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Panutsa.jpg' },
    { title: 'Ruins of Fortune Island, Nasugbu', author: 'Alienscream', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:RuinsofFortuneIsland_Nasugbu_Batangas_Philippines.jpg' },
    { title: 'Sinaing na Tulingan', author: 'micluna', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Sinaing_na_Tulingan_(braised_fish).jpg' },
    { title: 'Sublian sa Mataasnakahoy', author: 'Tbalaba', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Sublian_sa_Mataasnakahoy.jpg' },
    { title: 'Taal Basilica, Batangas', author: 'Ranieljosecastaneda', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:TAAL_BASILICA_BATANGAS_-_Asia%27s_Largest_Catholic_Church.jpg' },
    { title: 'Taal Lake Fisherman', author: 'micluna', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Taal_Lake_Fisherman.jpg' },
    { title: 'Taal Volcano from air', author: 'Patrickroque01', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Taal_Volcano_from_air_(Batangas;_04-03-2024).jpg' },
    { title: 'Taal Volcano Lake', author: 'Michael Angelo Luna', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Taal_Volcano_Lake.jpg' },
    { title: 'The 12 peaks at Mt. Batulao, Nasugbu', author: 'Larsjepp', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:12_peaks_at_Mt_Batulao_Nasugbu_Batangas.jpg' },
    { title: 'View of Verde Island from Batangas Bay', author: 'Ralff Nestor Nacor', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:View_of_Verde_Island_from_Batangas_Bay,_May_2026_(2).jpg' },
    { title: 'Ylagan-De La Rosa Ancestral House, Taal', author: 'Ralff Nestor Nacor', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Ylagan-De_La_Rosa_Ancestral_House,_Taal,_Batangas,_May_2026.jpg' }
  ];

  const creditsList = $('#creditsList');
  const creditsModal = $('#creditsModal');

  function buildCredits() {
    if (!creditsList) return;

    const fragment = document.createDocumentFragment();

    photoCredits
      .slice()
      .sort((a, b) => a.title.localeCompare(b.title))
      .forEach((credit) => {
        const item = document.createElement('li');
        const title = document.createElement('strong');
        const link = document.createElement('a');

        title.textContent = credit.title;
        link.href = credit.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Wikimedia Commons';

        item.append(
          title,
          document.createTextNode(`${credit.author} · ${credit.license} · `),
          link
        );

        fragment.append(item);
      });

    creditsList.append(fragment);
  }

  buildCredits();

  ['#openCredits', '#openCreditsBottom'].forEach((selector) => {
    const trigger = $(selector);

    if (trigger) {
      trigger.addEventListener('click', () => openDialog(creditsModal, trigger));
    }
  });

  const footerYear = $('#footerYear');
  if (footerYear) footerYear.textContent = String(new Date().getFullYear());

  /* ==========================================================================
     Initial paint
     ========================================================================== */

  updateScrollUI();
})();
