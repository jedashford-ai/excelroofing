const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const intro = document.querySelector('#intro');

function splitHeading(heading) {
  // Keep line breaks, coloured punctuation and the separate date typewriter intact.
  const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (/\p{L}/u.test(node.data) && !node.parentElement.closest('.hero-established,[aria-hidden]')) nodes.push(node);
  }
  let index = 0;
  for (const node of nodes) {
    const group = document.createElement('span');
    for (const part of node.data.split(/(\s+)/)) {
      if (!part.trim()) { group.append(part); continue; }
      const word = document.createElement('excel-word');
      word.className = 'entrance-word';
      word.textContent = part;
      word.style.setProperty('--beat', Math.min(index++ * (heading.matches('h1') ? 95 : 55), 390) + 'ms');
      group.append(word);
    }
    node.replaceWith(...group.childNodes);
  }
}

function prepare() {
  const targets = new Set();
  function add(selector, type, delay = 0) {
    for (const el of document.querySelectorAll(selector)) {
      // Never hold contact actions, fields or accordion answers behind a reveal.
      if (targets.has(el) || el.closest('#contact, .service-entry, .guide-prose > div, details')) continue;
      targets.add(el);
      el.dataset.enter = type;
      if (type === 'heading') splitHeading(el);
      else {
        const stagger = el.matches(':nth-child(2)') ? 75 : el.matches(':nth-child(n+3)') ? 145 : 0;
        el.style.setProperty('--wait', (delay + stagger) + 'ms');
      }
    }
  }
  add('main :is(h1,h2)', 'heading');
  add(`main :is(.service-card,.assurance,.quotes figure,.roof-process li,
    .material-card,.heritage-badge,.review-summary,.comparison-table,
    .case-stage,.project,.archive-print)`, 'panel');
  add('main img:not(.hero-image,.guide-photo,.opening-photo img)', 'photo');
  // Let a whole panel settle together instead of animating each control and line.
  add('.hero-copy,.guide-intro,.hero-actions,.guide-actions', 'detail', 155);
  add(`main :is(.about-copy, .section-heading, .project-heading, .case-heading, .case-copy,
    .review-source, .signature) > p:not(.eyebrow), main .guide-prose > p`, 'detail', 55);

  // Sample scroll speed without measuring any elements or changing active animations.
  let previousY = scrollY;
  let previousTime = performance.now();
  let quickUntil = 0;
  function sampleScroll() {
    const now = performance.now();
    const distance = Math.abs(scrollY - previousY);
    if (distance > 1.4 * Math.min(40, Math.max(8, now - previousTime))) quickUntil = now + 150;
    previousTime = now;
    previousY = scrollY;
  }
  window.addEventListener('scroll', sampleScroll, {passive:true});
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      if (entry.time < quickUntil) entry.target.dataset.quick = '';
      entry.target.dataset.shown = '';
    }
  }, {rootMargin: '100px 0px 135px 0px', scrollMargin: '0px 64px', threshold: 0});

  // Wait for the logo to move away so it doesn't cover the first entrances.
  const gate = new MutationObserver(start);
  function start() {
    if (intro && !intro.hidden && !intro.classList.contains('leaving')) {
      gate.observe(intro, {attributes:true, attributeFilter:['hidden','class']});
      return;
    }
    gate.disconnect();
    targets.forEach(el => observer.observe(el));
  }
  start();
  function finish(el) {
    observer.unobserve(el);
    targets.delete(el);
    el.removeAttribute('data-enter');
    el.removeAttribute('data-shown');
    el.removeAttribute('data-quick');
  }
  document.addEventListener('focusin', event => {
    event.target.querySelectorAll('[data-enter]').forEach(finish);
    // Finish focused controls permanently, including their containing card.
    for (let el = event.target; el; el = el.parentElement) {
      if (targets.has(el)) finish(el);
    }
  });
  reduced.addEventListener('change', () => {
    gate.disconnect();
    window.removeEventListener('scroll', sampleScroll);
    observer.disconnect();
    targets.forEach(finish);
  }, {once:true});
}

if (root.classList.contains('preparing') && !reduced.matches) {
  try { prepare(); }
  catch {
    document.querySelectorAll('[data-enter]').forEach(el => el.removeAttribute('data-enter'));
  } finally { root.classList.remove('preparing'); }
}
