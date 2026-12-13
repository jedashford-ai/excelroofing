import { roofingPages } from '../../src/data/roofing-pages.mjs';

const contactTypes = new Set(['mobile', 'landline', 'whatsapp', 'email']);

export default async function recordContactTap(request) {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return new Response(null, { status: 403 });
  }
  const body = await request.text();
  // Older cached pages send only the contact type.
  const fields = new URLSearchParams(body);
  const type = fields.get('type') ?? body;
  if (!contactTypes.has(type)) return new Response(null, { status: 400 });
  const pageName = value => Object.values(roofingPages).includes(value) ? value : 'unknown';
  console.info(JSON.stringify({
    event: 'contact_tap', type,
    landingPage: pageName(fields.get('landingPage')),
    contactPage: pageName(fields.get('contactPage'))
  }));
  return new Response(null, { status: 204 });
}
