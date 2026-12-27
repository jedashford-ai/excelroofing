import { getStore } from '@netlify/blobs';
import { sendMail } from '../lib/mail.mjs';
import { screen } from '../lib/screen.mjs';

export const config = {
  path: '/api/enquiry',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip'], windowSize: 60, windowLimit: 12 }
};

export default async function enquiry(request) {
  try {
    const live = ['excelroofingltd.com', 'www.excelroofingltd.com'].includes(new URL(request.url).hostname);
    const name = live ? 'enquiry-live' : 'enquiry-preview';
    const store = getStore({ name, consistency: 'strong' });
    if (!live) {
      // Public previews exercise the checks without consuming shared email quota.
      const response = await screen(request, store, async () => {});
      response.headers.set('X-Enquiry-Mode', 'preview');
      return response;
    }
    return await screen(request, store, process.env.RESEND_API_KEY ? sendMail : null);
  } catch {
    return Response.json({}, { status: 503 });
  }
}
