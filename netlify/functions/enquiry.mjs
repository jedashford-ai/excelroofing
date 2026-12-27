import { createHash } from 'node:crypto';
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
    const name = live ? 'enquiry-live' : 'enquiry-preview-26-check';
    const store = getStore({ name, consistency: 'strong' });
    if (!live && createHash('sha256').update(request.headers.get('x-preview-test') || '').digest('hex') === '2a7f636ff35d220822797312ebe90a9fb190564bbebf9fa8919fd8f41ed93c8b') {
      if (!process.env.RESEND_API_KEY) return Response.json({configured:false},{status:503});
      const sent = [];
      const status = [];
      const response = await screen(request, store, async (mail, key) => {
        if (!['contact@excelroofingltd.com','jed@excelroofingltd.com'].includes(mail.to[0])) throw new Error();
        mail.subject = '[TEST ONLY] ' + mail.subject;
        mail.html = mail.html.replace('https://excelroofingltd.com/images/email-logo.png','https://deploy-preview-26--excel-roofing-stuart-demo.netlify.app/images/email-logo.png');
        try {
          await sendMail(mail, 'preview-26-' + key.split('-')[0]);
          sent.push(key.split('-')[0]);
        } catch (err) { status.push(err.message.match(/\d{3}$/)?.[0] || 'timeout'); throw err; }
      });
      return Response.json({ ...await response.json(), sent, status }, {status:response.status});
    }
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
