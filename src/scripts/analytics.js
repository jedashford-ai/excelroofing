import { roofingPages } from '../data/roofing-pages.mjs';
import { profileCampaign } from './profile-campaign.js';

const id = 'G-37F0TMM0ML';
const panel = document.querySelector('#cookie-panel');
const preferences = document.querySelector('[data-preferences]');
// Suppress measurement for this tab only. Never change the visitor's consent.
function isTestVisit() {
  const params = new URLSearchParams(location.search);
  const mode = params.get('ja_test');
  const key = 'ja-test-visit';
  let referrer = '';
  try { referrer = new URL(document.referrer).hostname; } catch { /* No referrer. */ }
  const review = ['tagassistant.google.com', 'ui.ads.microsoft.com', 'ads.google.com'].includes(referrer) ||
    /^deploy-preview-[0-9]+--excel-roofing-stuart-demo[.]netlify[.]app$/.test(referrer);
  const exclude = mode === '1' || (mode !== '0' && review);
  try {
    if (mode === '0') sessionStorage.removeItem(key);
    else if (exclude) sessionStorage.setItem(key, '1');
    else return sessionStorage.getItem(key) === '1';
  } catch { /* Explicit switches still apply on this page if storage is blocked. */ }
  return exclude;
}

const testing = isTestVisit();
const live = panel.dataset.live === 'yes' && location.hostname === 'excelroofingltd.com';
const key = 'excel-consent-v1';
const lifetime = 180 * 86400;
const page = roofingPages[location.pathname] || 'privacy';
let enabled = false;
let landing = page;
let returnFocus = false;

function choice() {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved?.expires > Date.now() && ['yes','no'].includes(saved.value)) return saved.value;
  } catch { /* Storage may be blocked. */ }
}
function clearAnalytics() {
  try { sessionStorage.removeItem('excel-landing-page'); } catch {}
  for (const cookie of document.cookie.split(';')) {
    const name = cookie.split('=')[0].trim();
    if (!/^_ga(?:_[A-Z0-9]+)?$/i.test(name)) continue;
    for (const domain of ['', '; Domain=excelroofingltd.com']) {
      document.cookie = name + '=; Max-Age=0; Path=/' + domain;
    }
  }
}
function gtag() { window.dataLayer.push(arguments); }
function track(event, params = {}) {
  if (!enabled) return;
  gtag('event',event,{send_to:id,entry_page:landing,site_page:page,...params});
}

// Only the form's accepted live response dispatches this event.
document.addEventListener('roofing:enquiry-sent', () => {
  if (live && enabled && choice() === 'yes') {
    track('generate_lead', {form_name:'roof_enquiry',contact_method:'form'});
  }
}, {once:true});

function start() {
  if (enabled || testing) return;
  enabled = true;
  try {
    const first = sessionStorage.getItem('excel-landing-page');
    if ([...Object.values(roofingPages),'privacy'].includes(first)) landing = first;
    else sessionStorage.setItem('excel-landing-page',page);
  } catch {}
  // Preview builds exercise the same queue locally, with no external tag or beacon.
  window.dataLayer = window.dataLayer || [];
  window.gtag = gtag;
  gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied'});
  gtag('consent','update',{analytics_storage:'granted'});
  gtag('js',new Date());
  const config = {
    allow_google_signals:false,allow_ad_personalization_signals:false,
    cookie_expires:lifetime,cookie_update:false,
    ...profileCampaign(location),
    page_location:location.origin + location.pathname,
    page_referrer:document.referrer ? new URL(document.referrer).origin : ''
  };
  if (location.hash === '#analytics-debug') config.debug_mode = true;
  gtag('config',id,config);
  if (live) {
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'origin';
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(script);
  }
  measureEngagement();
}

function stop() {
  clearAnalytics();
  if (!enabled) return;
  enabled = false;
  window['ga-disable-' + id] = true;
  location.reload();
}
const options = panel.querySelector('#cookie-options');
const toggle = panel.querySelector('#cookie-toggle');
const checkbox = options.querySelector('input');
const accept = panel.querySelector('#cookie-accept');
const dismiss = panel.querySelector('#cookie-close');
const panelSize = new ResizeObserver(() => {
  document.body.style.setProperty('--cookie-height', panel.offsetHeight + 'px');
});
panelSize.observe(panel);
function setOptions(open) {
  options.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
}
function updateAction() {
  accept.textContent = checkbox.checked ? 'Accept' : 'Save without analytics';
}
function closePanel() {
  panel.hidden = true;
  setOptions(false);
  if (returnFocus) preferences.focus({preventScroll:true});
  returnFocus = false;
}
function saveChoice(value) {
  try { localStorage.setItem(key,JSON.stringify({value,expires:Date.now()+lifetime*1000})); } catch {}
  closePanel();
  if (value === 'yes') start();
  else stop();
}
toggle.onclick = () => {
  setOptions(options.hidden);
  if (options.hidden) panel.scrollTop = 0;
  else if (panel.scrollHeight > panel.clientHeight) checkbox.focus();
};
checkbox.onchange = updateAction;
accept.onclick = () => saveChoice(checkbox.checked ? 'yes' : 'no');
options.querySelector('button').onclick = () => saveChoice('no');
dismiss.onclick = () => returnFocus ? closePanel() : saveChoice('no');
preferences.hidden = false;
preferences.onclick = () => {
  returnFocus = true;
  dismiss.title = 'Close cookie settings';
  dismiss.setAttribute('aria-label', dismiss.title);
  checkbox.checked = choice() !== 'no';
  updateAction();
  setOptions(true);
  panel.hidden = false;
  checkbox.focus();
};
panel.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (!returnFocus && !options.hidden) {
    setOptions(false);
    toggle.focus();
  } else closePanel();
});
const saved = choice();
// Keep the opening layout stable when the floating card is dismissed.
panel.toggleAttribute('data-first-visit', !saved);
panel.hidden = Boolean(saved);
if (saved === 'yes') start();
else clearAnalytics();
function sync() {
  const current = choice();
  if (current !== 'yes') stop();
  else start();
  panel.hidden = Boolean(current);
}
window.addEventListener('storage', e => { if (!e.key || e.key === key) sync(); });
window.addEventListener('pageshow', e => { if (e.persisted) sync(); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && enabled && choice() !== 'yes') stop();
});

document.addEventListener('click', e => {
  if (!enabled) return;
  const a = e.target.closest('a[href]');
  if (!a) return;
  if (a.matches('#directions .route')) return track('directions_click');
  if (a.matches('.review-source a,.review-privacy')) return track('google_reviews_click');
  const method = a.protocol === 'mailto:' ? 'email' : a.hostname === 'wa.me' ? 'whatsapp'
    : a.protocol === 'tel:' ? (a.pathname.startsWith('01543') ? 'landline' : 'mobile') : null;
  if (!method) return;
  const placement = a.closest('.header') ? 'header'
    : a.closest('.hero') ? 'hero' : a.closest('#directions') ? 'directions'
    : a.closest('#contact') ? 'contact' : 'body';
  track('click_' + method,{contact_method:method,button_location:placement});
  if (live) navigator.sendBeacon('/.netlify/functions/contact-tap',
    new URLSearchParams({type:method,landingPage:landing,contactPage:page}));
},{capture:true});

function measureEngagement() {
  const thresholds = [25,50,75,90];
  let pending = false;
  window.addEventListener('scroll', () => {
    if (pending || !thresholds.length || scrollY <= 0) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const percent = 100*(scrollY + innerHeight)/document.documentElement.scrollHeight;
      while (percent >= thresholds[0]) track('scroll_depth',{depth_percent:thresholds.shift()});
    });
  },{passive:true});
  const contact = document.querySelector('#contact');
  if (contact && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e=>e.isIntersecting)) return;
      observer.disconnect();
      track('contact_section_view');
    },{threshold:.1});
    observer.observe(contact);
  }
  for (const [selector,name] of [['#project-grid','gallery'],['#review-quotes','review'],['#installation-stages','installation']]) {
    const rail = document.querySelector(selector);
    if (!rail) continue;
    let last = rail.scrollLeft, timer;
    rail.addEventListener('scroll', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (Math.abs(rail.scrollLeft-last)>20) track(name+'_interaction');
        last = rail.scrollLeft;
      },200);
    },{passive:true});
  }
}
