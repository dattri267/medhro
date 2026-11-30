'use strict';
// End-to-end checks against a real running server. Usage: npm test  (starts its own server on a free port)
const { server } = require('../server');
const assert = require('assert');
let cookie = '';
let base = '';
async function call(path, body) {
  const r = await fetch(base + '/api' + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  return { status: r.status, json: await r.json() };
}
const say = async (text, extra) => (await call('/command', { text, ...(extra || {}) })).json;
const confirm = async (r) => (await call('/confirm', { actions: r.cards.map((c) => c.action), heard: r.heard })).json;
const cust = (v, name) => v.customers.find((c) => c.name.startsWith(name));
const sup = (v, name) => v.suppliers.find((s) => s.name.startsWith(name));
const prod = (v, name) => v.products.find((p) => p.name.startsWith(name));
let passed = 0;
async function test(name, fn) { try { await fn(); passed++; console.log('  ok  ', name); } catch (e) { console.log('  FAIL', name, '\n      ', e.message); process.exitCode = 1; } }

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port;
  console.log('Medhro end-to-end tests');
  let v = (await call('/state')).json;

  await test('starts with a populated demo shop and a Needs Attention list', () => {
    assert(v.customers.length >= 6 && v.products.length >= 8); assert(v.attention.length >= 6);
    assert(v.attention.some((a) => a.kind === 'udhaar' && /Irfan/.test(a.title)));
    assert(v.attention.some((a) => a.kind === 'lowstock'));
    assert(v.attention.some((a) => a.kind === 'expiry'));
  });

  await test('1. udhaar by voice: nothing saved before confirm, then balance + stock change', async () => {
    const before = cust(v, 'Sunita').balance, stockBefore = prod(v, 'Aashirvaad').stock;
    const r = await say('Sunita Devi ko 2 Aashirvaad atta aur ek Tata namak udhaar diya');
    assert.equal(r.kind, 'actions'); assert.equal(r.cards[0].action.type, 'udhaar');
    assert.equal(cust((await call('/state')).json, 'Sunita').balance, before, 'saved before confirm');
    const c = await confirm(r); assert(c.ok);
    assert.equal(cust(c.view, 'Sunita').balance, before + 2 * 265 + 28);
    assert.equal(prod(c.view, 'Aashirvaad').stock, stockBefore - 2);
    v = c.view;
  });

  await test('2. payment by UPI lowers balance and shows in history', async () => {
    const before = cust(v, 'Mohd. Irfan').balance;
    const r = await say('Irfan bhai ne 800 rupaye diye, UPI se'); assert.equal(r.cards[0].action.mode, 'upi');
    const c = await confirm(r);
    const i = cust(c.view, 'Mohd. Irfan'); assert.equal(i.balance, before - 800);
    assert(i.timeline[0].type === 'payment' && i.timeline[0].mode === 'upi' && i.timeline[0].amount === 800);
    v = c.view;
  });

  await test('3. supplier purchase raises stock and creates a due date', async () => {
    const before = sup(v, 'Sharma').pending, stock = prod(v, 'Parle-G').stock;
    const r = await say('Sharma Distributors se Parle-G ke 3 dabbe aaye, 1300 ka bill, payment Friday ko');
    const a = r.cards[0].action; assert.equal(a.type, 'purchase'); assert.equal(a.items[0].qty, 300);
    const c = await confirm(r);
    assert.equal(sup(c.view, 'Sharma').pending, before + 1300); assert.equal(prod(c.view, 'Parle-G').stock, stock + 300);
    assert(new Date(a.due + 'T00:00:00Z').getUTCDay() === 5, 'due is not a Friday');
    v = c.view;
  });

  await test('4. cash sale reduces stock and adds to todays sales', async () => {
    const sales = v.overview.todaySales, maggi = prod(v, 'Maggi').stock, butter = prod(v, 'Amul Butter').stock;
    const r = await say('Aaj 12 Maggi aur 5 Amul butter cash mein bik gaye'); assert.equal(r.cards[0].action.type, 'sale');
    const c = await confirm(r);
    assert.equal(prod(c.view, 'Maggi').stock, maggi - 12); assert.equal(prod(c.view, 'Amul Butter').stock, butter - 5);
    assert.equal(c.view.overview.todaySales, sales + 12 * 14 + 5 * 58); v = c.view;
  });

  await test('5. "Kal kya dhyan rakhna hai" returns a spoken briefing', async () => {
    const r = await say('Kal mujhe kis cheez ka dhyan rakhna hai?'); assert.equal(r.kind, 'answer');
    assert(r.answer.lines.length >= 3 && r.answer.speak.length > 40);
  });

  await test('two Rameshes: asks which one, then proceeds', async () => {
    const r = await say('Ramesh ko 500 ka udhaar diya'); assert.equal(r.kind, 'ask'); assert.equal(r.ask.options.length, 2);
    const o = r.ask.options.find((x) => /Kushwaha/.test(x.label)).resolve;
    const r2 = await say('Ramesh ko 500 ka udhaar diya', { resolve: { [o.key]: o.id } });
    assert.equal(r2.kind, 'actions'); assert(/Kushwaha/.test(r2.cards[0].card.text));
  });

  await test('missing amount: card blocked until fixed by voice correction', async () => {
    const r = await say('Pooja ne diye'); assert.equal(r.kind, 'actions'); assert(r.cards[0].card.missing.includes('amount'));
    const r2 = await say('nahi 600 tha', { pending: r.cards.map((c) => c.action) });
    assert.equal(r2.cards[0].action.amount, 600); assert.equal(r2.cards[0].card.missing.length, 0);
  });

  await test('two actions in one sentence become two cards', async () => {
    const r = await say('Anil ko ek tel udhaar diya aur Pooja ne 300 diye'); assert.equal(r.cards.length, 2);
  });

  await test('Devanagari speech output is understood', async () => {
    const r = await say('सुनीता देवी को 2 आशीर्वाद आटा और एक टाटा नमक उधार दिया'); assert.equal(r.cards[0].action.type, 'udhaar'); assert.equal(r.cards[0].action.items.length, 2);
    const r2 = await say('इरफान भाई ने आठ सौ रुपये दिए यूपीआई से'); assert.equal(r2.cards[0].action.amount, 800); assert.equal(r2.cards[0].action.mode, 'upi');
  });

  await test('paying a supplier removes it from Needs Attention', async () => {
    const st = (await call('/state')).json;
    assert(st.attention.some((a) => a.id.startsWith('due-') && /Kishan/.test(a.title)));
    const r = await say('Kishan Dairy ko 1450 diye'); const c = await confirm(r);
    assert(!c.view.attention.some((a) => a.id.startsWith('due-') && /Kishan/.test(a.title))); assert(c.goneCount >= 1); v = c.view;
  });

  await test('undo restores the previous records', async () => {
    const before = cust(v, 'Pooja').balance;
    const r = await say('Pooja ko 100 ka udhaar diya'); const c = await confirm(r);
    assert.equal(cust(c.view, 'Pooja').balance, before + 100);
    const u = await call('/undo', { logId: c.logId }); assert.equal(u.status, 200); assert.equal(cust(u.json.view, 'Pooja').balance, before);
  });

  await test('cash-gap warning appears when a big purchase is due and names who to collect from', async () => {
    await call('/reset', {});
    const r = await say('Gupta Oil se tel ke 3 carton aaye, 9000 ka bill, payment parso ko');
    assert.equal(r.kind, 'actions', JSON.stringify(r).slice(0, 200));
    const c = await confirm(r);
    const gap = c.view.attention.find((a) => a.kind === 'gap');
    assert(gap, 'no gap card'); assert(/vasooli/i.test(gap.extra) && /Irfan|Ramesh/.test(gap.extra), gap.extra);
    assert(c.fresh.some((f) => f.id === 'gap'), 'gap not reported as new');
    console.log('        ->', gap.title, '|', gap.extra);
  });

  await test('voice endpoint without a key says "key not set" instead of failing', async () => {
    const r = await call('/transcribe', undefined); // GET is 404; use POST
    const p = await fetch(base + '/api/transcribe', { method: 'POST', headers: { 'Content-Type': 'audio/webm', cookie }, body: Buffer.alloc(2000) });
    const j = await p.json(); assert.equal(p.status, 503); assert(j.keyNotSet); void r;
  });

  await test('realistic shopkeeper phrases: Hindi & Devanagari numbers, dates, expenses, and spellings', async () => {
    // 1. Hindi numbers: dedh sau (150), sawa do hazaar (2250), dhai sau (250), sade teen hazaar (3500)
    const r1 = await say('Sunita Devi ko dedh sau ka udhaar diya');
    assert.equal(r1.cards[0].action.amount, 150); assert.equal(r1.cards[0].action.type, 'udhaar');
    const r2 = await say('Irfan ne sawa do hazaar rupaye diye');
    assert.equal(r2.cards[0].action.amount, 2250); assert.equal(r2.cards[0].action.type, 'payment');
    const r3 = await say('Anil ko dhai sau ka udhaar diya');
    assert.equal(r3.cards[0].action.amount, 250);
    const r4 = await say('Sharma Distributors ko sade teen hazaar diye');
    assert.equal(r4.cards[0].action.amount, 3500); assert.equal(r4.cards[0].action.type, 'supplier_payment');

    // 2. Devanagari numbers: डेढ़ सौ (150), सवा दो हजार (2250), साढ़े तीन हजार (3500)
    const rDev1 = await say('सुनीता देवी को डेढ़ सौ का उधार दिया');
    assert.equal(rDev1.cards[0].action.amount, 150); assert.equal(rDev1.cards[0].action.type, 'udhaar');
    const rDev2 = await say('इरफान भाई ने सवा दो हजार रुपये फोनपे से दिए');
    assert.equal(rDev2.cards[0].action.amount, 2250); assert.equal(rDev2.cards[0].action.mode, 'upi');
    const rDev3 = await say('रमेश वर्मा को ढाई सौ का उधार दिया');
    assert.equal(rDev3.cards[0].action.amount, 250);

    // 3. Devanagari butter (बटर) disambiguation: not confused with 72 (bahattar)
    const rButter = await say('आज 5 पैकेट मैगी और 2 बटर बिक गए');
    assert.equal(rButter.cards[0].action.items.length, 2);
    assert.equal(rButter.cards[0].action.amount, 5 * 14 + 2 * 58); // 186

    // 4. Dates: parso (+2), Devanagari परसों, Friday ko, Somvar ko, Devanagari बुधवार
    const rParso = await say('Sharma ji se 2 carton Maggi aayi, 1200 ka bill, payment parso');
    assert.equal(rParso.cards[0].action.amount, 1200);
    const expectedParso = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
    assert.equal(rParso.cards[0].action.due, expectedParso);

    const rFri = await say('Sharma Distributors se Parle-G aaya 2000 ka bill payment Friday ko');
    assert(new Date(rFri.cards[0].action.due + 'T00:00:00Z').getUTCDay() === 5);

    const rSom = await say('Sharma Distributors se Parle-G ke 2 dabbe aaye 1000 ka bill Somvar ko payment');
    assert(new Date(rSom.cards[0].action.due + 'T00:00:00Z').getUTCDay() === 1);

    // 5. Customer saying "X ne ... udhaar liya" recognized as udhaar (not payment)
    const rNeUdhaar = await say('Anil ne surf aur sabun udhaar liya 300 rupaye');
    assert.equal(rNeUdhaar.cards[0].action.type, 'udhaar');
    assert.equal(rNeUdhaar.cards[0].action.amount, 300);

    // 6. Expenses: Devanagari and Hinglish
    const rExp1 = await say('दुकान का किराया 6000 रुपये दिया');
    assert.equal(rExp1.cards[0].action.type, 'expense'); assert.equal(rExp1.cards[0].action.category, 'Kiraya');
    const rExp2 = await say('बिजली का बिल 1500 भरा');
    assert.equal(rExp2.cards[0].action.type, 'expense'); assert.equal(rExp2.cards[0].action.category, 'Bijli');
    const rExp3 = await say('Raju helper ko 500 tankhwa di');
    assert.equal(rExp3.cards[0].action.type, 'expense'); assert.equal(rExp3.cards[0].action.category, 'Salary');
    const rExp4 = await say('Auto bhada 150 rupaye');
    assert.equal(rExp4.cards[0].action.type, 'expense'); assert.equal(rExp4.cards[0].action.category, 'Transport');

    // 7. Product spelling variations
    const rSp = await say('Sunita Devi ko 1 packet ashirwad aata aur do packet tata namak diya');
    assert.equal(rSp.cards[0].action.type, 'udhaar'); assert.equal(rSp.cards[0].action.items.length, 2);
  });

  await test('reset restores demo data', async () => {
    const r = await call('/reset', {}); assert.equal(r.status, 200); assert(r.json.view.attention.length >= 6);
  });

  console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
  server.close();
})();
