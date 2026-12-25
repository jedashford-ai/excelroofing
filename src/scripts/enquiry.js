const form = document.querySelector('#roof-enquiry');
const panel = form.closest('details');
const submit = form.querySelector('button');
const status = panel.querySelector('[role="status"]');
const fields = ['name','contact','message'].map(name => form.elements.namedItem(name));
const phoneLayout = matchMedia('(max-width:760px)');
const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');
function syncPanel() {
  if (!phoneLayout.matches) panel.open = true;
  else if (!panel.contains(document.activeElement) && !status.textContent && !fields.some(field => field.value)) panel.open = false;
}
syncPanel();
phoneLayout.addEventListener('change',syncPanel);
panel.addEventListener('toggle', () => {
  if (panel.open && phoneLayout.matches && panel.getBoundingClientRect().bottom > innerHeight - 60) {
    panel.scrollIntoView({block:'start',behavior:reducedMotion.matches ? 'instant' : 'smooth'});
  }
});
for (const field of fields) field.addEventListener('input', () => field.setCustomValidity(''));

function validPhone(value) {
  return /^\+?[\d\s().-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g,''));
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled || form.elements.namedItem('botcheck').checked) return;
  const [name,contact,message] = fields.map(field => field.value.trim());
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
  fields[0].setCustomValidity(name ? '' : 'Please enter your name.');
  fields[1].setCustomValidity(isEmail || validPhone(contact) ? '' : 'Enter a phone number or an email address so Stuart can reply.');
  fields[2].setCustomValidity(message ? '' : 'Please add a brief message about your roof.');
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  data.set('name',name);
  data.set('message',message);
  data.delete('contact');
  data.set(isEmail ? 'email' : 'phone',contact);
  submit.disabled = true;
  submit.textContent = 'Sending…';
  status.textContent = '';
  fields.forEach(field => field.readOnly = true);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(),20000);
  try {
    const response = await fetch(form.action, {
      method:'POST', headers:{Accept:'application/json'}, body:data, signal:controller.signal
    });
    if (!response.ok || !(await response.json()).success) throw new Error('Submission not confirmed');
    form.reset();
    form.hidden = true;
    status.dataset.sent = '';
    status.textContent = 'Thank you. Your enquiry has been sent to Excel Roofing.';
  } catch {
    status.textContent = 'We couldn’t confirm delivery. Your message is still here. Please try again or call Stuart on 07973 673255.';
    fields.forEach(field => field.readOnly = false);
    submit.disabled = false;
    submit.textContent = 'Try again';
  } finally {
    clearTimeout(timeout);
    if (panel.open && (document.activeElement === document.body || panel.contains(document.activeElement))) {
      status.focus({preventScroll:true});
      status.scrollIntoView({block:'nearest',behavior:'instant'});
    }
  }
});
