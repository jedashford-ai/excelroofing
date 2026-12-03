import { keepTap, openTallyStore, tallyDeploy, tapMethod } from '../lib/contact-tally.mjs';

export function makeTapHandler(openStore = openTallyStore) {
  return async function recordContactTap(request, context) {
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    if (request.headers.get('origin') !== new URL(request.url).origin) {
      return new Response(null, { status: 403 });
    }
    if (Number(request.headers.get('content-length')) > 256) return new Response(null, { status: 413 });
    const body = await request.text();
    if (Buffer.byteLength(body) > 256) return new Response(null, { status: 413 });
    const method = tapMethod(body);
    if (!method) return new Response(null, { status: 400 });
    const mode = tallyDeploy(context);
    if (!mode) return new Response(null, { status: 204 });
    try {
      await keepTap(openStore(mode), method);
      return new Response(null, { status: 204 });
    } catch {
      console.error('contact_tap_tally_write_failed');
      return new Response(null, { status: 503 });
    }
  };
}

export default makeTapHandler();
