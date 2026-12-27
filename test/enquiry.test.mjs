import test from 'node:test';
import assert from 'node:assert/strict';
import { screen } from '../netlify/lib/screen.mjs';
import { contactValue } from '../src/scripts/contact-value.js';

const origin = 'https://excelroofingltd.com';
const lead = { name: 'Example', contact: '07700 900123', message: 'Can you quote for my flat roof?' };

async function setup(send = async () => {}) {
  let current = null;
  const store = {
    get: async () => 'test salt',
    getWithMetadata: async () => structuredClone(current),
    setJSON: async (_, data, condition) => {
      if (current ? current.etag !== condition.onlyIfMatch : !condition.onlyIfNew) return { modified: false };
      current = { data: structuredClone(data), etag: String(Number(current?.etag ?? 0) + 1) };
      return { modified: true };
    }
  };
  const post = (data, now = 2000) => screen(new Request(origin + '/api/enquiry', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(data)
  }), store, send, now);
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

test('Zoho first, customer second, no message or untrusted links reflected in confirmation', async () => {
  const sent = [];
  const post = await setup(async mail => sent.push(mail));
  const result = await post({ name: 'Alex Smith', contact: 'alex@example.org', message: '<img src=x> https://example.org', page: '/flat-roof-repairs/' });
  assert.deepEqual(await result.json(), {success:true});
  assert.equal(sent.length, 2);
  const [lead, receipt] = sent;
  assert.deepEqual(lead.to, ['contact@excelroofingltd.com']);
  assert.equal(lead.reply_to,'alex@example.org');
  assert.match(lead.html,/&lt;img/);
  assert.match(lead.text,/excelroofingltd.com\/flat-roof-repairs\//);
  assert.deepEqual(receipt.to, [lead.reply_to]);
  assert.equal(receipt.reply_to,lead.to[0]);
  assert.match(receipt.html,/Hi Alex,/);
  assert.doesNotMatch(receipt.html + receipt.text,/example.org/);
  assert.match(receipt.html,/447973673255/);
});

test('phone only sends a single notice with no misleading reply address', async () => {
  const sent = [];
  const post = await setup(async mail => sent.push(mail));
  await post({page:'https://example.org'});
  assert.equal(sent.length,1);
  assert.equal(sent[0].reply_to,undefined);
  assert.doesNotMatch(sent[0].text,/example.org/);
});

test('failed notification prevents confirmation and retry reuses the idempotency key', async () => {
  const keys = [];
  const post = await setup(async (_,key) => {
    keys.push(key);
    if (keys.length === 1) throw new Error();
  });
  const request = { contact: 'alex@example.org' };
  assert.equal((await post(request)).status,502);
  assert.equal(keys.length,1);
  assert.equal((await post(request,18000)).status,200);
  assert.equal(keys[0],keys[1]);
  assert.notEqual(keys[1],keys[2]);
  assert.equal((await post(request,19000)).status,409);
});

test('confirmation failure still returns success for an accepted lead', async () => {
  const post = await setup(async (_,key) => { if (key.startsWith('receipt-')) throw new Error(); });
  assert.equal((await post({contact:'customer@example.org'})).status,200);
});

test('last 20 slots prioritise the business and excess sends are rejected', async () => {
  const sent = [];
  const post = await setup(async (_,key) => sent.push(key));
  for (let i=0; i<40; i++) assert.equal((await post({contact:'client'+i+'@example.org'})).status,200);
  assert.equal(sent.length,60);
  assert.equal(sent.filter(k=>k.startsWith('lead-')).length,40);
  assert.equal((await post({})).status,503);
  assert.equal((await post({},86401000)).status,403);
});
