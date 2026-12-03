import assert from 'node:assert/strict';
import test from 'node:test';
import { dailyTally, dayInLondon, keepTap, tallyDeploy, tapMethod } from '../netlify/lib/contact-tally.mjs';
import { makeTapHandler } from '../netlify/functions/contact-tap.mjs';
import { makeReportHandler } from '../netlify/functions/contact-tap-report.mjs';

const preview = { deploy: { context: 'deploy-preview' } };
const production = { deploy: { context: 'production', published: true } };
const base = 'https://local.example';
const request = (body, origin = base) => new Request(base + '/tap', {
  method: 'POST', body, headers: { origin }
});

function memoryStore() {
  const keys = new Set();
  return {
    async set(key) { keys.add(key); },
    list({ directories, prefix, paginate }) {
      if (directories) return Promise.resolve({ directories: [...new Set([...keys].map(key => key.split('/')[0] + '/'))] });
      assert.ok(paginate);
      return (async function* () {
        for (const key of keys) if (key.startsWith(prefix)) yield { blobs: [{ key }] };
      })();
    }
  };
}

test('counts both phone numbers as calls; rejects unknown contact kinds', () => {
  assert.equal(tapMethod('type=mobile&landingPage=lichfield'), 'calls');
  assert.equal(tapMethod('landline'), 'calls');
  assert.equal(tapMethod('whatsapp'), 'whatsapp');
  assert.equal(tapMethod('type=email'), null);
  assert.equal(tapMethod('type=__proto__'), null);
});

test('uses London date at the DST boundary and isolates unpublished deploys', () => {
  assert.equal(dayInLondon(new Date('2026-07-01T23:30:00Z')), '2026-07-02');
  assert.equal(dayInLondon(new Date('2026-12-01T23:30:00Z')), '2026-12-01');
  assert.equal(tallyDeploy(preview), 'preview');
  assert.equal(tallyDeploy(production), 'production');
  assert.equal(tallyDeploy({ deploy: { context: 'production', published: false } }), null);
});

test('concurrent taps all survive and the report scans every page but omits old dates', async () => {
  const store = memoryStore();
  const now = new Date('2026-12-03T16:00:00Z');
  await Promise.all(Array.from({ length: 20 }, () => keepTap(store, 'calls', now)));
  await keepTap(store, 'whatsapp', now);
  await keepTap(store, 'calls', new Date('2026-10-01T00:00:00Z'));
  assert.deepEqual(await dailyTally(store, now), [{ day: '2026-12-03', calls: 20, whatsapp: 1 }]);
});

test('records only successful eligible same-origin requests; storage errors are not successes', async () => {
  const store = memoryStore();
  const handler = makeTapHandler(mode => { assert.equal(mode, 'preview'); return store; });
  assert.equal((await handler(request('type=mobile'), preview)).status, 204);
  assert.equal((await handler(request('type=whatsapp', 'https://other.example'), preview)).status, 403);
  assert.equal((await handler(request('type=typo'), preview)).status, 400);
  assert.equal((await handler(request('x'.repeat(257)), preview)).status, 413);
  assert.equal((await handler(new Request(base), preview)).status, 405);
  const broken = makeTapHandler(() => { throw new Error('No store'); });
  assert.equal((await broken(request('type=mobile'), preview)).status, 503);
});

test('preview report labels test data and CSV; production reports fail closed without credential', async () => {
  const previewStore = memoryStore();
  const productionStore = memoryStore();
  const token = 'a'.repeat(32);
  const report = makeReportHandler(mode => mode === 'production' ? productionStore : previewStore, () => token);
  await keepTap(previewStore, 'whatsapp');
  assert.match(await (await report(new Request(base), preview)).text(), /PREVIEW ONLY/);
  const csv = await report(new Request(base + '?format=csv'), preview);
  assert.match(await csv.text(), /\d{4}-\d{2}-\d{2},0,1/);
  assert.match(csv.headers.get('cache-control'), /no-store/);
  assert.equal((await report(new Request(base + '?token=' + token), production)).status, 404);
  assert.equal((await report(new Request(base, { headers: { authorization: 'Bearer wrong' } }), production)).status, 404);
  const prod = await report(new Request(base + '?format=csv', { headers: { authorization: 'Bearer ' + token } }), production);
  assert.equal(prod.status, 200);
  assert.equal(await prod.text(), 'uk_date,call_taps,whatsapp_taps\n');
});
