// Only enhance small screens. Without JS all the answers and photos remain in the page.
const phone = matchMedia('(max-width: 760px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const restore = [];

function disclosure(parent, heading, content, open = false) {
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  details.className = 'mobile-answer';
  details.open = open;
  const label = typeof heading === 'string';
  if (label) summary.textContent = heading;
  else summary.append(heading);
  parent.insertBefore(details, content[0]);
  details.append(summary, ...content);
  restore.push(() => details.replaceWith(...(label ? content : [heading, ...content])));
}

function enableAnswers() {
  for (const heading of document.querySelectorAll('.service-entry > h3, .guide-prose > div > h3, .sources > h3')) {
    const entry = heading.parentElement;
    const content = [...entry.children].slice(1);
    if (content.length) disclosure(entry, heading, content, !!entry.matches('#roof-assessment .guide-prose > div:first-child'));
  }
  const specs = document.querySelector('.material-specs');
  if (specs) disclosure(specs.parentElement, 'Material test results', [specs]);
  const method = document.querySelector('.method .guide-prose > h3');
  if (method) {
    const reasons = [...method.parentElement.querySelectorAll(':scope > h3 ~ p:not(:has(a))')];
    if (reasons.length) disclosure(method.parentElement, method, reasons);
  }
}

function enableGallery(track, index) {
  const slides = [...track.children];
  const name = track.dataset.gallery;
  track.id = 'roof-photos-' + index;
  track.setAttribute('role','region');
  track.setAttribute('aria-label',name);
  track.tabIndex = 0;
  const controls = document.createElement('div');
  controls.className = 'photo-controls';
  const count = document.createElement('span');
  count.setAttribute('aria-live','polite');
  count.setAttribute('aria-atomic','true');
  let current = 0;
  const positions = () => slides.map(slide => slide.offsetLeft - slides[0].offsetLeft);
  function button(step, label) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-label',label+' photo, '+name);
    btn.setAttribute('aria-controls',track.id);
    btn.addEventListener('click', () => {
      const target = positions()[current + step];
      if (target !== undefined) track.scrollTo({left:target, behavior:reducedMotion.matches ? 'instant' : 'smooth'});
    });
    return btn;
  }
  const prev = button(-1,'Previous');
  const next = button(1,'Next');
  controls.append(prev,next,count);
  track.after(controls);
  function update() {
    const end = track.scrollWidth - track.clientWidth;
    const distances = positions().map(left => Math.abs(Math.min(left,end) - track.scrollLeft));
    current = distances.indexOf(Math.min(...distances));
    prev.disabled = current === 0;
    next.disabled = current === slides.length - 1;
    const text = (current + 1) + ' / ' + slides.length;
    if (count.textContent !== text) {
      count.textContent = text;
      slides.forEach((slide,i) => slide.toggleAttribute('data-adjacent', i !== current));
    }
  }
  const observer = new ResizeObserver(update);
  observer.observe(track);
  track.addEventListener('scroll',update,{passive:true});
  update();
  restore.push(() => {
    observer.disconnect();
    track.removeEventListener('scroll',update);
    controls.remove();
    slides.forEach(slide => slide.removeAttribute('data-adjacent'));
    for (const key of ['role','aria-label','tabindex','id']) track.removeAttribute(key);
  });
}

function configurePhone() {
  for (const reset of restore.splice(0)) reset();
  if (!phone.matches) return;
  enableAnswers();
  document.querySelectorAll('[data-gallery]').forEach(enableGallery);
}
phone.addEventListener('change', configurePhone);
configurePhone();
