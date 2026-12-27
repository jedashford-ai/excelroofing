import test from 'node:test';
import assert from 'node:assert/strict';
import { screen } from '../netlify/lib/screen.mjs';
import { contactValue } from '../src/scripts/contact-value.js';

const origin = 'https://excelroofingltd.com';
const lead = { name: 'Example', contact: '07700 900123', message: 'Can you quote for my flat roof?' };

async function setup() {
  let current = null;
  const store = {
    get: async () => 'test salt',
    getWithMetadata: async () => structuredClone(current),
    setJSON: async (_, data, condition) => {
      if (current ? current.etag !== condition.onlyIfMatch : !condition.onlyIfNew) return { modified: false };
      current = { data, etag: String(data.length) };
      return { modified: true };
    }
  };
  const post = (data, now = 2000) => screen(new Request(origin + '/api/enquiry', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(data)
  }), store, 'test-form', now);
  const { token } = await (await post({ start: true }, 0)).json();
  return (data, now) => post({ ...lead, token, ...data }, now);
}

test('normalises UK contact details and rejects malformed values', () => {
  for (const phone of ['+44 (0)7700 900123', '0044 7700 900123', lead.contact]) {
    assert.equal(contactValue(phone).key, '07700900123');
  }
  for (const bad of ['x@invalid', 'a..b@example.org', '123', '00000000000', '0789ABC1234']) {
    assert.equal(contactValue(bad), null);
  }
  assert.equal(contactValue('A+b@example.co.uk').type, 'email');
});
test('fast submissions must wait and cannot forge timing', async () => {
  const post = await setup();
  assert.equal((await post({}, 100)).status, 425);
  assert.equal((await post({token:'0.fake.fake'})).status, 403);
  assert.equal((await post({botcheck:true})).status, 400);
  assert.equal((await post({contact:'invalid'})).status, 400);
  assert.equal((await post({})).status, 200);
});
test('sales pitch blocked without blocking roof or link references', async () => {
  const post = await setup();
  const rejected = await post({ message:'We offer SEO services to grow your business.' });
  assert.equal(rejected.status, 422);
  assert.deepEqual(await rejected.json(), {});
  const allowed = await post({ message:'I saw your website. I work in SEO. My garage roof leaks. Photos https://example.org' });
  assert.equal(allowed.status, 200);
});
test('seven concurrent submissions reserve only one contact, expiring at ten minutes', async () => {
  const post = await setup();
  const results = await Promise.all(Array.from({length:7}, (_,i) => post({name:'Example ' + i, message:'Question ' + i})));
  assert.deepEqual(results.map(r=>r.status).sort(), [200,409,409,409,409,409,409]);
  assert.equal((await post({contact:'+44 7700 900123'},601999)).status,409);
  assert.equal((await post({},602000)).status,200);
});
test('separate customers can submit and email case changes do not bypass checks', async () => {
  const post = await setup();
  assert.equal((await post({contact:'Test@example.org'})).status,200);
  assert.equal((await post({contact:'test@example.org'})).status,409);
  assert.equal((await post({contact:'another@example.org'})).status,200);
});
