'use strict';
// Rule-based Hindi / English command parser. It needs no API key.
// Input: what the shopkeeper said (typed, browser speech, or server speech-to-text).
// Output: either actions waiting for confirmation, a question to ask back, or an answer.
const T = require('./text');
const E = require('./engine');
const { tokenize, collapseNumbers, normWord, translit, skeleton, lev, findDate, addDays, inr, prettyDate, diffDays, normLang } = T;

const K = (s) => new Set(s.split(/\s+/).filter(Boolean).map((w) => normWord(translit(w))));
const UDHAAR = K('udhaar udhar उधार उधारी उदाहरण udaran udaharan उदार उधारन baki baaki बाकी bakaya बकाया khata khate khaate khaata खाता credit owe owes borrowed borrow lend lent tab unpaid likh लिख');
const GIVE = K('diya diye di dia dediya dediye de dedo dijiye dey दिया दिये दिए दी दे दो gave give given took take');
const PAYIN = K('jama जमा wapas vapas वापस chuka chukaya chukaye chukti चुका चुकाया mile mila mili मिले मिला मिली liye liya लिए लिया laute lauta लौटे लौटा paid pay pays received receive return returned collect collected deposit जमा किया bhar bhara bhare भरा settled settle');
const UPI = K('upi gpay googlepay phonepe paytm online netbanking scan qr यूपीआई यूपीआइ गूगलपे फोनपे पेटीएम ऑनलाइन स्कैन');
const CASH = K('cash nakad naqad nagad कैश नकद नगद केश');
const PURCH_STRONG = K('aaye aaya aayi aye aya ayi आए आया आई mangwaya mangaya mangwa mangwaye मँगवाया मंगवाया khareeda kharida kharide खरीदा खरीदे purchase purchased delivery डिलीवरी maal mal माल utra utara uttare उतरा aagaya आ गया bought buy ordered order arrived came');
const PAYSUP = K('bhej bheja bheji भेजा भेजी bhara bhare भरा chukaya chukaye chuka चुकाया pay paid transfer ट्रांसफर sent send cleared settled दिया दिये दे दो di');
const SALE = K('bik bika bike bikey bikgaye bikgya bikgayi बिका बिके बिक गए बिकी बिक्री beche becha bechi बेचा बेची बेच sold sale sell selling sales counter bikri bikra bikne');
const EXPENSE = K('kharcha kharch kharche खर्च खर्चा खर्चे हुए करजा expense expenses spend spent bijli bijali बिजली electricity power utility gas water wifi internet recharge kiraya kiraye किराया किराए rent salary tankhwa tankha वेतन तनख्वाह तनखा staff mazdoor majdoor मज़दूर मजदूर naukar helper labour labor petrol diesel fuel पेट्रोल डीज़ल नाश्ता nashta चाय chai tea coffee snacks breakfast lunch dinner bhada भाड़ा auto rickshaw repair maramat मरम्मत maintenance safai सफ़ाई सफाई transport fare cleaning stationery');
const QUESTION = K('kitna kitne kitni कितना कितने कितनी kya क्या kaun kon कौन kis किस kab कब kaisa कैसा batao bata bataiye बताओ बताइए dikhao dikha दिखाओ bolo sunao सुनाओ list what how much many who which when tell show check report summary details about');
const RUPEE = K('rupaye rupay rupee rupees rupiye rupya rs inr ruppe rupaiya रुपये रुपए रुपया');
const UNITS = K('packet packets pkt pack पैकेट dabba dabbe dabbo डिब्बा डिब्बे carton cartons कार्टन peti पेटी case piece pieces pcs pc bottle bottles botal बोतल kilo kg kgs किलो litre liter ltr लीटर gram gm ग्राम');
const CARTON_UNITS = K('dabba dabbe dabbo carton cartons कार्टन peti पेटी case');
const KG_UNITS = K('kilo kg kgs किलो');
const STOP = K('ko ne se ka ki ke aur hai hain tha the thi to ye wo is us me mein par pe bhi hi ab abhi aaj kal parso mujhe mera meri hamara tak liye lie ek hua hui hue gaya gayi gaye kar karo karna likho likhna darj worth items item goods things stuff kaam saman saaman money paisa paise amount total record add note write को ने से का की के और है हैं था थे थी तो यह वह इस उस में पर भी ही अब अभी आज कल परसों मुझे मेरा मेरी हमारा तक लिए एक हुआ हुई हुए गया गई गए कर करो लिखो लिखना दर्ज बताएं from for of on in at by with and or the a an is are was were will shall should can could my me i we what which who when how much many do does did via');
const HONOR = K('mohd mohammad md devi ji bhai bai sahab sahib shri smt distributors distributor traders trader oil dal dairy agencies agency store general and ya जी भाई देवी');
const CORRECT = K('nahi nahin nai galat arre arey sorry ruko rukiye wait no nahi गलत नहीं रुको सॉरी');
const TOMORROW_WORDS = K('kal');

const has = (atoms, set) => atoms.some((a) => a.num === undefined && set.has(a.n));
const hasFuzzy = (atoms, set) => has(atoms, set) || atoms.some((a) => {
  if (a.num !== undefined || a.n.length < 5 || STOP.has(a.n)) return false;
  for (const kw of set) if (kw.length >= 5 && lev(a.n, kw) <= 1) return true;
  return false;
});
const idxOf = (atoms, set) => atoms.findIndex((a) => a.num === undefined && set.has(a.n));
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);

// ---------- people ----------
function entityKeys(e) {
  const out = new Map();
  const add = (s) => String(s || '').split(/\s+/).forEach((w) => {
    const t = tokenize(w)[0];
    if (t && t.n.length >= 3 && !HONOR.has(t.n) && !/^\d/.test(t.n)) out.set(t.n, { n: t.n, sk: skeleton(t.n) });
  });
  add(e.name); (e.keys || []).forEach(add); (e.aliases || []).forEach(add);
  return [...out.values()];
}
function atomMatchesKey(a, key) {
  if (a.num !== undefined || a.n.length < 3 || STOP.has(a.n)) return false;
  if (a.n === key.n) return true;
  if (a.n.length >= 4 && key.sk.length >= 3 && skeleton(a.n) === key.sk) return true;
  if (a.n.length >= 5 && key.n.length >= 5 && lev(a.n, key.n) <= 1) return true;
  return false;
}
function matchPeople(list, atoms) {
  const res = [];
  for (const e of list) {
    const keys = entityKeys(e); const idxs = new Set();
    atoms.forEach((a, i) => { if (keys.some((k) => atomMatchesKey(a, k))) idxs.add(i); });
    if (idxs.size) res.push({ e, score: idxs.size, idxs: [...idxs] });
  }
  return res.sort((a, b) => b.score - a.score);
}
function spanOf(atoms, idxs) { // widen to neighbouring honorifics: "Irfan bhai", "Sunita Devi"
  const s = new Set(idxs);
  for (const i of idxs) {
    for (let j = i + 1; j < atoms.length && HONOR.has(atoms[j].n); j++) s.add(j);
    for (let j = i - 1; j >= 0 && HONOR.has(atoms[j].n); j--) s.add(j);
  }
  return s;
}

// ---------- products ----------
function productIndex(state) {
  const idx = [];
  for (const p of state.products) {
    const names = new Set(p.aliases.concat([p.name]));
    for (const al of names) {
      const toks = collapseNumbers(tokenize(al)).filter((t) => t.num === undefined).map((t) => t.n).filter((t) => !['kg', 'g', 'gm', 'ml', 'l', 'ltr'].includes(t));
      if (toks.length) idx.push({ p, toks, key: toks.join(' ') });
    }
  }
  return idx.sort((a, b) => b.toks.length - a.toks.length);
}
function findProducts(state, atoms, skip) {
  const index = productIndex(state); const found = []; const used = new Set(skip || []);
  for (let i = 0; i < atoms.length; i++) {
    if (used.has(i) || atoms[i].num !== undefined) continue;
    let hit = null;
    for (const it of index) {
      const n = it.toks.length;
      if (i + n > atoms.length) continue;
      let ok = true;
      for (let k = 0; k < n; k++) { const a = atoms[i + k]; if (used.has(i + k) || a.num !== undefined || a.n !== it.toks[k]) { ok = false; break; } }
      if (ok) { hit = { p: it.p, start: i, end: i + n - 1 }; break; }
    }
    if (!hit) { // spelling variations on single-word aliases ("ashirwad" vs "aashirvaad")
      const a = atoms[i];
      if (a.n.length >= 4 && !STOP.has(a.n) && !UNITS.has(a.n) && !HONOR.has(a.n)) {
        for (const it of index) {
          if (it.toks.length !== 1 || it.toks[0].length < 4) continue;
          if (skeleton(a.n) === skeleton(it.toks[0]) && skeleton(a.n).length >= 3 || lev(a.n, it.toks[0]) <= 1 && a.n.length >= 5) { hit = { p: it.p, start: i, end: i }; break; }
        }
      }
    }
    if (hit) { found.push(hit); for (let k = hit.start; k <= hit.end; k++) used.add(k); }
  }
  // "Aashirvaad atta" hits twice (brand word + generic word); keep it as one mention
  const merged = [];
  for (const h of found) {
    const prev = merged[merged.length - 1];
    if (prev && prev.p === h.p && h.start - prev.end <= 2) prev.end = h.end; else merged.push({ ...h });
  }
  return merged;
}
const packKg = (p) => { const m = /(\d+(?:\.\d+)?)\s*kg/i.exec(p.name); return m ? parseFloat(m[1]) : null; };

// Pairs each product with the closest quantity next to it.
function assignQuantities(state, atoms, products, consumed) {
  const items = [];
  const rupeeNums = new Set();
  atoms.forEach((a, i) => {
    if (a.num === undefined) return;
    const nx = atoms[i + 1], pv = atoms[i - 1], nx2 = atoms[i + 2], pv2 = atoms[i - 2];
    if ((nx && RUPEE.has(nx.n)) || (pv && RUPEE.has(pv.n))) rupeeNums.add(i);
    if (nx && ['bil', 'total', 'amount', 'krc', 'karca'].includes(nx.n)) rupeeNums.add(i);
    if (pv && ['bil', 'total', 'amount', 'rs', 'inr'].includes(pv.n)) rupeeNums.add(i);
    if (pv && pv.n === 'of' && pv2 && ['bil', 'total', 'amount'].includes(pv2.n)) rupeeNums.add(i);
    if (nx && ['ka', 'ki', 'ke'].includes(nx.n) && nx2 && ['bil', 'mal', 'saman', 'udar', 'bikri', 'sale', 'kharcha', 'karca', 'total', 'hisab'].includes(nx2.n)) rupeeNums.add(i);
  });
  const splitWord = (a) => a.num === undefined && ['aur', 'and', 'phir', 'fir'].includes(a.n);
  for (const pr of products) {
    let best = null;
    const accept = (j, dist) => { if (!best || dist < best.dist) { const a = atoms[j]; best = { j, dist, val: a.num !== undefined ? a.num : a.maybeNum }; } };
    // left: "2 atta", "do kilo cheeni", "12 packet Maggi", "3 cartons of Parle-G"
    for (let j = pr.start - 1, steps = 0; j >= 0 && steps < 4; j--) {
      const a = atoms[j];
      if (splitWord(a)) break;
      if (a.num !== undefined || a.maybeNum !== undefined) { if (consumed.has(j) || rupeeNums.has(j)) break; accept(j, steps); break; }
      if (!UNITS.has(a.n) && a.n !== 'of') steps++;
    }
    // right: "Parle-G ke 3 dabbe", "atta 2"
    for (let j = pr.end + 1, steps = 0; j < atoms.length && steps < 4; j++) {
      const a = atoms[j];
      if (splitWord(a)) break;
      if (a.num !== undefined || a.maybeNum !== undefined) { if (consumed.has(j) || rupeeNums.has(j)) break; accept(j, steps + 0.4); break; }
      if (!['ke', 'ka', 'ki', 'x', 'total'].includes(a.n)) steps++;
    }
    let qty = 1, assumed = true, unitWord = null;
    if (best) {
      consumed.add(best.j); qty = best.val; assumed = false;
      for (const k of [best.j + 1, best.j - 1]) { const u = atoms[k]; if (u && UNITS.has(u.n) && !(k >= pr.start && k <= pr.end)) { unitWord = u.n; consumed.add(k); break; } }
    }
    let cartons = null;
    const p = pr.p;
    if (unitWord && CARTON_UNITS.has(unitWord) && p.carton) { cartons = qty; qty = qty * p.carton; }
    else if (unitWord && KG_UNITS.has(unitWord) && p.unit !== 'kg' && packKg(p)) { const n = qty / packKg(p); if (n >= 1 && Number.isInteger(n)) qty = n; }
    items.push({ productId: p.id, name: p.name, qty, price: p.price, assumed, cartons });
  }
  return items;
}

// ---------- the actions ----------
function itemsShort(items) {
  return items.map((i) => (i.cartons ? `${i.name} ${i.cartons} dabba (${i.qty} ${unitOf(i)})` : `${i.name} ×${i.qty}`)).join(', ');
}
const unitOf = () => 'pc';

const EXPENSE_HI = {
  Electricity: 'बिजली', Rent: 'किराया', Salary: 'वेतन', Labour: 'मज़दूर',
  Transport: 'परिवहन', 'Tea & Snacks': 'चाय-नाश्ता', Repair: 'मरम्मत', Cleaning: 'सफ़ाई', Other: 'अन्य',
};

// Builds the human sentence + detail rows + warnings for one action. Also used after the user edits a card.
function describe(state, a, today, lang = 'en') {
  const l = normLang(lang);
  const hi = l === 'hi';
  const rows = []; const warnings = []; const missing = [];
  const items = (a.items || []).map((i) => {
    const p = E.byId(state.products, i.productId);
    return p ? { productId: p.id, name: p.name, qty: Number(i.qty) || 0, price: Number(i.price) || p.price, unit: p.unit, stock: p.stock, cartons: i.cartons || null, assumed: !!i.assumed } : null;
  }).filter(Boolean);
  const computed = Math.round(items.reduce((s, i) => s + i.qty * i.price, 0));
  const amount = Number(a.amount) > 0 ? Math.round(Number(a.amount)) : (a.type === 'purchase' || a.type === 'supplier_payment' || a.type === 'payment' || a.type === 'expense' ? 0 : computed);
  const out = { ...a, items, amount: amount || null };
  const cust = a.customerId ? E.byId(state.customers, a.customerId) : null;
  const sup = a.supplierId ? E.byId(state.suppliers, a.supplierId) : null;
  const custName = cust ? cust.name : (a.newCustomerName || '');
  const cartonWord = hi ? 'कार्टन' : 'carton';
  const itemLine = items.map((i) => (i.cartons ? `${i.name}: ${i.cartons} ${cartonWord} = ${i.qty} ${i.unit}` : `${i.name} × ${i.qty}`));
  const stockWarn = () => {
    for (const i of items) if (i.qty > i.stock) {
      warnings.push(hi ? `${i.name}: सिस्टम में केवल ${i.stock} उपलब्ध हैं।` : `${i.name}: only ${i.stock} in stock.`);
    }
  };
  let title = '', text = '', icon = 'note';

  if (a.type === 'udhaar') {
    title = hi ? 'उधार' : 'Credit'; icon = 'person';
    if (!amount) missing.push('amount');
    text = hi
      ? `${custName} को ${amount ? inr(amount) : 'कितने रुपये?'} का उधार${items.length ? ': ' + items.map((i) => `${i.name} × ${i.qty}`).join(', ') : ''}।`
      : `Credit of ${amount ? inr(amount) : 'how much?'} for ${custName}${items.length ? ': ' + items.map((i) => `${i.name} × ${i.qty}`).join(', ') : ''}.`;
    rows.push([hi ? 'ग्राहक' : 'Customer', custName + (a.newCustomerName && !cust ? (hi ? ' (नया)' : ' (new)') : '')]);
    if (items.length) itemLine.forEach((ln) => rows.push([hi ? 'सामान' : 'Items', ln]));
    rows.push([hi ? 'राशि' : 'Amount', amount ? inr(amount) : '—']);
    if (cust) {
      const v = E.customerView(cust, today);
      rows.push([hi ? 'अभी बाकी' : 'Current balance', inr(v.balance)]);
      if (amount) rows.push([hi ? 'नया बाकी' : 'New balance', inr(v.balance + amount)]);
      if (v.status === 'overdue') warnings.push(hi ? `${cust.name} का ${inr(v.balance)} ${v.oldestOpenDays} दिन से बाकी है। नया उधार देने से पहले ध्यान दें।` : `${cust.name} has ${inr(v.balance)} overdue for ${v.oldestOpenDays} days. Review before adding more credit.`);
      else if (v.balance + amount >= 2000) warnings.push(hi ? `इनका कुल उधार ${inr(v.balance + amount)} हो जाएगा।` : `Total credit balance will reach ${inr(v.balance + amount)}.`);
    } else warnings.push(hi ? 'नया ग्राहक बनेगा।' : 'A new customer profile will be created.');
    if (items.some((i) => i.assumed)) warnings.push(hi ? 'कुछ सामान की मात्रा नहीं बताई गई, 1 मानी गई है। आप बदल सकते हैं।' : 'Quantity was not specified for some items; assumed 1. You can edit it.');
    stockWarn();
  } else if (a.type === 'payment') {
    title = hi ? 'भुगतान मिला' : 'Payment received'; icon = 'cash';
    if (!amount) missing.push('amount');
    const modeLbl = a.mode === 'upi' ? 'UPI' : (hi ? 'नकद' : 'Cash');
    text = hi
      ? `${custName} ने ${amount ? inr(amount) : 'कितने रुपये?'} दिए (${modeLbl})।`
      : `${custName} paid ${amount ? inr(amount) : 'how much?'} (${modeLbl}).`;
    rows.push([hi ? 'ग्राहक' : 'Customer', custName + (a.newCustomerName && !cust ? (hi ? ' (नया)' : ' (new)') : '')]);
    rows.push([hi ? 'राशि' : 'Amount', amount ? inr(amount) : '—']);
    rows.push([hi ? 'माध्यम' : 'Method', modeLbl]);
    if (cust) {
      const v = E.customerView(cust, today);
      rows.push([hi ? 'अभी बाकी' : 'Current balance', inr(v.balance)]);
      if (amount) rows.push([hi ? 'नया बाकी' : 'New balance', inr(v.balance - amount)]);
      if (amount > v.balance) warnings.push(v.balance > 0
        ? (hi ? `बाकी केवल ${inr(v.balance)} है, अतिरिक्त राशि एडवांस दिखेगी।` : `Only ${inr(v.balance)} is due; the extra amount will show as advance.`)
        : (hi ? 'इस ग्राहक का कुछ बाकी नहीं है, यह एडवांस दिखेगा।' : 'This customer has no balance due; this will show as advance.'));
    } else warnings.push(hi ? 'नया ग्राहक बनेगा।' : 'A new customer profile will be created.');
  } else if (a.type === 'purchase') {
    title = hi ? 'माल आया' : 'Stock purchase'; icon = 'truck';
    if (!amount) missing.push('amount');
    const due = a.due || addDays(today, 7);
    out.due = due;
    const itemDesc = items.length ? items.map((i) => (i.cartons ? `${i.name} ${i.cartons} ${cartonWord}` : `${i.name} × ${i.qty}`)).join(', ') : (hi ? 'माल' : 'stock');
    text = hi
      ? `${sup ? sup.name : 'सप्लायर'} से ${itemDesc} आया, ${amount ? inr(amount) : 'बिल कितने का?'} का बिल। भुगतान ${prettyDate(due, today, l)} को।`
      : `Received ${itemDesc} from ${sup ? sup.name : 'Supplier'}, bill ${amount ? inr(amount) : 'amount?'}. Payment due ${prettyDate(due, today, l)}.`;
    rows.push([hi ? 'सप्लायर' : 'Supplier', sup ? sup.name : '—']);
    itemLine.forEach((ln) => rows.push([hi ? 'माल' : 'Items', ln]));
    rows.push([hi ? 'बिल' : 'Bill', amount ? inr(amount) : '—']);
    rows.push([hi ? 'भुगतान तिथि' : 'Due date', prettyDate(due, today, l) + (a.dueAssumed ? (hi ? ' (अनुमानित)' : ' (assumed)') : '')]);
    if (sup) {
      rows.push([hi ? 'अभी बकाया' : 'Current pending', inr(E.pendingOf(sup))]);
      if (amount) rows.push([hi ? 'नया बकाया' : 'New pending', inr(E.pendingOf(sup) + amount)]);
    }
    if (a.dueAssumed) warnings.push(hi ? 'भुगतान की तारीख़ नहीं बताई गई, 7 दिन बाद मानी गई है। आप बदल सकते हैं।' : 'No due date mentioned; assumed 7 days from today. You can change it.');
    if (!items.length) warnings.push(hi ? 'सामान का नाम नहीं मिला, स्टॉक नहीं बढ़ेगा। केवल बिल लिखा जाएगा।' : 'No items matched; stock will not increase. Only the bill will be recorded.');
  } else if (a.type === 'supplier_payment') {
    title = hi ? 'सप्लायर को भुगतान' : 'Supplier payment'; icon = 'cash';
    if (!amount) missing.push('amount');
    text = hi
      ? `${sup ? sup.name : 'सप्लायर'} को ${amount ? inr(amount) : 'कितने रुपये?'} दिए।`
      : `Paid ${amount ? inr(amount) : 'how much?'} to ${sup ? sup.name : 'Supplier'}.`;
    rows.push([hi ? 'सप्लायर' : 'Supplier', sup ? sup.name : '—']);
    rows.push([hi ? 'राशि' : 'Amount', amount ? inr(amount) : '—']);
    if (sup) {
      rows.push([hi ? 'अभी बकाया' : 'Current pending', inr(E.pendingOf(sup))]);
      if (amount) rows.push([hi ? 'नया बकाया' : 'New pending', inr(Math.max(0, E.pendingOf(sup) - amount))]);
      if (amount > E.pendingOf(sup)) warnings.push(hi ? `बकाया केवल ${inr(E.pendingOf(sup))} है।` : `Pending balance is only ${inr(E.pendingOf(sup))}.`);
    }
  } else if (a.type === 'sale') {
    title = hi ? 'बिक्री' : 'Sale'; icon = 'bag';
    if (!amount) missing.push('amount');
    const modeLbl = a.mode === 'upi' ? 'UPI' : a.mode === 'udhaar' ? (hi ? 'उधार' : 'Credit') : (hi ? 'नकद' : 'Cash');
    text = items.length
      ? `${hi ? 'बिक्री' : 'Sale'}: ${items.map((i) => `${i.name} × ${i.qty}`).join(', ')}${amount ? ' = ' + inr(amount) : ''} (${modeLbl}).`
      : `${hi ? 'बिक्री' : 'Sale'} ${amount ? inr(amount) : (hi ? 'कितने की?' : 'amount?')} (${modeLbl}).`;
    itemLine.forEach((ln) => rows.push([hi ? 'सामान' : 'Items', ln]));
    rows.push([hi ? 'राशि' : 'Amount', amount ? inr(amount) : '—']);
    rows.push([hi ? 'माध्यम' : 'Method', modeLbl]);
    stockWarn();
  } else if (a.type === 'expense') {
    title = hi ? 'खर्च' : 'Expense'; icon = 'wallet';
    if (!amount) missing.push('amount');
    const cat = a.category || 'Other';
    const catDisp = hi ? (EXPENSE_HI[cat] || cat) : cat;
    text = `${catDisp}: ${amount ? inr(amount) : (hi ? 'कितने रुपये?' : 'amount?')}.`;
    rows.push([hi ? 'श्रेणी' : 'Category', catDisp]);
    rows.push([hi ? 'राशि' : 'Amount', amount ? inr(amount) : '—']);
  }
  if (a.date && a.date !== today) rows.push([hi ? 'तारीख़' : 'Date', prettyDate(a.date, today, l)]);
  return { action: out, card: { title, icon, text, rows, warnings, missing } };
}

// ---------- one clause -> one action (or a question back) ----------
function parseClause(state, atoms, ctx) {
  const today = ctx.today;
  const l = normLang(ctx.lang);
  const hi = l === 'hi';
  const consumed = new Set();
  const custM = matchPeople(state.customers, atoms);
  const supM = matchPeople(state.suppliers, atoms);

  const hasPurch = hasFuzzy(atoms, PURCH_STRONG);
  const hasSale = hasFuzzy(atoms, SALE);
  const hasUdhaar = hasFuzzy(atoms, UDHAAR);
  const hasGive = has(atoms, GIVE);
  const hasPayIn = hasFuzzy(atoms, PAYIN);
  const hasExpense = hasFuzzy(atoms, EXPENSE);

  // decide whether the person named is a customer or a supplier
  let person = null, kind = null;
  const topC = custM[0], topS = supM[0];
  if (topC && topS) {
    if (topS.score > topC.score || (topS.score === topC.score && (hasPurch || has(atoms, PAYSUP)))) kind = 'supplier'; else kind = 'customer';
  } else if (topS) kind = 'supplier'; else if (topC) kind = 'customer';

  let ambiguous = null;
  if (kind === 'customer') {
    const tied = custM.filter((m) => m.score === topC.score);
    const chosen = ctx.resolve && tied.find((m) => Object.values(ctx.resolve).includes(m.e.id));
    if (chosen) person = chosen; else if (tied.length > 1) ambiguous = tied; else person = topC;
  } else if (kind === 'supplier') {
    const tied = supM.filter((m) => m.score === topS.score);
    const chosen = ctx.resolve && tied.find((m) => Object.values(ctx.resolve).includes(m.e.id));
    if (chosen) person = chosen; else if (tied.length > 1) ambiguous = tied; else person = topS;
  }
  if (ambiguous) {
    const word = atoms[ambiguous[0].idxs[0]].raw;
    return { ask: {
      question: hi ? `कौन से ${cap(word)}?` : `Which ${cap(word)}?`,
      options: ambiguous.map((m) => ({
        label: m.e.name + (kind === 'customer' ? ` (${E.balanceOf(m.e) > 0 ? inr(E.balanceOf(m.e)) + (hi ? ' बाकी' : ' due') : (hi ? 'कोई बाकी नहीं' : 'no balance due')})` : ''),
        resolve: { id: m.e.id, key: atoms[ambiguous[0].idxs[0]].n },
      })),
    } };
  }

  let span = new Set();
  if (person) { span = spanOf(atoms, person.idxs); span.forEach((i) => consumed.add(i)); }

  // date
  const dateHit = findDate(atoms, today);
  if (dateHit) for (let k = 0; k < dateHit.len; k++) consumed.add(dateHit.at + k);

  // mode
  const mode = has(atoms, UPI) ? 'upi' : (has(atoms, CASH) ? 'cash' : null);
  [...atoms.keys()].forEach((i) => { if (atoms[i].num === undefined && (UPI.has(atoms[i].n) || CASH.has(atoms[i].n))) consumed.add(i); });

  // products + quantities
  const prods = findProducts(state, atoms, consumed);
  prods.forEach((pr) => { for (let k = pr.start; k <= pr.end; k++) consumed.add(k); });
  // an expense phrase like "chai nashta" or "tea and snacks" should not turn into tea stock
  const strongExpense = hasExpense && !hasSale && !person;
  const items = strongExpense ? [] : assignQuantities(state, atoms, prods, consumed);

  // leftover number = amount (prefer a number tagged with a rupee word or bill word)
  let amount = null;
  const left = [];
  atoms.forEach((a, i) => { if (a.num !== undefined && !consumed.has(i)) left.push(i); });
  const tagged = left.find((i) => {
    const nx = atoms[i + 1], pv = atoms[i - 1], nx2 = atoms[i + 2], pv2 = atoms[i - 2];
    return (nx && RUPEE.has(nx.n)) || (pv && RUPEE.has(pv.n))
      || (nx && ['bil', 'total', 'amount', 'krc', 'karca'].includes(nx.n))
      || (pv && ['bil', 'total', 'amount', 'rs', 'inr'].includes(pv.n))
      || (pv && pv.n === 'of' && pv2 && ['bil', 'total', 'amount'].includes(pv2.n))
      || (nx && ['ka', 'ki', 'ke'].includes(nx.n) && nx2 && ['bil', 'mal', 'saman', 'udar', 'bikri', 'sale', 'kharcha', 'karca', 'total'].includes(nx2.n));
  });
  const pick = tagged !== undefined ? tagged : left[0];
  if (pick !== undefined) amount = atoms[pick].num;

  // date helpers
  const pastDate = () => {
    if (!dateHit) return today;
    if (dateHit.kind === 'kal' || dateHit.kind === 'yesterday') return addDays(today, -1);
    if (dateHit.kind === 'parso') return addDays(today, -2);
    if (dateHit.kind === 'wd') return addDays(dateHit.date, -7);
    if (dateHit.kind === 'today') return today;
    return today;
  };

  // --- supplier ---
  if (kind === 'supplier' && person) {
    const sup = person.e;
    let isPurchase = hasPurch || (items.length > 0 && !has(atoms, PAYSUP));
    const koIdx = atoms.findIndex((a, i) => (a.n === 'ko' && (span.has(i - 1) || span.has(i - 2))) || (a.n === 'to' && (span.has(i + 1) || span.has(i + 2))));
    if (!hasPurch && koIdx >= 0 && has(atoms, PAYSUP)) isPurchase = false;
    if (!hasPurch && !isPurchase && has(atoms, K('bil बिल')) && !has(atoms, PAYSUP)) isPurchase = true;
    if (isPurchase) {
      let due = null, dueAssumed = false;
      if (dateHit) {
        due = dateHit.date;
        if (dateHit.kind === 'today') due = today;
      } else { due = addDays(today, 7); dueAssumed = true; }
      return { action: { type: 'purchase', supplierId: sup.id, items, amount, due, dueAssumed, date: today } };
    }
    if (has(atoms, PAYSUP) || amount) return { action: { type: 'supplier_payment', supplierId: sup.id, amount, date: dateHit && dateHit.kind !== 'wd' ? pastDate() : today } };
    const first = sup.name.split(' ')[0];
    return { ask: {
      question: hi ? `${sup.name} के लिए क्या लिखना है?` : `What would you like to record for ${sup.name}?`,
      options: [],
      examples: hi
        ? [`${first} से माल आया`, `${first} को भुगतान किया`]
        : [`Received stock from ${first}`, `Paid ${first} 1500`],
    } };
  }

  // --- customer ---
  if (kind === 'customer' && person) {
    const c = person.e;
    const firstIdx = Math.min(...span);
    const lastIdx = Math.max(...span);
    const pre = atoms.slice(Math.max(0, firstIdx - 2), firstIdx).map((a) => a.n);
    const nxt = atoms.slice(lastIdx + 1, lastIdx + 3).map((a) => a.n);
    const neForm = nxt.includes('ne');
    const seForm = nxt.includes('se') || pre.includes('from');
    const gaveAfter = nxt.some((w) => w === 'gave' || w === 'paid');
    const gaveBefore = pre.some((w) => w === 'gave' || w === 'to');
    const date = pastDate();
    let type = null;
    const hasChukaya = has(atoms, K('chuka chukaya chukaye chukti wapas vapas bhar bhara bhare चुका चुकाया वापस भरा settled cleared'));
    if (hasUdhaar && !hasChukaya) type = 'udhaar';
    else if (neForm || (seForm && (hasPayIn || has(atoms, K('aaye aaya mile mila liye liya आए आया मिले मिला लिए लिया')))) || (gaveAfter && !gaveBefore)) type = 'payment';
    else if (hasUdhaar) type = 'udhaar';
    else if (hasPayIn && !hasGive) type = 'payment';
    else if (hasGive || items.length) type = 'udhaar';
    if (type === 'payment') return { action: { type: 'payment', customerId: c.id, amount: amount || (items.length ? Math.round(items.reduce((s, i) => s + i.qty * i.price, 0)) : null), mode: mode === 'upi' ? 'upi' : 'cash', date } };
    if (type === 'udhaar') return { action: { type: 'udhaar', customerId: c.id, items, amount, date } };
    const first = c.name.split(' ')[0];
    return { ask: {
      question: hi ? `${c.name} के लिए क्या लिखना है?` : `What would you like to record for ${c.name}?`,
      options: [],
      examples: hi
        ? [`${first} को 500 रुपये उधार दिए`, `${first} ने 300 रुपये दिए`]
        : [`${first} took 500 on credit`, `${first} paid 300`],
    } };
  }

  // --- nobody named ---
  const isNameTok = (a, i) => a && a.num === undefined && a.maybeNum === undefined && !consumed.has(i)
    && !STOP.has(a.n) && !UDHAAR.has(a.n) && !GIVE.has(a.n) && !PAYIN.has(a.n) && !PAYSUP.has(a.n)
    && !PURCH_STRONG.has(a.n) && !SALE.has(a.n) && !EXPENSE.has(a.n) && !UNITS.has(a.n) && !RUPEE.has(a.n)
    && !UPI.has(a.n) && !CASH.has(a.n) && !QUESTION.has(a.n) && !CORRECT.has(a.n)
    && !['bil', 'bill'].includes(a.n) && /^[a-z]+$/i.test(a.raw) && a.raw.length >= 2;
  const fmtTok = (a) => (a.orig && /[\u0900-\u097F]/.test(a.orig) ? a.orig : cap(a.raw.toLowerCase()));
  const collectBack = (idx) => {
    const w = [];
    for (let j = idx - 1; j >= 0 && w.length < 3; j--) {
      const a = atoms[j];
      if (w.length === 0 && HONOR.has(a.n)) { w.unshift(fmtTok(a)); continue; }
      if (!isNameTok(a, j)) break;
      w.unshift(fmtTok(a));
    }
    return w.length && w.every((x, k) => !(k === 0 && HONOR.has(normWord(translit(x))))) ? w : [];
  };
  const collectFwd = (idx) => {
    const w = [];
    for (let j = idx + 1; j < atoms.length && w.length < 3; j++) {
      const a = atoms[j];
      if (w.length > 0 && HONOR.has(a.n)) { w.push(fmtTok(a)); continue; }
      if (!isNameTok(a, j)) break;
      w.push(fmtTok(a));
    }
    return w;
  };
  const leftoverNote = () => {
    const words = [];
    atoms.forEach((a, i) => { if (i !== pick && isNameTok(a, i) && !HONOR.has(a.n)) words.push(fmtTok(a)); });
    return words.slice(0, 4).join(' ');
  };

  if (hasSale || (has(atoms, K('bikri बिक्री sale sales')) && (amount || items.length))) {
    const m = has(atoms, K('udhaar udhar उधार credit')) ? 'udhaar' : (mode === 'upi' ? 'upi' : 'cash');
    const note = !items.length ? leftoverNote() : '';
    return { action: { type: 'sale', items, amount, mode: m, note, date: pastDate() } };
  }
  if (strongExpense || (hasExpense && amount)) {
    const has2 = (w) => hasFuzzy(atoms, K(w));
    let category = 'Other';
    if (has2('bijli bijali बिजली electricity power')) category = 'Electricity';
    else if (has2('kiraya kiraye किराया किराए rent')) category = 'Rent';
    else if (has2('salary tankhwa tankha वेतन तनख्वाह तनखा naukar helper staff')) category = 'Salary';
    else if (has2('mazdoor majdoor मज़दूर मजदूर labour labor')) category = 'Labour';
    else if (has2('petrol diesel fuel पेट्रोल डीज़ल bhada भाड़ा auto rickshaw transport fare')) category = 'Transport';
    else if (has2('nashta nashta नाश्ता chai चाय tea coffee snacks breakfast lunch dinner')) category = 'Tea & Snacks';
    else if (has2('repair maramat मरम्मत maintenance')) category = 'Repair';
    else if (has2('safai सफ़ाई सफाई cleaning')) category = 'Cleaning';
    const note = category === 'Other' ? (leftoverNote() || category) : category;
    return { action: { type: 'expense', amount, category, note, date: pastDate() } };
  }

  // new customer extraction across natural Hindi & English phrasings
  let newName = null;
  let marker = null;
  for (let i = 1; i < atoms.length; i++) {
    if (['ko', 'ka', 'ki', 'ke', 'ne', 'se'].includes(atoms[i].n)) {
      const w = collectBack(i);
      if (w.length) { newName = w.join(' '); marker = atoms[i].n; break; }
    }
  }
  if (!newName) {
    for (let i = 0; i < atoms.length - 1; i++) {
      if (['to', 'for', 'from', 'by', 'gave', 'give'].includes(atoms[i].n)) {
        const w = collectFwd(i);
        if (w.length) { newName = w.join(' '); marker = atoms[i].n; break; }
      }
    }
  }
  if (!newName) {
    for (let i = 1; i < atoms.length; i++) {
      if (['took', 'gave', 'paid', 'pay', 'owes', 'owe', 'borrowed'].includes(atoms[i].n)) {
        const w = collectBack(i);
        if (w.length) { newName = w.join(' '); marker = 'subj:' + atoms[i].n; break; }
      }
    }
  }
  if (!newName && (hasUdhaar || hasGive || hasPayIn || amount)) {
    const idx = atoms.findIndex((a, i) => isNameTok(a, i) && !HONOR.has(a.n));
    if (idx >= 0) {
      const w = collectFwd(idx - 1);
      if (w.length) newName = w.join(' ');
    }
  }

  if (newName && (hasUdhaar || hasGive || hasPayIn || items.length || amount)) {
    const isPaymentNew = !hasUdhaar && (
      marker === 'ne' || marker === 'from' || marker === 'by' || marker === 'subj:paid'
      || (hasPayIn && !hasGive && marker !== 'ko' && marker !== 'ka' && marker !== 'to')
    );
    if (hasUdhaar || hasGive || marker === 'ko' || marker === 'ka' || marker === 'to' || items.length) {
      if (isPaymentNew) return { action: { type: 'payment', newCustomerName: newName, amount, mode: mode === 'upi' ? 'upi' : 'cash', date: pastDate() } };
      return { action: { type: 'udhaar', newCustomerName: newName, items, amount, date: pastDate() } };
    }
    if (isPaymentNew) return { action: { type: 'payment', newCustomerName: newName, amount, mode: mode === 'upi' ? 'upi' : 'cash', date: pastDate() } };
    if (amount) {
      return { ask: {
        question: hi ? `${newName} के लिए ${inr(amount)} किस रूप में लिखना है?` : `Record ${inr(amount)} for ${newName} as:`,
        options: [
          { label: hi ? `${newName} को ${inr(amount)} उधार` : `Credit of ${inr(amount)} for ${newName}`, say: hi ? `${newName} को ${amount} रुपये उधार दिए` : `${newName} took ${amount} on credit` },
          { label: hi ? `${newName} से ${inr(amount)} भुगतान मिला` : `Payment of ${inr(amount)} from ${newName}`, say: hi ? `${newName} ने ${amount} रुपये दिए` : `${newName} paid ${amount}` },
        ],
      } };
    }
  }

  // Fallback when only amount (+ optional mode) is provided without a person
  if (amount) {
    if (mode === 'cash' || mode === 'upi') return { action: { type: 'sale', items, amount, mode, date: pastDate() } };
    return { ask: {
      question: hi ? `${inr(amount)} को किस खाते में लिखना है?` : `How should ${inr(amount)} be recorded?`,
      options: [
        { label: hi ? `नकद बिक्री (${inr(amount)})` : `Cash sale (${inr(amount)})`, say: hi ? `आज ${amount} रुपये की नकद बिक्री हुई` : `Sold ${amount} rupees in cash today` },
        { label: hi ? `दुकान का खर्च (${inr(amount)})` : `Shop expense (${inr(amount)})`, say: hi ? `${amount} रुपये खर्च हुए` : `Spent ${amount} rupees expense` },
      ],
    } };
  }
  return null;
}

// ---------- splitting a sentence that holds two actions ----------
function splitClauses(state, atoms) {
  const cuts = [];
  const splitters = K('aur and phir fir tatha');
  for (let i = 1; i < atoms.length - 1; i++) {
    if (atoms[i].num !== undefined || !splitters.has(atoms[i].n)) continue;
    const left = atoms.slice(0, i), right = atoms.slice(i + 1);
    const rightPerson = matchPeople(state.customers, right)[0] || matchPeople(state.suppliers, right)[0];
    const leftPerson = matchPeople(state.customers, left)[0] || matchPeople(state.suppliers, left)[0];
    const leftVerb = has(left, GIVE) || has(left, UDHAAR) || has(left, PURCH_STRONG) || has(left, SALE) || has(left, PAYIN);
    if (rightPerson && (leftPerson || leftVerb)) cuts.push(i);
  }
  const out = []; let start = 0;
  for (const c of cuts) { out.push(atoms.slice(start, c)); start = c + 1; }
  out.push(atoms.slice(start));
  return out.filter((c) => c.length);
}

// ---------- questions ----------
const money = inr;
function answerQuery(state, atoms, ctx) {
  const today = ctx.today;
  const l = normLang(ctx.lang);
  const hi = l === 'hi';
  const w = (s) => hasFuzzy(atoms, K(s));

  if (w('dyan yad ध्यान याद briefing brifing ब्रीफिंग jaruri zaruri ज़रूरी जरूरी important attention todo')) {
    const off = w('tomorov tomoro kal कल') ? 1 : (w('parso parsu परसों') || (w('day') && w('after') && w('tomorov tomoro'))) ? 2 : (/\bkal\b/.test(ctx.raw.toLowerCase()) ? 1 : 0);
    const b = E.briefing(state, today, off, l);
    return { title: b.title, lines: b.lines, speak: b.speak, kind: 'briefing' };
  }
  const supM = matchPeople(state.suppliers, atoms)[0];
  const custM = matchPeople(state.customers, atoms)[0];
  if (w('sabse सबसे most highest top maximum') && w('udhaar udhar उधार उदाहरण baki baaki बाकी bakaya बकाया credit due owe owes balance')) {
    const top = state.customers.map((c) => E.customerView(c, today)).filter((v) => v.balance > 0).sort((a, b) => b.balance - a.balance).slice(0, 3);
    const lines = top.map((v) => hi ? `${v.name}: ${money(v.balance)} (${v.oldestOpenDays} दिन पुराना)` : `${v.name}: ${money(v.balance)} (${v.oldestOpenDays} days old)`);
    return {
      title: hi ? 'सबसे ज़्यादा उधार' : 'Highest credit balances',
      lines,
      speak: (hi ? 'सबसे ज़्यादा उधार। ' : 'Highest credit balances. ') + lines.join('. ') + '.',
      kind: 'answer',
    };
  }
  if (custM && (supM ? custM.score >= supM.score : true)) {
    const v = E.customerView(custM.e, today);
    const lines = [
      v.balance > 0
        ? (hi ? `${v.name} का ${money(v.balance)} बाकी है।` : `${v.name} owes ${money(v.balance)}.`)
        : v.balance < 0
          ? (hi ? `${v.name} का ${money(-v.balance)} एडवांस है।` : `${v.name} has ${money(-v.balance)} advance credit.`)
          : (hi ? `${v.name} का कुछ बाकी नहीं है।` : `${v.name} has no balance due.`),
    ];
    if (v.lastPayment) lines.push(hi ? `आख़िरी भुगतान ${v.daysSincePayment} दिन पहले, ${money(v.lastPayment.amount)}।` : `Last payment ${v.daysSincePayment} days ago, ${money(v.lastPayment.amount)}.`);
    if (v.balance > 0) lines.push(hi ? `सबसे पुराना उधार ${v.oldestOpenDays} दिन का है।` : `Oldest unpaid credit is ${v.oldestOpenDays} days old.`);
    return { title: hi ? `${v.name} का हिसाब` : `${v.name}'s account`, lines, speak: lines.join(' '), kind: 'answer' };
  }
  if (supM) {
    const v = E.supplierView(supM.e, today);
    const open = v.bills.filter((b) => !b.paid);
    const lines = [v.pending > 0 ? (hi ? `${v.name} को ${money(v.pending)} देना है।` : `You owe ${money(v.pending)} to ${v.name}.`) : (hi ? `${v.name} का कोई बकाया नहीं है।` : `No pending bills for ${v.name}.`)];
    for (const b of open) {
      const when = hi
        ? (b.days < 0 ? `${-b.days} दिन से लेट` : b.days === 0 ? 'आज देय' : `${prettyDate(b.due, today, l)} को देय`)
        : (b.days < 0 ? `${-b.days} days overdue` : b.days === 0 ? 'Due today' : `Due ${prettyDate(b.due, today, l)}`);
      lines.push(`${when}: ${money(b.left)}.`);
    }
    return { title: `${v.name}`, lines, speak: lines.join(' '), kind: 'answer' };
  }
  // Product price or stock lookup
  const matchedProds = findProducts(state, atoms, []);
  if (matchedProds.length && w('price rate cost dam daam kimat दाम रेट कीमत')) {
    const lines = matchedProds.map((pr) => {
      const v = E.productView(pr.p, state, today);
      return hi ? `${v.name}: ${money(v.price)} / ${v.unit} (स्टॉक: ${v.stock})` : `${v.name}: ${money(v.price)} per ${v.unit} (${v.stock} in stock)`;
    });
    return { title: hi ? 'सामान की कीमत' : 'Product price', lines, speak: lines.join('. '), kind: 'answer' };
  }
  if (w('kharcha kharch खर्च खर्चा spend spent expense expenses')) {
    const o = E.overview(state, today, l);
    const recent = state.expenses.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
    const lines = [
      hi ? `आज का खर्च: ${money(o.todayExpenses)}। इस हफ़्ते कुल खर्च: ${money(o.weekExpenses)}।` : `Today's expenses: ${money(o.todayExpenses)}. This week: ${money(o.weekExpenses)}.`,
      ...recent.map((e) => `${e.note || e.category}: ${money(e.amount)} (${prettyDate(e.date, today, l)})`),
    ];
    return { title: hi ? 'खर्च का हिसाब' : 'Expenses', lines, speak: lines.slice(0, 2).join(' '), kind: 'answer' };
  }
  if (w('bika bikri बिका बिक्री sale sales sold kamai कमाई revenue earning bikra bike')) {
    const o = E.overview(state, today, l);
    const y = state.sales.filter((s) => s.date === addDays(today, -1)).reduce((s, x) => s + x.amount, 0);
    const lines = w('hafte hafta week हफ़्ते सप्ताह')
      ? (hi ? [`पिछले 7 दिनों में ${money(o.weekSales)} की बिक्री हुई।`, `उससे पहले के 7 दिनों में ${money(o.prevWeekSales)} थी।`] : [`Sales in the past 7 days: ${money(o.weekSales)}.`, `Previous 7 days: ${money(o.prevWeekSales)}.`])
      : w('kal कल yesterday')
        ? [hi ? `कल ${money(y)} की बिक्री हुई थी।` : `Yesterday's sales were ${money(y)}.`]
        : [hi ? `आज अब तक ${money(o.todaySales)} की बिक्री हुई है।` : `Today's sales so far: ${money(o.todaySales)}.`];
    return { title: hi ? 'बिक्री' : 'Sales', lines, speak: lines.join(' '), kind: 'answer' };
  }
  if (w('stock स्टॉक bacha bache बचा बचे khatam खत्म left remaining low finish') || (w('kitna kitne कितना कितने how') && matchedProds.length)) {
    if (matchedProds.length) {
      const lines = matchedProds.map((pr) => {
        const v = E.productView(pr.p, state, today);
        return hi
          ? `${v.name}: ${v.stock} ${v.unit} बचे${v.daysLeft !== null ? `, लगभग ${v.daysLeft} दिन का` : ''}${v.low ? ' (कम है)' : ''}।`
          : `${v.name}: ${v.stock} ${v.unit} left${v.daysLeft !== null ? `, ~${v.daysLeft} days of stock` : ''}${v.low ? ' (low)' : ''}.`;
      });
      return { title: hi ? 'स्टॉक' : 'Stock', lines, speak: lines.join(' '), kind: 'answer' };
    }
    const low = state.products.filter((p) => p.stock <= p.reorder);
    const lines = low.length
      ? low.map((p) => hi ? `${p.name}: ${p.stock} बचे (${p.reorder} से कम)` : `${p.name}: ${p.stock} left (below ${p.reorder})`)
      : [hi ? 'अभी कोई सामान कम नहीं है।' : 'No items are low in stock right now.'];
    return {
      title: hi ? 'कम स्टॉक' : 'Low stock',
      lines,
      speak: (low.length ? (hi ? 'ये सामान कम हैं। ' : 'These items are low in stock. ') : '') + lines.join('. '),
      kind: 'answer',
    };
  }
  if (w('expire expiry एक्सपायर एक्सपायरी expiring kharab ख़राब खराब spoiled')) {
    const lines = [];
    for (const p of state.products) for (const b of p.batches || []) if (b.qty > 0 && diffDays(b.expiry, today) <= 7) {
      const d = diffDays(b.expiry, today);
      const when = hi
        ? (d < 0 ? 'एक्सपायर हो चुका' : d === 0 ? 'आज एक्सपायर' : `${d} दिन में एक्सपायर`)
        : (d < 0 ? 'already expired' : d === 0 ? 'expires today' : `expires in ${d} days`);
      lines.push(`${p.name}: ${b.qty} ${p.unit}, ${when}`);
    }
    if (!lines.length) lines.push(hi ? 'अगले 7 दिनों में कुछ एक्सपायर नहीं हो रहा।' : 'Nothing is expiring in the next 7 days.');
    return { title: hi ? 'एक्सपायरी' : 'Expiry', lines, speak: lines.join('. '), kind: 'answer' };
  }
  if (w('who kaun kon कौन kis किस list show dikhao grahak ग्राहक customer customers') && w('udhaar udhar उधार baki baaki बाकी owe owes credit pending due')) {
    const debtors = state.customers.map((c) => E.customerView(c, today)).filter((v) => v.balance > 0).sort((a, b) => b.balance - a.balance);
    const lines = debtors.length
      ? debtors.slice(0, 6).map((v) => hi ? `${v.name}: ${money(v.balance)} (${v.oldestOpenDays} दिन)` : `${v.name}: ${money(v.balance)} (${v.oldestOpenDays}d)`)
      : [hi ? 'किसी ग्राहक पर कोई उधार बाकी नहीं है।' : 'No customers currently owe money.'];
    return { title: hi ? 'बाकी उधार सूची' : 'Customers with pending credit', lines, speak: lines.slice(0, 3).join('. '), kind: 'answer' };
  }
  if (w('udhaar udhar उधार baki baaki बाकी vasooli vasuli वसूली credit due collect collection receivable')) {
    const o = E.overview(state, today, l);
    const lines = [hi ? `कुल ${money(o.pendingCollections)} बाकी है, ${o.debtorCount} लोगों का।` : `Total ${money(o.pendingCollections)} pending from ${o.debtorCount} customers.`];
    return { title: hi ? 'बाकी वसूली' : 'Pending collections', lines, speak: lines.join(' '), kind: 'answer' };
  }
  if (w('dena देना payment पेमेंट भुगतान pay supplier suppliers due')) {
    const o = E.overview(state, today, l);
    const lines = E.dueList(state).filter((d) => diffDays(d.due, today) <= 7).map((d) => `${d.supplier.name}: ${money(d.amount)} (${prettyDate(d.due, today, l)})`);
    lines.unshift(hi ? `अगले 7 दिनों में ${money(o.upcomingPayments)} देना है।` : `${money(o.upcomingPayments)} due to suppliers in the next 7 days.`);
    return { title: hi ? 'आगामी भुगतान' : 'Upcoming payments', lines, speak: lines.join('. '), kind: 'answer' };
  }
  if (w('gallay galle gala गल्ले गल्ला cash कैश नकद paisa paise पैसा पैसे drawer money')) {
    const p = E.projection(state, today, 10);
    const lines = [hi ? `गल्ले में लगभग ${money(state.cash)} हैं (अनुमान)।` : `Estimated cash in drawer: ${money(state.cash)}.`];
    lines.push(p.firstGap
      ? (hi ? `${prettyDate(p.firstGap.date, today, l)} तक ${money(p.firstGap.gap)} की कमी हो सकती है।` : `Possible ${money(p.firstGap.gap)} shortfall by ${prettyDate(p.firstGap.date, today, l)}.`)
      : (hi ? 'अगले 10 दिनों के भुगतान के लिए नकद पर्याप्त लग रहा है।' : 'Cash looks sufficient for payments over the next 10 days.'));
    return { title: hi ? 'गल्ले का अनुमान' : 'Cash estimate', lines, speak: lines.join(' '), kind: 'answer' };
  }
  if (w('summary report hisab hisaab हिसाब business dukan dukaan दुकान aaj आज today kaisa')) {
    const o = E.overview(state, today, l);
    const lines = hi ? [
      `आज की बिक्री: ${money(o.todaySales)} (इस हफ़्ते ${money(o.weekSales)})`,
      `गल्ले में अनुमानित नकद: ${money(o.cash)}`,
      `बाकी वसूली: ${money(o.pendingCollections)} (${o.debtorCount} ग्राहक)`,
      `अगले 7 दिन सप्लायर देय: ${money(o.upcomingPayments)}`,
    ] : [
      `Today's sales: ${money(o.todaySales)} (${money(o.weekSales)} this week)`,
      `Estimated cash in drawer: ${money(o.cash)}`,
      `Pending collections: ${money(o.pendingCollections)} (${o.debtorCount} customers)`,
      `Due to suppliers (next 7 days): ${money(o.upcomingPayments)}`,
    ];
    return { title: hi ? 'दुकान का हिसाब' : 'Shop summary', lines, speak: lines.join('. '), kind: 'answer' };
  }
  return null;
}

// ---------- entry point ----------
const EXAMPLES_EN = [
  'Sunita Devi took 2 Aashirvaad atta and 1 Tata salt on credit',
  'Irfan bhai paid 800 rupees by UPI',
  'Received 3 cartons of Parle-G from Sharma Distributors, 1300 bill, payment Friday',
  'Sold 12 Maggi and 5 Amul butter in cash today',
  'What should I pay attention to tomorrow?',
  'Gave Ramesh 500 on credit',
  'Received 3 cartons of oil from Gupta Oil, 9000 bill, payment day after tomorrow',
];
const EXAMPLES_HI = [
  'सुनीता देवी को 2 आशीर्वाद आटा और 1 टाटा नमक उधार दिया',
  'इरफ़ान भाई ने 800 रुपये यूपीआई से दिए',
  'शर्मा डिस्ट्रीब्यूटर्स से पारले-जी के 3 कार्टन आए, 1300 का बिल, पेमेंट शुक्रवार को',
  'आज 12 मैगी और 5 अमूल बटर नकद में बिके',
  'कल मुझे किस बात का ध्यान रखना है?',
  'रमेश को 500 रुपये उधार दिए',
  'गुप्ता ऑयल से तेल के 3 कार्टन आए, 9000 का बिल, पेमेंट परसों को',
];
const examplesFor = (lang = 'en') => (normLang(lang) === 'hi' ? EXAMPLES_HI : EXAMPLES_EN);

function parse(state, text, ctx = {}) {
  const today = ctx.today || T.todayIST();
  const l = normLang(ctx.lang);
  const hi = l === 'hi';
  const examples = examplesFor(l);
  const raw = String(text || '').trim().slice(0, 400);
  if (!raw) return { kind: 'unknown', message: hi ? 'कुछ सुनाई नहीं दिया। दोबारा बोलें या टाइप करें।' : 'Nothing heard. Please speak again or type below.', examples: examples.slice(0, 3) };
  const atoms = collapseNumbers(tokenize(raw));
  const c2 = { ...ctx, today, raw, lang: l };
  const pending = Array.isArray(ctx.pending) ? ctx.pending : [];

  // a correction while cards are on screen: "no, 600" / "नहीं, 600 था" / "Sunita no Pooja"
  if (pending.length) {
    const isCorr = has(atoms, CORRECT) || (atoms.length <= 3 && atoms.some((a) => a.num !== undefined));
    const noIntent = !has(atoms, UDHAAR) && !has(atoms, SALE) && !has(atoms, PURCH_STRONG);
    const numMissing = pending.findIndex((p) => !(Number(p.amount) > 0) && p.type !== 'udhaar' && p.type !== 'sale' ? true : (!(Number(p.amount) > 0) && !(p.items && p.items.length)));
    if ((isCorr || numMissing >= 0) && noIntent) {
      const updated = pending.map((p) => ({ ...p })); const notes = [];
      const nums = atoms.filter((a) => a.num !== undefined).map((a) => a.num);
      const peopleC = matchPeople(state.customers, atoms)[0]; const peopleS = matchPeople(state.suppliers, atoms)[0];
      let target = numMissing >= 0 ? numMissing : updated.length - 1;
      if (peopleC && !c2.resolve) { const hit = updated.findIndex((p) => p.customerId === peopleC.e.id); if (hit >= 0) target = hit; }
      const t = updated[target];
      if (nums.length) { t.amount = nums[0]; notes.push(hi ? `राशि ${inr(nums[0])} कर दी गई।` : `Updated amount to ${inr(nums[0])}.`); }
      if (has(atoms, UPI)) { t.mode = 'upi'; notes.push(hi ? 'माध्यम UPI कर दिया गया।' : 'Updated method to UPI.'); }
      else if (has(atoms, CASH) && t.type !== 'purchase') { t.mode = 'cash'; notes.push(hi ? 'माध्यम नकद कर दिया गया।' : 'Updated method to Cash.'); }
      if (peopleC && t.customerId && peopleC.e.id !== t.customerId && ['udhaar', 'payment'].includes(t.type)) {
        const alt = matchPeople(state.customers, atoms).find((m) => m.e.id !== t.customerId);
        if (alt) { t.customerId = alt.e.id; delete t.newCustomerName; notes.push(hi ? `ग्राहक ${alt.e.name} कर दिया गया।` : `Updated customer to ${alt.e.name}.`); }
      } else if (peopleS && t.supplierId && peopleS.e.id !== t.supplierId) {
        t.supplierId = peopleS.e.id; notes.push(hi ? `सप्लायर ${peopleS.e.name} कर दिया गया।` : `Updated supplier to ${peopleS.e.name}.`);
      }
      const dh = findDate(atoms, today);
      if (dh && t.type === 'purchase') { t.due = dh.date; t.dueAssumed = false; notes.push(hi ? `भुगतान तिथि ${prettyDate(dh.date, today, l)} कर दी गई।` : `Updated due date to ${prettyDate(dh.date, today, l)}.`); }
      if (notes.length) {
        const cards = updated.map((a) => describe(state, a, today, l));
        return { kind: 'actions', cards, notes, heard: raw, corrected: true };
      }
    }
  }

  // questions first
  const looksQuestion = has(atoms, QUESTION) || /\?/.test(raw) || has(atoms, K('briefing brifing ब्रीफिंग summary dhyan dhyaan ध्यान yaad याद attention'));
  const hasAnyAmount = atoms.some((a) => a.num !== undefined);
  const txnVerb = (hasFuzzy(atoms, UDHAAR) && has(atoms, GIVE)) || hasFuzzy(atoms, PURCH_STRONG) || (hasFuzzy(atoms, SALE) && !has(atoms, QUESTION)) || (hasAnyAmount && !has(atoms, QUESTION));
  if (looksQuestion && !txnVerb) {
    const ans = answerQuery(state, atoms, c2);
    if (ans) return { kind: 'answer', answer: ans, heard: raw };
  }

  const clauses = splitClauses(state, atoms);
  const cards = []; const notes = [];
  for (const cl of clauses) {
    const r = parseClause(state, cl, c2);
    if (!r) continue;
    if (r.ask) return { kind: 'ask', ask: r.ask, heard: raw };
    cards.push(describe(state, r.action, today, l));
  }
  if (cards.length) return { kind: 'actions', cards, notes, heard: raw };

  // maybe an unmatched question
  if (looksQuestion) {
    const ans = answerQuery(state, atoms, c2);
    if (ans) return { kind: 'answer', answer: ans, heard: raw };
  }
  return { kind: 'unknown', heard: raw, message: hi ? 'समझ नहीं आया। आप इस तरह बोल सकते हैं:' : 'Could not understand that. Try saying something like:', examples };
}

module.exports = { parse, describe, EXAMPLES: EXAMPLES_EN, EXAMPLES_EN, EXAMPLES_HI, examplesFor };
