import { contactValue } from './contact-value.js';
const form = document.querySelector('#roof-enquiry');
const panel = form.closest('.enquiry');
const submit = form.querySelector('button');
const status = panel.querySelector('[role="status"]');
const fields = ['name','contact','message'].map(name => form.elements.namedItem(name));
for (const field of fields) field.addEventListener('input', () => field.setCustomValidity(''));

let started;
let retry;
const call = 'You can call Stuart on 07973 673255.';
const errors = {
  409: 'Another enquiry recently used these contact details. Please wait 10 minutes before trying again.',
  422: 'This form is for roofing enquiries. Please describe the roof and the work you need.',
  429: 'Too many attempts. Please wait a minute and try again.'
};

function check(payload, signal) {
  return fetch(form.action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload), signal
  });
}

function start() {
  started = check({ start: true }, AbortSignal.timeout(8000))
    .then(response => response.ok ? response.json() : null)
    .catch(() => null);
  return started;
}
form.addEventListener('focusin', () => { if (!started) start(); });

async function approve(payload, signal) {
  const fingerprint = JSON.stringify(payload);
  // A failed delivery can be retried without reserving the same contact twice.
  if (retry?.fingerprint === fingerprint && retry.expires > Date.now()) return retry.formId;
  const session = await started || await start();
  if (!session?.token) throw new Error();
  const request = { ...payload, token: session.token };
  let result = await check(request, signal);
  if (result.status === 425) {
    const { wait } = await result.json();
    await new Promise(resolve => setTimeout(resolve, wait + 50));
    result = await check(request, signal);
  }
  if (!result.ok) {
    started = null;
    throw new Error(String(result.status));
  }
  const { formId } = await result.json();
  if (!formId) throw new Error();
  retry = { fingerprint, formId, expires: Date.now() + 600000 };
  return formId;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled || form.elements.namedItem('botcheck').checked) return;
  const [name,contact,message] = fields.map(field => field.value.trim());
  const parsed = contactValue(contact);
  fields[0].setCustomValidity(name ? '' : 'Please enter your name.');
  fields[1].setCustomValidity(parsed ? '' : 'Enter a phone number or an email address so Stuart can reply.');
  fields[2].setCustomValidity(message ? '' : 'Please add a brief message about your roof.');
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  data.set('name',name);
  data.set('message',message);
  data.delete('contact');
  data.set(parsed.type,contact);
  submit.disabled = true;
  submit.textContent = 'Sending…';
  status.textContent = '';
  fields.forEach(field => field.readOnly = true);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(),20000);
  try {
    data.set('access_key', await approve({ name, contact, message, botcheck: data.has('botcheck') }, controller.signal));
    const response = await fetch('https://api.web3forms.com/submit', {
      method:'POST', headers:{Accept:'application/json'}, body:data, signal:controller.signal
    });
    if (!response.ok || !(await response.json()).success) throw new Error('Submission not confirmed');
    retry = null;
    form.reset();
    form.hidden = true;
    status.dataset.sent = '';
    status.textContent = 'Thank you. Your enquiry has been sent to Excel Roofing.';
  } catch (error) {
    status.textContent = errors[error.message] ? errors[error.message] + ' ' + call :
      'We couldn’t confirm delivery. Your message is still here. Please try again or call Stuart on 07973 673255.';
    fields.forEach(field => field.readOnly = false);
    submit.disabled = false;
    submit.textContent = 'Try again';
  } finally {
    clearTimeout(timeout);
    if (document.activeElement === document.body || panel.contains(document.activeElement)) {
      status.focus({preventScroll:true});
      status.scrollIntoView({block:'nearest',behavior:'instant'});
    }
  }
});
