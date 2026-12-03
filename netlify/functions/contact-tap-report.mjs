import { dailyTally, openTallyStore, tallyDeploy, validToken } from '../lib/contact-tally.mjs';

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff'
};

function html(rows, preview) {
  const entries = rows.map(({ day, calls, whatsapp }) =>
    '<tr><th scope="row">' + day + '</th><td>' + calls + '</td><td>' + whatsapp + '</td></tr>').join('');
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Contact tap tally | Excel Roofing</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#eef4fa;color:#102639;font:1rem/1.55 system-ui,sans-serif}
main{max-width:44rem;margin:3rem auto;padding:clamp(1rem,5vw,2.5rem);background:white;border-radius:1rem}
h1{line-height:1.1}small{font-weight:700;color:#34577b}table{width:100%;border-collapse:collapse;text-align:left}
td,th{border-bottom:1px solid #dfe7ef;padding:.65rem .35rem}a{color:#174b80}
</style></head><body><main><small>EXCEL ROOFING · ${preview ? 'PREVIEW ONLY' : 'CONTACT REPORT'}</small>
<h1>Daily contact taps</h1>
<p>Call and WhatsApp link taps, by UK date. These are all-source contact attempts, not confirmed calls, conversations or enquiries.</p>
${preview ? '<p><strong>Preview activity only.</strong> These counts can include tests and do not include live customer activity.</p>' : ''}
<table><caption>Recorded dates in the last 35 days</caption>
<thead><tr><th scope="col">UK date</th><th scope="col">Call taps</th><th scope="col">WhatsApp taps</th></tr></thead>
<tbody>${entries || '<tr><td colspan="3">No tap records available in this window.</td></tr>'}</tbody></table>
<p>Unlisted dates have no recorded taps in this report; this does not establish historical coverage.</p>
${preview ? '<p><a href="?format=csv">Download preview CSV</a></p>' : ''}
</main></body></html>`;
}

export function makeReportHandler(openStore = openTallyStore, getToken = () => process.env.CONTACT_TAP_REPORT_TOKEN) {
  return async function contactTapReport(request, context) {
    if (request.method !== 'GET') return new Response(null, { status: 405, headers });
    const mode = tallyDeploy(context);
    if (!mode || (mode === 'production' && !validToken(request.headers.get('authorization'), getToken()))) {
      return new Response(null, { status: 404, headers });
    }
    try {
      const rows = await dailyTally(openStore(mode));
      const csv = new URL(request.url).searchParams.get('format') === 'csv';
      return csv
        ? new Response('uk_date,call_taps,whatsapp_taps\n' + rows.map(r => [r.day, r.calls, r.whatsapp].join(',')).join('\n') + (rows.length ? '\n' : ''),
          { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="contact-taps.csv"' } })
        : new Response(html(rows, mode === 'preview'), { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
    } catch {
      console.error('contact_tap_tally_read_failed');
      return new Response('Tap data is temporarily unavailable.', { status: 503, headers });
    }
  };
}

export default makeReportHandler();
