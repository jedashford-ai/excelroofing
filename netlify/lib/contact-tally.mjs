import { randomUUID, timingSafeEqual } from 'node:crypto';
import { getDeployStore, getStore } from '@netlify/blobs';

const storeName = 'contact-tap-tally-v1';
const londonDay = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit'
});

export function dayInLondon(date) {
  const parts = Object.fromEntries(londonDay.formatToParts(date).map(({ type, value }) => [type, value]));
  return parts.year + '-' + parts.month + '-' + parts.day;
}

export function tapMethod(body) {
  const type = new URLSearchParams(body).get('type') ?? body;
  if (type === 'mobile' || type === 'landline') return 'calls';
  if (type === 'whatsapp') return 'whatsapp';
  return null;
}

export function tallyDeploy(context) {
  if (context?.deploy?.context === 'production' && context.deploy.published) return 'production';
  if (context?.deploy?.context === 'deploy-preview') return 'preview';
  return null;
}

export function openTallyStore(mode) {
  return mode === 'production'
    ? getStore({ name: storeName, consistency: 'strong' })
    : getDeployStore({ name: storeName, consistency: 'strong' });
}

export async function keepTap(store, method, now = new Date()) {
  // A distinct marker per accepted tap avoids lost updates from concurrent writes.
  await store.set(dayInLondon(now) + '/' + method + '/' + randomUUID(), '1');
}

export function validToken(header, token) {
  if (!token || token.length < 32) return false;
  const given = Buffer.from(header ?? '');
  const expected = Buffer.from('Bearer ' + token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function dailyTally(store, now = new Date()) {
  const earliest = dayInLondon(new Date(now.getTime() - 34 * 86_400_000));
  const latest = dayInLondon(now);
  const daily = new Map();
  // Walk only the date prefixes in the reporting window, even as older records accumulate.
  const root = await store.list({ directories: true });
  const dates = root.directories.map(prefix => prefix.slice(0, -1))
    .filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= earliest && day <= latest);
  await Promise.all(dates.map(async day => {
    const row = { day, calls: 0, whatsapp: 0 };
    for await (const page of store.list({ prefix: day + '/', paginate: true })) {
      for (const { key } of page.blobs) {
        const method = key.split('/')[1];
        if (method === 'calls' || method === 'whatsapp') row[method]++;
      }
    }
    if (row.calls || row.whatsapp) daily.set(day, row);
  }));
  return [...daily.values()].sort((a, b) => b.day.localeCompare(a.day));
}
