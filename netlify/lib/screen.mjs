import { createHmac, randomBytes } from 'node:crypto';
import { confirmation, notification } from './mail.mjs';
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

export async function screen(request, store, send, now = Date.now()) {
  if (request.method !== 'POST') return reply(405);
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply(403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply(415);
  if (!send) return reply(503);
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

  const lead = { name, contact: contact.trim(), message, page: typeof data.page === 'string' ? data.page : '/', email: parsed.type === 'email' };
  const key = hash('contact:' + parsed.key);
  const id = hash(JSON.stringify([nonce, lead]));
  // Reserve the allowance atomically. Keep contact hashes for ten minutes
  // and anonymous usage totals for a rolling day across all eight pages.
  for (let attempt = 0; attempt < 5; attempt++) {
    const previous = await store.getWithMetadata('delivery', { type: 'json' });
    const state = previous?.data ?? { recent: [], usage: [] };
    state.recent = state.recent.filter(item => now - item.at < windowMs);
    state.usage = state.usage.filter(item => now - item.at < 86400000);
    let entry = state.recent.find(item => item.key === key);
    if (entry) {
      if (entry.id !== id || entry.sent || now - entry.at < 15000) return reply(409);
      // After an ambiguous timeout, retry the same payload with the same provider key.
      entry.at = now;
    } else {
      const used = state.usage.reduce((sum, item) => sum + item.count, 0);
      if (used >= 60) return reply(503);
      const confirm = lead.email && used < 40 && parsed.key !== 'contact@excelroofingltd.com';
      entry = { id, key, at: now, confirm };
      state.recent.push(entry);
      state.usage.push({ at: now, count: confirm ? 2 : 1 });
    }
    const result = await store.setJSON('delivery', state,
      previous ? { onlyIfMatch: previous.etag } : { onlyIfNew: true });
    if (!result.modified) continue;

    try {
      await send(notification(lead), 'lead-' + id);
    } catch {
      console.error('Enquiry delivery unconfirmed');
      return reply(502);
    }
    if (entry.confirm) {
      try {
        await send(confirmation(lead), 'receipt-' + id);
      } catch {
        console.warn('Enquiry accepted but confirmation unavailable');
      }
    }
    // Delivery is already successful. Never report failure for a bookkeeping error.
    entry.sent = true;
    if (result.etag) {
      try { await store.setJSON('delivery', state, { onlyIfMatch: result.etag }); }
      catch { console.warn('Delivery status update unavailable'); }
    }
    return reply(200, { success: true });
  }
  return reply(503);
}
