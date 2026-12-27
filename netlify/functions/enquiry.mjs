import { getStore } from '@netlify/blobs';
import { screen } from '../lib/screen.mjs';

export const config = {
  path: '/api/enquiry',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip'], windowSize: 60, windowLimit: 12 }
};

export default async function enquiry(request) {
  try {
    const name = process.env.CONTEXT === 'production' ? 'enquiry-live' : 'enquiry-preview';
    return await screen(request, getStore({ name, consistency: 'strong' }), process.env.ROOF_FORM_ID);
  } catch {
    return Response.json({}, { status: 503 });
  }
}
