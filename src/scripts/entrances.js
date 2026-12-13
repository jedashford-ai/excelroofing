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
      word.style.setProperty('--beat', Math.min(index++ * (heading.matches('h1') ? 110 : 80), 620) + 'ms');
      group.append(word);
    }
    // A numbered installation heading needs a single flex item for its text.
    if (heading.closest('.roof-process') && heading.matches('h3')) node.replaceWith(group);
    else node.replaceWith(...group.childNodes);
  }
}

function prepare() {
  const targets = new Set();
  function add(selector, type, delay = 0) {
    for (const el of document.querySelectorAll(selector)) {
      if (targets.has(el)) continue;
      targets.add(el);
      el.dataset.enter = type;
      if (type === 'heading') splitHeading(el);
      else {
        const stagger = el.matches(':nth-child(2)') ? 75 : el.matches(':nth-child(n+3)') ? 145 : 0;
        el.style.setProperty('--wait', (delay + stagger) + 'ms');
      }
    }
  }
  add('main :is(h1,h2,h3)', 'heading');
  add(`main :is(.service-card,.service-entry,.assurance,.quotes figure,.roof-process li,
    .material-card,.material-specs > div,.heritage-badge,.contact-person,.direct-call,
    .whatsapp-contact,.alternative-call,.contact-email,.review-summary,.comparison-table,
    .case-stage,.project,form,.button,button,.archive-print)`, 'panel');
  add('main img:not(.hero-image,.guide-photo,.opening-photo img)', 'photo');
  for (const button of document.querySelectorAll('main .button')) {
    if (button.childElementCount) continue;
    const label = document.createElement('span');
    label.className = 'entrance-label';
    label.append(...button.childNodes);
    button.append(label);
  }
  add('.entrance-label', 'detail', 185);
  add('.hero-copy,.guide-intro,.hero-actions a,.guide-actions a', 'detail', 220);
  add(`main :is(p:not(.hero-established),blockquote,figcaption,.review-source > *,
    .quality-label,.signature,.material-specs dt,.material-specs dd,.heritage-badge > *,
    .direct-call > *,.whatsapp-contact small,.alternative-call > *,.contact-email > *,
    .review-summary > *, .project-caption,.service-card .number,.service-card svg,button > svg,form > *,
    .comparison-table tr,.guide-prose li), main a:not(p a,li a,figcaption a),
    footer :is(a,p)`, 'detail', 65);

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
