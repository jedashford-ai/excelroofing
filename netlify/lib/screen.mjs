import { createHmac, randomBytes } from 'node:crypto';
import { contactValue } from '../../src/scripts/contact-value.js';

const windowMs = 600000;
const reply = (status, data = {}) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store' }
});

function salesPitch(message) {
  const text = message.toLowerCase().replace(/\s+/g, ' ');
  const service = /\b(seo|backlinks?|search engine optimi[sz]ation|digital marketing|web design|lead generation)\b/;
  const offer = /\b(we offer|we provide|i offer|our services|our agency|we specialise in|we specialize in|free audit|seo services|seo packages|your website|your rankings|first page of google|grow your business)\b/;
  const roofing = /\b(my|our|the|a) (?:flat |garage |extension |felt |leaking )?(roof|roofing repair|garage|extension|leak)\b|\b(roof leaks?|roof is leaking|water ingress|roof repair quote)\b/;
  return service.test(text) && offer.test(text) && !roofing.test(text);
}

async function getSalt(store) {
  const existing = await store.get('salt');
  if (existing) return existing;
  const salt = randomBytes(32).toString('hex');
  const result = await store.set('salt', salt, { onlyIfNew: true });
  return result.modified ? salt : store.get('salt');
}

export async function screen(request, store, formId, now = Date.now()) {
  if (request.method !== 'POST') return reply(405);
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply(403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply(415);
  if (!formId) return reply(503);
  if (Number(request.headers.get('content-length')) > 20000) return reply(413);
  const body = await request.text();
  if (body.length > 20000) return reply(413);
  let data;
  try { data = JSON.parse(body); } catch { return reply(400); }
  if (!data || data.botcheck) return reply(400);
  const salt = await getSalt(store);
  const hash = value => createHmac('sha256', salt).update(value).digest('hex');
  if (data.start === true) {
    const id = now + '.' + randomBytes(12).toString('hex');
    return reply(200, { token: id + '.' + hash(id) });
  }
  const [time, nonce, signature] = String(data.token).split('.');
  const elapsed = now - Number(time);
  if (signature !== hash(time + '.' + nonce) || elapsed > 86400000) return reply(403);
  if (elapsed < 1500) return reply(425, { wait: 1500 - elapsed });
  const { name, contact, message } = data;
  if (![name, contact, message].every(v => typeof v === 'string' && v.trim())
    || name.length > 90 || message.length > 2500 || /[\r\n]/.test(name + contact)) return reply(400);
  const parsed = contactValue(contact.trim());
  if (!parsed) return reply(400);
  if (salesPitch(message)) return reply(422);

  // One small, strongly consistent rolling list. Concurrent requests must win
  // the conditional write before they can proceed. Never store raw enquiries.
  const key = hash('contact:' + parsed.key);
  for (let attempt = 0; attempt < 4; attempt++) {
    const previous = await store.getWithMetadata('recent', { type: 'json' });
    const recent = (previous?.data ?? []).filter(item => now - item.at < windowMs);
    if (recent.some(item => item.key === key)) return reply(409);
    recent.push({ key, at: now });
    const result = await store.setJSON('recent', recent,
      previous ? { onlyIfMatch: previous.etag } : { onlyIfNew: true });
    if (result.modified) return reply(200, { formId });
  }
  return reply(503);
}
