'use strict';
// End-to-end checks against a real running server. Usage: npm test  (starts its own server on a free port)
const { server } = require('../server');
const assert = require('assert');
let cookie = '';
let base = '';
async function call(path, body, lang = 'en') {
  const sep = path.includes('?') ? '&' : '?';
  const url = base + '/api' + path + (body === undefined ? `${sep}lang=${lang}` : '');
  const r = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Lang': lang, cookie },
    body: body === undefined ? undefined : JSON.stringify({ ...body, lang }),
  });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  return { status: r.status, json: await r.json() };
}
const say = async (text, extra, lang = 'en') => (await call('/command', { text, ...(extra || {}) }, lang)).json;
const confirm = async (r, lang = 'en') => (await call('/confirm', { actions: r.cards.map((c) => c.action), heard: r.heard }, lang)).json;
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

  await test('1. credit by English voice: nothing saved before confirm, then balance + stock change', async () => {
    const before = cust(v, 'Sunita').balance, stockBefore = prod(v, 'Aashirvaad').stock;
    const r = await say('Sunita Devi took 2 Aashirvaad atta and 1 Tata salt on credit');
    assert.equal(r.kind, 'actions'); assert.equal(r.cards[0].action.type, 'udhaar');
    assert.equal(cust((await call('/state')).json, 'Sunita').balance, before, 'saved before confirm');
    const c = await confirm(r); assert(c.ok);
    assert.equal(cust(c.view, 'Sunita').balance, before + 2 * 265 + 28);
    assert.equal(prod(c.view, 'Aashirvaad').stock, stockBefore - 2);
    v = c.view;
  });

  await test('2. payment by UPI in English lowers balance and shows in history', async () => {
    const before = cust(v, 'Mohd. Irfan').balance;
    const r = await say('Irfan bhai paid 800 rupees by UPI'); assert.equal(r.cards[0].action.mode, 'upi');
    const c = await confirm(r);
    const i = cust(c.view, 'Mohd. Irfan'); assert.equal(i.balance, before - 800);
    assert(i.timeline[0].type === 'payment' && i.timeline[0].mode === 'upi' && i.timeline[0].amount === 800);
    v = c.view;
  });

  await test('3. supplier purchase in English raises stock and creates a due date', async () => {
    const before = sup(v, 'Sharma').pending, stock = prod(v, 'Parle-G').stock;
    const r = await say('Received 3 cartons of Parle-G from Sharma Distributors, 1300 bill, payment Friday');
    const a = r.cards[0].action; assert.equal(a.type, 'purchase'); assert.equal(a.items[0].qty, 300);
    const c = await confirm(r);
    assert.equal(sup(c.view, 'Sharma').pending, before + 1300); assert.equal(prod(c.view, 'Parle-G').stock, stock + 300);
    assert(new Date(a.due + 'T00:00:00Z').getUTCDay() === 5, 'due is not a Friday');
    v = c.view;
  });

  await test('4. cash sale in English reduces stock and adds to todays sales', async () => {
    const sales = v.overview.todaySales, maggi = prod(v, 'Maggi').stock, butter = prod(v, 'Amul Butter').stock;
    const r = await say('Sold 12 Maggi and 5 Amul butter in cash today'); assert.equal(r.cards[0].action.type, 'sale');
    const c = await confirm(r);
    assert.equal(prod(c.view, 'Maggi').stock, maggi - 12); assert.equal(prod(c.view, 'Amul Butter').stock, butter - 5);
    assert.equal(c.view.overview.todaySales, sales + 12 * 14 + 5 * 58); v = c.view;
  });

  await test('5. English & Hindi briefings return localized spoken briefings', async () => {
    const rEn = await say('What should I pay attention to tomorrow?', {}, 'en');
    assert.equal(rEn.kind, 'answer');
    assert(rEn.answer.lines.length >= 3 && /Tomorrow|Focus/.test(rEn.answer.title));
    const rHi = await say('कल मुझे किस बात का ध्यान रखना है?', {}, 'hi');
    assert.equal(rHi.kind, 'answer');
    assert(rHi.answer.lines.length >= 3 && /[\u0900-\u097F]/.test(rHi.answer.title));
  });

  await test('two Rameshes: asks which one, then proceeds', async () => {
    const r = await say('Gave Ramesh 500 on credit'); assert.equal(r.kind, 'ask'); assert.equal(r.ask.options.length, 2);
    const o = r.ask.options.find((x) => /Kushwaha/.test(x.label)).resolve;
    const r2 = await say('Gave Ramesh 500 on credit', { resolve: { [o.key]: o.id } });
    assert.equal(r2.kind, 'actions'); assert(/Kushwaha/.test(r2.cards[0].card.text));
  });

  await test('missing amount: card blocked until fixed by voice correction', async () => {
    const r = await say('Pooja paid'); assert.equal(r.kind, 'actions'); assert(r.cards[0].card.missing.includes('amount'));
    const r2 = await say('no 600', { pending: r.cards.map((c) => c.action) });
    assert.equal(r2.cards[0].action.amount, 600); assert.equal(r2.cards[0].card.missing.length, 0);
  });

  await test('two actions in one sentence become two cards', async () => {
    const r = await say('Gave Anil 1 oil on credit and Pooja paid 300'); assert.equal(r.cards.length, 2);
  });

  await test('Devanagari Hindi speech output is understood and answered in Hindi', async () => {
    const r = await say('सुनीता देवी को 2 आशीर्वाद आटा और एक टाटा नमक उधार दिया', {}, 'hi');
    assert.equal(r.cards[0].action.type, 'udhaar'); assert.equal(r.cards[0].action.items.length, 2);
    assert.equal(r.cards[0].card.title, 'उधार');
    const r2 = await say('इरफान भाई ने आठ सौ रुपये दिए यूपीआई से', {}, 'hi');
    assert.equal(r2.cards[0].action.amount, 800); assert.equal(r2.cards[0].action.mode, 'upi');
    assert.equal(r2.cards[0].card.title, 'भुगतान मिला');
  });

  await test('paying a supplier removes it from Needs Attention', async () => {
    const st = (await call('/state')).json;
    assert(st.attention.some((a) => a.id.startsWith('due-') && /Kishan/.test(a.title)));
    const r = await say('Paid 1450 to Kishan Dairy'); const c = await confirm(r);
    assert(!c.view.attention.some((a) => a.id.startsWith('due-') && /Kishan/.test(a.title))); assert(c.goneCount >= 1); v = c.view;
  });

  await test('undo restores the previous records', async () => {
    const before = cust(v, 'Pooja').balance;
    const r = await say('Gave Pooja 100 on credit'); const c = await confirm(r);
    assert.equal(cust(c.view, 'Pooja').balance, before + 100);
    const u = await call('/undo', { logId: c.logId }); assert.equal(u.status, 200); assert.equal(cust(u.json.view, 'Pooja').balance, before);
  });

  await test('cash-gap warning appears in both English and Hindi when a big purchase is due', async () => {
    await call('/reset', {});
    const r = await say('Received 3 cartons of oil from Gupta Oil, 9000 bill, payment day after tomorrow');
    assert.equal(r.kind, 'actions', JSON.stringify(r).slice(0, 200));
    const c = await confirm(r);
    const gap = c.view.attention.find((a) => a.kind === 'gap');
    assert(gap, 'no gap card'); assert(/Collecting from/i.test(gap.extra) && /Irfan|Ramesh/.test(gap.extra), gap.extra);
    assert(c.fresh.some((f) => f.id === 'gap'), 'gap not reported as new');
    const stHi = (await call('/state', undefined, 'hi')).json;
    const gapHi = stHi.attention.find((a) => a.kind === 'gap');
    assert(gapHi && /वसूली/.test(gapHi.extra) && /कमी/.test(gapHi.title), gapHi && gapHi.title);
    console.log('        ->', gap.title, '|', gap.extra);
  });

  await test('voice endpoint without a key says "key not set" instead of failing', async () => {
    const p = await fetch(base + '/api/transcribe', { method: 'POST', headers: { 'Content-Type': 'audio/webm', cookie }, body: Buffer.alloc(2000) });
    const j = await p.json(); assert.equal(p.status, 503); assert(j.keyNotSet);
  });

  await test('Hindi (Devanagari) and English phrases: numbers, dates, and expenses', async () => {
    const rDev1 = await say('सुनीता देवी को डेढ़ सौ का उधार दिया', {}, 'hi');
    assert.equal(rDev1.cards[0].action.amount, 150); assert.equal(rDev1.cards[0].action.type, 'udhaar');
    const rDev2 = await say('इरफान भाई ने सवा दो हजार रुपये फोनपे से दिए', {}, 'hi');
    assert.equal(rDev2.cards[0].action.amount, 2250); assert.equal(rDev2.cards[0].action.mode, 'upi');
    const rDev3 = await say('रमेश वर्मा को ढाई सौ का उधार दिया', {}, 'hi');
    assert.equal(rDev3.cards[0].action.amount, 250);

    const rButter = await say('आज 5 पैकेट मैगी और 2 बटर बिक गए', {}, 'hi');
    assert.equal(rButter.cards[0].action.items.length, 2);
    assert.equal(rButter.cards[0].action.amount, 5 * 14 + 2 * 58);

    const rDayAfter = await say('Received 2 cartons of Maggi from Sharma Distributors, 1200 bill, payment day after tomorrow');
    assert.equal(rDayAfter.cards[0].action.amount, 1200);
    const expectedParso = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
    assert.equal(rDayAfter.cards[0].action.due, expectedParso);

    const rExp1 = await say('दुकान का किराया 6000 रुपये दिया', {}, 'hi');
    assert.equal(rExp1.cards[0].action.type, 'expense'); assert.equal(rExp1.cards[0].action.category, 'Rent');
    const rExp2 = await say('बिजली का बिल 1500 भरा', {}, 'hi');
    assert.equal(rExp2.cards[0].action.type, 'expense'); assert.equal(rExp2.cards[0].action.category, 'Electricity');
    const rExp3 = await say('Paid helper Raju salary 500');
    assert.equal(rExp3.cards[0].action.type, 'expense'); assert.equal(rExp3.cards[0].action.category, 'Salary');
    const rExp4 = await say('Auto transport fare 150 rupees');
    assert.equal(rExp4.cards[0].action.type, 'expense'); assert.equal(rExp4.cards[0].action.category, 'Transport');
  });

  await test('language-specific config examples and reminder messages return only English or Hindi', async () => {
    const cfgEn = (await call('/config', undefined, 'en')).json;
    const cfgHi = (await call('/config', undefined, 'hi')).json;
    assert(cfgEn.examples.length >= 5 && cfgHi.examples.length >= 5);
    assert(cfgHi.examples.every((e) => /[\u0900-\u097F]/.test(e)));
    const remEn = (await call('/remind', { customerId: 'c-irfan' }, 'en')).json;
    const remHi = (await call('/remind', { customerId: 'c-irfan' }, 'hi')).json;
    assert(/balance/i.test(remEn.message) && !/baaki/i.test(remEn.message));
    assert(/नमस्ते/.test(remHi.message) && !/baaki/i.test(remHi.message));
    assert.equal(remEn.phone, '');
  });

  await test('general natural speech, STT mishearings, new customers, and open questions', async () => {
    // 1. Real STT mishearing from Hindi voice: "मानस का 200 का उदाहरण" (उदाहरण misheard for उधार)
    const rManas = await say('मानस का 200 का उदाहरण', {}, 'hi');
    assert.equal(rManas.kind, 'actions');
    assert.equal(rManas.cards[0].action.type, 'udhaar');
    assert.equal(rManas.cards[0].action.amount, 200);
    assert.equal(rManas.cards[0].action.newCustomerName, 'मानस');
    const cManas = await confirm(rManas, 'hi');
    assert(cManas.ok);
    // Subsequent payment from the newly created Hindi customer in either Hindi or English
    const rManasPay = await say('मानस ने 50 रुपये यूपीआई से दिए', {}, 'hi');
    assert.equal(rManasPay.kind, 'actions');
    assert.equal(rManasPay.cards[0].action.type, 'payment');
    assert.equal(rManasPay.cards[0].action.amount, 50);
    assert.equal(rManasPay.cards[0].action.mode, 'upi');

    // 2. Arbitrary English new-customer phrasings (credit & payment without pre-fed templates)
    const rPriya = await say('Priya paid 300 by UPI');
    assert.equal(rPriya.kind, 'actions');
    assert.equal(rPriya.cards[0].action.type, 'payment');
    assert.equal(rPriya.cards[0].action.newCustomerName, 'Priya');
    assert.equal(rPriya.cards[0].action.amount, 300);

    const rKaran = await say('Credit 450 to Karan');
    assert.equal(rKaran.kind, 'actions');
    assert.equal(rKaran.cards[0].action.type, 'udhaar');
    assert.equal(rKaran.cards[0].action.newCustomerName, 'Karan');
    assert.equal(rKaran.cards[0].action.amount, 450);

    // 3. Ambiguous bare "Name + Amount" offers 1-tap disambiguation instead of failing
    const rAmb = await say('Neha 250');
    assert.equal(rAmb.kind, 'ask');
    assert.equal(rAmb.ask.options.length, 2);
    assert(rAmb.ask.options[0].say);

    // 4. General open-ended questions (expenses, product price, debtor list, shop summary)
    const qExp = await say('How much did I spend this week?');
    assert.equal(qExp.kind, 'answer');
    assert(/expense/i.test(qExp.answer.title));

    const qPrice = await say('आटे का रेट क्या है?', {}, 'hi');
    assert.equal(qPrice.kind, 'answer');
    assert(/265/.test(qPrice.answer.lines[0]));

    const qWho = await say('Who owes me money?');
    assert.equal(qWho.kind, 'answer');
    assert(qWho.answer.lines.length >= 1);

    const qSum = await say('Give me today summary');
    assert.equal(qSum.kind, 'answer');
    assert(qSum.answer.lines.length >= 3);
  });

  await test('landing page (/) and dashboard route (/app) serve the shell', async () => {
    const rHome = await fetch(base + '/');
    const hHome = await rHome.text();
    assert.equal(rHome.status, 200);
    assert(hHome.includes('id="landing"') && hHome.includes('id="app"') && hHome.includes('class="bg-ambient"'));
    const rApp = await fetch(base + '/app');
    const hApp = await rApp.text();
    assert.equal(rApp.status, 200);
    assert(hApp.includes('id="landing"') && hApp.includes('id="app"'));
  });

  await test('reset restores demo data', async () => {
    const r = await call('/reset', {}); assert.equal(r.status, 200); assert(r.json.view.attention.length >= 6);
  });

  console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
  server.close();
})();
