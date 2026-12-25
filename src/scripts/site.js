import './mobile.js';
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const intro = document.querySelector('#intro');
const introSpeed = intro.hasAttribute('data-local') ? 1.65 : 1;
const introAnimations = new Set();
const introEvents = new AbortController();
let introTimer;
let introFailsafe;
function endIntro() {
 clearIntro();
}
function clearIntro() {
 introEvents.abort();
 clearTimeout(introTimer); clearTimeout(introFailsafe);
 intro.hidden = true;
 introAnimations.forEach(animation => animation.cancel());
 introAnimations.clear();
}
function animateIntro(element, frames, options) {
 const animation = element.animate(frames, {fill:'forwards', ...options});
 animation.playbackRate = introSpeed;
 introAnimations.add(animation);
 return animation;
}
if (!intro.hidden && !reduced.matches) {
 try { sessionStorage.setItem('excel-intro-v2', 'seen'); } catch {}
 const logo = intro.querySelector('.intro-logo');
 const ease = 'cubic-bezier(.65,0,.35,1)';
 const roofs = [...logo.querySelectorAll('.intro-roof')].reverse();
 const letters = [...logo.querySelectorAll('.intro-letter')].sort((a,b) => {
  const ar=a.getBoundingClientRect(), br=b.getBoundingClientRect();
  return Math.abs(ar.top-br.top)>25 ? ar.top-br.top : ar.left-br.left;
 });
 [...roofs, ...letters, logo.querySelector('.intro-underline')].forEach((path,i) => {
  const delay=i<2 ? i*70 : 160+(i-2)*28;
  animateIntro(path,[{strokeDashoffset:1},{strokeDashoffset:0}],{duration:900,delay,easing:ease});
  animateIntro(path,[{fillOpacity:0},{fillOpacity:1}],{duration:350,delay:1150,easing:ease});
  animateIntro(path,[{strokeOpacity:1},{strokeOpacity:0}],{duration:220,delay:1450,easing:ease});
 });
 logo.querySelectorAll('.intro-tagline').forEach(path=>animateIntro(path,[{opacity:0},{opacity:1}],{duration:400,delay:1100,easing:ease}));
 introTimer = setTimeout(() => {
  const from = logo.getBoundingClientRect();
  const to = document.querySelector('#header-logo').getBoundingClientRect();
  intro.classList.add('leaving');
  logo.style.transformOrigin = 'top left';
  const animation = animateIntro(logo,[{transform:'translate(0, 0) scale(1)'},{transform:`translate(${to.left-from.left}px, ${to.top-from.top}px) scale(${to.width/from.width})`}],{duration:800,easing:'cubic-bezier(.65,0,.2,1)'});
  animation.finished.then(() => {
   if (intro.hidden) return;
   clearIntro();
   if (reduced.matches) return;
   const line = document.querySelector('.hero-established');
   const text = line.querySelector('.established-full').textContent;
   const typed = line.querySelector('.established-typing');
   line.classList.add('is-typing');
   let count = 0;
   function finishTyping() {
    line.classList.remove('is-typing', 'typing-finished');
    typed.textContent = '';
   }
   function typeCharacter() {
    if (reduced.matches) {
     finishTyping();
     return;
    }
    typed.textContent = text.slice(0, ++count);
    if (count === text.length) {
     line.classList.add('typing-finished');
     setTimeout(finishTyping, 1000);
     return;
    }
    setTimeout(typeCharacter, text[count - 1] === ' ' ? 70 : 42);
   }
   setTimeout(typeCharacter, 90);
  }).catch(endIntro);
 },1750 / introSpeed);
 window.addEventListener('pointerdown',endIntro,{once:true,signal:introEvents.signal});
 window.addEventListener('keydown',endIntro,{once:true,signal:introEvents.signal});
 // A mobile browser toolbar changing height should not interrupt the drawing.
 const initialWidth = innerWidth;
 window.addEventListener('resize',()=>{if(innerWidth!==initialWidth)endIntro();},{signal:introEvents.signal});
 window.addEventListener('scroll',()=>{if(scrollY>40)endIntro();},{passive:true,signal:introEvents.signal});
 introFailsafe = setTimeout(endIntro,3600);
}
const floatingContact = document.querySelector('.floating-contact');
// Keep the header contact link available while reading. Observe just the corner
// occupied by the floating link, without measuring text on every scroll event.
const readingBlocks = document.querySelectorAll(`
  .service-layout, .guide-columns, .sources, .project-heading, .case-heading,
  .section-link, .case-link, .comparison-table, .case-stage figcaption,
  .work-inner figcaption, .guide-caption, .guide-caption + a, .photo-controls
`);
if (readingBlocks.length && 'IntersectionObserver' in window) {
 let corner;
 function observeContactCorner() {
  corner?.disconnect();
  const {offsetWidth: width, offsetHeight: height} = floatingContact;
  if (!width) return;
  // Use the fixed wrapper so the button's entrance animation cannot skew its bounds.
  const {right, bottom} = floatingContact.parentElement.getBoundingClientRect();
  const top = Math.max(0, bottom - height - 12);
  const left = Math.max(0, right - width - 12);
  const covered = new Set();
  corner = new IntersectionObserver(entries => {
   for (const entry of entries) {
    if (entry.isIntersecting) covered.add(entry.target);
    else covered.delete(entry.target);
   }
   floatingContact.toggleAttribute('data-over-copy', covered.size > 0);
  }, {rootMargin: `-${top}px 0px 0px -${left}px`});
  readingBlocks.forEach(block => corner.observe(block));
 }
 new ResizeObserver(observeContactCorner).observe(floatingContact);
 window.addEventListener('resize', observeContactCorner, {passive:true});
}
const hero = document.querySelector('.hero');
const siteHeader = document.querySelector('.header');
const menu = document.querySelector('.menu-toggle');
const nav = document.querySelector('#navigation');
const sectionLinks = [...nav.querySelectorAll('a[href^="#"]:not(.mobile-section)')];
const sections = sectionLinks
 .map(link => ({link, section: document.querySelector(link.hash)}))
 .sort((a, b) => a.section.compareDocumentPosition(b.section) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
const contact = document.querySelector('#contact');
const headerContact = siteHeader.querySelector('.header-contact');
const desktop = matchMedia('(min-width: 761px)');
const brand = siteHeader.querySelector('.brand');
let returningHome = false;
let updatePending = false;
const heroTrack = hero.closest('.overlap-track') || hero;
const pinnedPanels = document.querySelectorAll('.overlap-track > section');
const panelSizes = new ResizeObserver(entries => {
 for (const {target} of entries) {
  target.style.setProperty('--panel-height', target.offsetHeight + 'px');
 }
 scheduleNavigation();
});
pinnedPanels.forEach(panel => panelSizes.observe(panel));

function sectionBounds(section) {
 return (section.closest('.overlap-track') || section).getBoundingClientRect();
}

function updateNavigation() {
 updatePending = false;
 const headerBottom = siteHeader.getBoundingClientRect().bottom;
 const heroBottom = heroTrack.getBoundingClientRect().top + hero.offsetHeight;
 const contactBounds = contact.getBoundingClientRect();
 let active;
 for (const item of sections) {
  if (sectionBounds(item.section).top <= headerBottom + 24) active = item.link;
 }
 if (contactBounds.top <= headerBottom + 1) active = undefined;
 const markerLeft = active && desktop.matches ? active.offsetLeft + active.offsetWidth / 2 - 11 : null;
 const hideContact = heroBottom > headerBottom || contactBounds.top < innerHeight;
 if (floatingContact.hidden !== hideContact) floatingContact.hidden = hideContact;
 siteHeader.classList.toggle('over-contact', contactBounds.top <= headerBottom + 1 && contactBounds.bottom > headerBottom);
 for (const link of sectionLinks) {
  if ((link === active) === link.hasAttribute('aria-current')) continue;
  if (link === active) link.setAttribute('aria-current', 'location');
  else link.removeAttribute('aria-current');
 }
 nav.classList.toggle('has-current', Boolean(active));
 if (markerLeft !== null) nav.style.setProperty('--marker-left', markerLeft + 'px');
 if (returningHome && scrollY <= 1) {
  returningHome = false;
  brand.focus({preventScroll:true});
  if (!reduced.matches) brand.classList.add('roof-accent');
 }
}
function scheduleNavigation() {
 if (updatePending) return;
 updatePending = true;
 requestAnimationFrame(updateNavigation);
}
for (const event of ['scroll', 'resize', 'pageshow']) window.addEventListener(event, scheduleNavigation, {passive:true});
updateNavigation();

function setMenu(open) {
 menu.setAttribute('aria-expanded', String(open));
 nav.classList.toggle('open', open);
}
siteHeader.addEventListener('focusout', event => {
 if (event.relatedTarget && !siteHeader.contains(event.relatedTarget)) setMenu(false);
});
headerContact.addEventListener('click', () => setMenu(false));
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', event => {
 if (event.key === 'Escape' && nav.classList.contains('open')) {
  setMenu(false);
  menu.focus();
 }
});
document.addEventListener('click', event => {
 if (!siteHeader.contains(event.target)) setMenu(false);
});
desktop.addEventListener('change', () => { setMenu(false); scheduleNavigation(); });
document.querySelector('footer [aria-label="Back to top"]').addEventListener('click', () => {
 returningHome = true;
 scheduleNavigation();
});
for (const event of ['wheel','touchstart','keydown']) window.addEventListener(event, () => { returningHome = false; }, {passive:true});
brand.addEventListener('animationend', () => brand.classList.remove('roof-accent'));
clearTimeout(window.excelMotionFallback);
reduced.addEventListener('change',()=>{if(reduced.matches){endIntro();}});

// Native horizontal scrolling preserves normal vertical touch scrolling.
const projectGallery = document.querySelector('#project-grid');
if (projectGallery) configureProjectGallery(projectGallery);
function configureProjectGallery(projectGallery) {
const projectCards = [...projectGallery.querySelectorAll('.project')];
const galleryCounter = document.querySelector('.gallery-counter');
const controls = document.querySelector('.gallery-controls');
let galleryTimer;
function currentProject() {
 const left = projectGallery.getBoundingClientRect().left;
 return projectCards.reduce((best,card,index) => Math.abs(card.getBoundingClientRect().left-left) < Math.abs(projectCards[best].getBoundingClientRect().left-left) ? index : best,0);
}
function updateProjectCounter() {
 const index = currentProject();
 projectCards.forEach((card,i) => card.toggleAttribute('data-adjacent', !desktop.matches && i !== index));
 const digit = galleryCounter.querySelector('.gallery-digit');
 const value = String(index + 1);
 if (digit.textContent !== value) {
  if (!reduced.matches) {
   const old = digit.cloneNode(true);
   old.className = 'gallery-digit-old';
   old.setAttribute('aria-hidden','true');
   galleryCounter.querySelector('.gallery-digit-old')?.remove();
   galleryCounter.prepend(old);
   old.animate([{opacity:1},{opacity:0}], 160).finished.then(() => old.remove());
   digit.animate([{opacity:0},{opacity:1}], 160);
  }
  digit.textContent = value;
 }
 controls.firstElementChild.disabled = index === 0;
 controls.lastElementChild.disabled = index === projectCards.length - 1;
}
function configureGallery() {
 projectGallery.tabIndex = 0;
 controls.hidden = false;
 galleryCounter.hidden = false;
 updateProjectCounter();
}
projectGallery.addEventListener('scroll',()=>{
 clearTimeout(galleryTimer);
 galleryTimer = setTimeout(updateProjectCounter,100);
},{passive:true});
projectGallery.addEventListener('keydown',event=>{
 if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
 event.preventDefault();
 const index = event.key==='Home' ? 0 : event.key==='End' ? projectCards.length-1 : Math.max(0,Math.min(projectCards.length-1,currentProject()+(event.key==='ArrowRight'?1:-1)));
 goToProject(index, true);
});
function goToProject(index, immediate = false) {
 const target = projectCards[index];
 projectGallery.scrollTo({left:projectGallery.scrollLeft+target.getBoundingClientRect().left-projectGallery.getBoundingClientRect().left,behavior:(immediate || reduced.matches)?'instant':'smooth'});
}
for (const button of controls.querySelectorAll('button')) {
 button.addEventListener('click', () => goToProject(Math.min(projectCards.length - 1, Math.max(0, currentProject() + Number(button.dataset.step)))));
}
window.addEventListener('resize',updateProjectCounter);
configureGallery();
}
