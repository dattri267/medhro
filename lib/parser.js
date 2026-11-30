'use strict';
// Rule-based Hinglish / Hindi / English command parser. It needs no API key.
// Input: what the shopkeeper said (typed, browser speech, or server speech-to-text).
// Output: either actions waiting for confirmation, a question to ask back, or an answer.
const T = require('./text');
const E = require('./engine');
const { tokenize, collapseNumbers, normWord, translit, skeleton, lev, findDate, addDays, inr, prettyDate, diffDays } = T;

const K = (s) => new Set(s.split(/\s+/).filter(Boolean).map((w) => normWord(translit(w))));
const UDHAAR = K('udhaar udhar उधार उधारी baki baaki बाकी bakaya khata khate khaate khaata credit likh');
const GIVE = K('diya diye di dia dediya dediye de dedo dijiye dey दिया दिये दिए दी');
const PAYIN = K('jama wapas vapas chuka chukaya chukaye chukti mile mila mili liye liya laute lauta paid received deposit bhar bhara bhare');
const UPI = K('upi gpay googlepay phonepe paytm online यूपीआई यूपीआइ गूगलपे फोनपे पेटीएम ऑनलाइन');
const CASH = K('cash nakad naqad nagad कैश नकद नगद');
const PURCH_STRONG = K('aaye aaya aayi aye aya ayi mangwaya mangaya mangwa mangwaye khareeda kharida kharide purchase delivery maal mal utra utara uttare aagaya');
const PAYSUP = K('bhej bheja bheji bhara bhare chukaya chukaye chuka pay paid transfer diya diye de dedo di');
const SALE = K('bik bika bike bikey bikgaye bikgya bikgayi bika beche becha bechi sold sale bikri bikra bikne');
const EXPENSE = K('kharcha kharch kharche expense bijli bijali kiraya kiraye rent salary tankhwa tankha mazdoor majdoor naukar helper petrol diesel nashta chai bhada repair maramat safai transport');
const QUESTION = K('kitna kitne kitni kya kaun kon kis kab batao bata bataiye dikhao dikha bolo sunao');
const RUPEE = K('rupaye rupay rupee rupees rupiye rupya rs inr ruppe rupaiya');
const UNITS = K('packet packets pkt pack dabba dabbe dabbo carton peti case piece pieces pcs pc bottle bottles botal kilo kg kgs litre liter ltr gram gm');
const CARTON_UNITS = K('dabba dabbe dabbo carton peti case');
const KG_UNITS = K('kilo kg kgs');
const STOP = K('ko ne se ka ki ke aur hai hain tha the to ye wo is us me mein par pe bhi hi ab abhi aaj kal parso mujhe mera meri hamara tak liye lie ek');
const HONOR = K('mohd mohammad md devi ji bhai bai sahab sahib shri smt distributors distributor traders trader oil dal dairy agencies agency store general and ya');
const CORRECT = K('nahi nahin nai galat arre arey sorry ruko rukiye wait no sahi nahi');
const TOMORROW_WORDS = K('kal');

const has = (atoms, set) => atoms.some((a) => a.num === undefined && set.has(a.n));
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
    const nx = atoms[i + 1], pv = atoms[i - 1], nx2 = atoms[i + 2];
    if ((nx && RUPEE.has(nx.n)) || (pv && RUPEE.has(pv.n))) rupeeNums.add(i);
    if (nx && ['ka', 'ki', 'ke'].includes(nx.n) && nx2 && ['bil', 'mal', 'saman', 'udar', 'bikri', 'sale', 'kharcha', 'total', 'hisab'].includes(nx2.n)) rupeeNums.add(i);
  });
  const splitWord = (a) => a.num === undefined && ['aur', 'and', 'phir', 'fir'].includes(a.n);
  for (const pr of products) {
    let best = null;
    const accept = (j, dist) => { if (!best || dist < best.dist) { const a = atoms[j]; best = { j, dist, val: a.num !== undefined ? a.num : a.maybeNum }; } };
    // left: "2 atta", "do kilo cheeni", "12 packet Maggi"
    for (let j = pr.start - 1, steps = 0; j >= 0 && steps < 4; j--) {
      const a = atoms[j];
      if (splitWord(a)) break;
      if (a.num !== undefined || a.maybeNum !== undefined) { if (consumed.has(j) || rupeeNums.has(j)) break; accept(j, steps); break; }
      if (!UNITS.has(a.n)) steps++;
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

// Builds the human sentence + detail rows + warnings for one action. Also used after the user edits a card.
function describe(state, a, today) {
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
  const itemLine = items.map((i) => (i.cartons ? `${i.name}: ${i.cartons} dabba = ${i.qty} ${i.unit}` : `${i.name} × ${i.qty}`));
  const stockWarn = () => { for (const i of items) if (i.qty > i.stock) warnings.push(`${i.name}: system mein sirf ${i.stock} hai.`); };
  let title = '', text = '', icon = 'note';

  if (a.type === 'udhaar') {
    title = 'Udhaar'; icon = 'person';
    if (!amount) missing.push('amount');
    text = `${custName} ko ${amount ? inr(amount) : 'kitne rupaye?'} ka udhaar${items.length ? ': ' + items.map((i) => `${i.name} × ${i.qty}`).join(', ') : ''}.`;
    rows.push(['Customer', custName + (a.newCustomerName && !cust ? ' (naya)' : '')]);
    if (items.length) itemLine.forEach((l) => rows.push(['Saaman', l]));
    rows.push(['Amount', amount ? inr(amount) : '—']);
    if (cust) {
      const v = E.customerView(cust, today);
      rows.push(['Abhi baaki', inr(v.balance)]);
      if (amount) rows.push(['Baad mein baaki', inr(v.balance + amount)]);
      if (v.status === 'overdue') warnings.push(`${cust.name} ka ${inr(v.balance)} ${v.oldestOpenDays} din se baaki hai. Naya udhaar dene se pehle dhyan dein.`);
      else if (v.balance + amount >= 2000) warnings.push(`Iska udhaar ${inr(v.balance + amount)} ho jayega.`);
    } else warnings.push('Naya customer banega.');
    if (items.some((i) => i.assumed)) warnings.push('Kuch saaman ki matra nahi boli, 1 maani hai. Badal sakte hain.');
    stockWarn();
  } else if (a.type === 'payment') {
    title = 'Payment mili'; icon = 'cash';
    if (!amount) missing.push('amount');
    text = `${custName} ne ${amount ? inr(amount) : 'kitne rupaye?'} diye (${a.mode === 'upi' ? 'UPI' : 'cash'}).`;
    rows.push(['Customer', custName]); rows.push(['Amount', amount ? inr(amount) : '—']); rows.push(['Tareeka', a.mode === 'upi' ? 'UPI' : 'Cash']);
    if (cust) {
      const v = E.customerView(cust, today);
      rows.push(['Abhi baaki', inr(v.balance)]); if (amount) rows.push(['Baad mein baaki', inr(v.balance - amount)]);
      if (amount > v.balance) warnings.push(v.balance > 0 ? `Baaki sirf ${inr(v.balance)} hai, baaki paisa advance dikhega.` : 'Is customer ka kuch baaki nahi hai, ye advance dikhega.');
    }
  } else if (a.type === 'purchase') {
    title = 'Maal aaya'; icon = 'truck';
    if (!amount) missing.push('amount');
    const due = a.due || addDays(today, 7);
    out.due = due;
    text = `${sup ? sup.name : 'Supplier'} se ${items.length ? items.map((i) => (i.cartons ? `${i.name} ${i.cartons} dabba` : `${i.name} × ${i.qty}`)).join(', ') : 'maal'} aaya, ${amount ? inr(amount) : 'bill kitne ka?'} ka bill. Payment ${prettyDate(due, today)} ko.`;
    rows.push(['Supplier', sup ? sup.name : '—']);
    itemLine.forEach((l) => rows.push(['Maal', l]));
    rows.push(['Bill', amount ? inr(amount) : '—']); rows.push(['Payment kab', prettyDate(due, today) + (a.dueAssumed ? ' (maani hui)' : '')]);
    if (sup) { rows.push(['Abhi pending', inr(E.pendingOf(sup))]); if (amount) rows.push(['Baad mein pending', inr(E.pendingOf(sup) + amount)]); }
    if (a.dueAssumed) warnings.push('Payment kab karni hai ye nahi boli, 7 din baad maani hai. Date badal sakte hain.');
    if (!items.length) warnings.push('Maal ka naam nahi mila, stock nahi badhega. Sirf bill likha jayega.');
  } else if (a.type === 'supplier_payment') {
    title = 'Supplier ko payment'; icon = 'cash';
    if (!amount) missing.push('amount');
    text = `${sup ? sup.name : 'Supplier'} ko ${amount ? inr(amount) : 'kitne rupaye?'} diye.`;
    rows.push(['Supplier', sup ? sup.name : '—']); rows.push(['Amount', amount ? inr(amount) : '—']);
    if (sup) { rows.push(['Abhi pending', inr(E.pendingOf(sup))]); if (amount) rows.push(['Baad mein pending', inr(Math.max(0, E.pendingOf(sup) - amount))]); if (amount > E.pendingOf(sup)) warnings.push(`Pending sirf ${inr(E.pendingOf(sup))} hai.`); }
  } else if (a.type === 'sale') {
    title = 'Bikri'; icon = 'bag';
    if (!amount) missing.push('amount');
    const mode = a.mode === 'upi' ? 'UPI' : a.mode === 'udhaar' ? 'udhaar' : 'cash';
    text = items.length ? `Bikri: ${items.map((i) => `${i.name} × ${i.qty}`).join(', ')}${amount ? ' = ' + inr(amount) : ''} (${mode}).` : `Bikri ${amount ? inr(amount) : 'kitne ki?'} (${mode}).`;
    itemLine.forEach((l) => rows.push(['Saaman', l]));
    rows.push(['Amount', amount ? inr(amount) : '—']); rows.push(['Tareeka', mode]);
    stockWarn();
  } else if (a.type === 'expense') {
    title = 'Kharcha'; icon = 'wallet';
    if (!amount) missing.push('amount');
    text = `${a.category || 'Kharcha'}: ${amount ? inr(amount) : 'kitne rupaye?'}.`;
    rows.push(['Kaun sa kharcha', a.category || 'Other']); rows.push(['Amount', amount ? inr(amount) : '—']);
  }
  if (a.date && a.date !== today) rows.push(['Tareekh', prettyDate(a.date, today)]);
  return { action: out, card: { title, icon, text, rows, warnings, missing } };
}

// ---------- one clause -> one action (or a question back) ----------
function parseClause(state, atoms, ctx) {
  const today = ctx.today;
  const consumed = new Set();
  const custM = matchPeople(state.customers, atoms);
  const supM = matchPeople(state.suppliers, atoms);

  const hasPurch = has(atoms, PURCH_STRONG);
  const hasSale = has(atoms, SALE);
  const hasUdhaar = has(atoms, UDHAAR);
  const hasGive = has(atoms, GIVE);
  const hasPayIn = has(atoms, PAYIN);
  const hasExpense = has(atoms, EXPENSE);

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
      question: `Kaun sa ${cap(word)}?`,
      options: ambiguous.map((m) => ({ label: m.e.name + (kind === 'customer' ? ` (${E.balanceOf(m.e) > 0 ? inr(E.balanceOf(m.e)) + ' baaki' : 'kuch baaki nahi'})` : ''), resolve: { id: m.e.id, key: atoms[ambiguous[0].idxs[0]].n } })),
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
  // an expense phrase like "chai nashta" should not turn into tea stock
  const strongExpense = hasExpense && !hasSale && !person;
  const items = strongExpense ? [] : assignQuantities(state, atoms, prods, consumed);

  // leftover number = amount (prefer a number tagged with a rupee word)
  let amount = null;
  const left = [];
  atoms.forEach((a, i) => { if (a.num !== undefined && !consumed.has(i)) left.push(i); });
  const tagged = left.find((i) => (atoms[i + 1] && RUPEE.has(atoms[i + 1].n)) || (atoms[i - 1] && RUPEE.has(atoms[i - 1].n)) || (atoms[i + 1] && ['ka', 'ki', 'ke'].includes(atoms[i + 1].n) && atoms[i + 2] && ['bil', 'mal', 'saman', 'udar', 'bikri', 'sale', 'kharcha', 'total'].includes(atoms[i + 2].n)));
  const pick = tagged !== undefined ? tagged : left[0];
  if (pick !== undefined) amount = atoms[pick].num;

  // date helpers
  const pastDate = () => {
    if (!dateHit) return today;
    if (dateHit.kind === 'kal') return addDays(today, -1);
    if (dateHit.kind === 'parso') return addDays(today, -2);
    if (dateHit.kind === 'wd') return addDays(dateHit.date, -7);
    if (dateHit.kind === 'today') return today;
    return today;
  };

  // --- supplier ---
  if (kind === 'supplier' && person) {
    const sup = person.e;
    const afterPayment = (() => { const i = atoms.findIndex((a) => a.n === 'payment' || a.n === 'paymnt' || a.n === 'bhugtan' || a.n === 'paise' || a.n === 'pese'); return i; })();
    let isPurchase = hasPurch || (items.length > 0 && !has(atoms, PAYSUP));
    const koIdx = atoms.findIndex((a, i) => a.n === 'ko' && span.has(i - 1) || a.n === 'ko' && span.has(i - 2));
    if (!hasPurch && koIdx >= 0 && has(atoms, PAYSUP)) isPurchase = false;
    if (!hasPurch && !isPurchase && has(atoms, K('bil')) && !has(atoms, PAYSUP)) isPurchase = true;
    if (isPurchase) {
      let due = null, dueAssumed = false;
      if (dateHit) {
        due = dateHit.date;
        if (dateHit.kind === 'today') due = today;
      } else { due = addDays(today, 7); dueAssumed = true; }
      return { action: { type: 'purchase', supplierId: sup.id, items, amount, due, dueAssumed, date: today } };
    }
    if (has(atoms, PAYSUP) || amount) return { action: { type: 'supplier_payment', supplierId: sup.id, amount, date: dateHit && dateHit.kind !== 'wd' ? pastDate() : today } };
    return { ask: { question: `${sup.name} ke liye kya likhna hai?`, options: [], examples: [`${sup.name.split(' ')[0]} se maal aaya`, `${sup.name.split(' ')[0]} ko payment diya`] } };
  }

  // --- customer ---
  if (kind === 'customer' && person) {
    const c = person.e;
    const lastIdx = Math.max(...span);
    const nxt = atoms.slice(lastIdx + 1, lastIdx + 3).map((a) => a.n);
    const neForm = nxt.includes('ne');
    const seForm = nxt.includes('se');
    const date = pastDate();
    let type = null;
    const hasChukaya = has(atoms, K('chuka chukaya chukaye chukti wapas vapas bhar bhara bhare'));
    if (hasUdhaar && !hasChukaya) type = 'udhaar';
    else if (neForm || (seForm && (hasPayIn || has(atoms, K('aaye aaya mile mila liye liya'))))) type = 'payment';
    else if (hasUdhaar) type = 'udhaar';
    else if (hasPayIn && !hasGive) type = 'payment';
    else if (hasGive || items.length) type = 'udhaar';
    if (type === 'payment') return { action: { type: 'payment', customerId: c.id, amount: amount || (items.length ? Math.round(items.reduce((s, i) => s + i.qty * i.price, 0)) : null), mode: mode === 'upi' ? 'upi' : 'cash', date } };
    if (type === 'udhaar') return { action: { type: 'udhaar', customerId: c.id, items, amount, date } };
    return { ask: { question: `${c.name} ke liye kya likhna hai?`, options: [], examples: [`${c.name.split(' ')[0]} ko 500 ka udhaar diya`, `${c.name.split(' ')[0]} ne 300 diye`] } };
  }

  // --- nobody named ---
  if (hasSale || (has(atoms, K('bikri sale')) && (amount || items.length))) {
    const m = has(atoms, K('udhaar udhar')) ? 'udhaar' : (mode === 'upi' ? 'upi' : 'cash');
    return { action: { type: 'sale', items, amount, mode: m, date: pastDate() } };
  }
  if (strongExpense || (hasExpense && amount)) {
    const has2 = (w) => has(atoms, K(w));
    let category = 'Other';
    if (has2('bijli bijali')) category = 'Bijli'; else if (has2('kiraya kiraye rent')) category = 'Kiraya';
    else if (has2('salary tankhwa tankha naukar helper')) category = 'Salary'; else if (has2('mazdoor majdoor')) category = 'Mazdoor';
    else if (has2('petrol diesel bhada transport')) category = 'Transport'; else if (has2('nashta chai')) category = 'Chai-Nashta';
    else if (has2('repair maramat')) category = 'Repair'; else if (has2('safai')) category = 'Safai';
    return { action: { type: 'expense', amount, category, note: category, date: pastDate() } };
  }
  // new customer: "Geeta devi ko 300 udhaar diya"
  const koI = atoms.findIndex((a) => a.n === 'ko' || a.n === 'ne');
  if (koI > 0 && (hasUdhaar || hasGive || hasPayIn)) {
    const words = [];
    for (let j = koI - 1; j >= 0 && words.length < 3; j--) {
      const a = atoms[j];
      if (a.num !== undefined || STOP.has(a.n) || consumed.has(j) || UDHAAR.has(a.n) || GIVE.has(a.n) || !/^[a-z]+$/i.test(a.raw) || a.raw.length < 3) break;
      words.unshift(cap(a.raw.toLowerCase()));
    }
    if (words.length && atoms[koI].n === 'ko') return { action: { type: 'udhaar', newCustomerName: words.join(' '), items, amount, date: pastDate() } };
    if (words.length && atoms[koI].n === 'ne') return { ask: { question: `${words.join(' ')} naam ka customer nahi mila. Naya banana hai?`, options: [], examples: [`${words.join(' ')} ko 500 ka udhaar diya`] } };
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
  const w = (s) => has(atoms, K(s));
  const day = w('kal') ? 1 : w('parso parsu') ? 2 : 0;

  if (w('dyan yad briefing brifing jaruri zaruri important attention') || (w('kya') && w('karna')) || w('summary')) {
    const b = E.briefing(state, today, w('kal') ? 1 : w('parso parsu') ? 2 : (/\bkal\b/.test(ctx.raw.toLowerCase()) ? 1 : 0));
    return { title: b.title, lines: b.lines, speak: b.speak, kind: 'briefing' };
  }
  const supM = matchPeople(state.suppliers, atoms)[0];
  const custM = matchPeople(state.customers, atoms)[0];
  if (w('sabse') && w('udhaar udhar baki baaki bakaya')) {
    const top = state.customers.map((c) => E.customerView(c, today)).filter((v) => v.balance > 0).sort((a, b) => b.balance - a.balance).slice(0, 3);
    const lines = top.map((v) => `${v.name}: ${money(v.balance)} (${v.oldestOpenDays} din purana)`);
    return { title: 'Sabse zyada udhaar', lines, speak: `Sabse zyada udhaar. ${lines.join('. ')}.`, kind: 'answer' };
  }
  if (custM && (supM ? custM.score >= supM.score : true) && w('kitna kitne kitni baki baaki bakaya udhaar udhar hisab hisaab dena')) {
    const v = E.customerView(custM.e, today);
    const lines = [v.balance > 0 ? `${v.name} ka ${money(v.balance)} baaki hai.` : v.balance < 0 ? `${v.name} ka ${money(-v.balance)} advance hai.` : `${v.name} ka kuch baaki nahi hai.`];
    if (v.lastPayment) lines.push(`Aakhri payment ${v.daysSincePayment} din pehle, ${money(v.lastPayment.amount)}.`);
    if (v.balance > 0) lines.push(`Sabse purana udhaar ${v.oldestOpenDays} din ka hai.`);
    return { title: `${v.name} ka hisaab`, lines, speak: lines.join(' '), kind: 'answer' };
  }
  if (supM && w('kitna kitne kitni dena baki baaki pending bakaya')) {
    const v = E.supplierView(supM.e, today);
    const open = v.bills.filter((b) => !b.paid);
    const lines = [v.pending > 0 ? `${v.name} ko ${money(v.pending)} dena hai.` : `${v.name} ka kuch pending nahi hai.`];
    for (const b of open) lines.push(`${b.days < 0 ? `${-b.days} din se late` : b.days === 0 ? 'Aaj due' : `${prettyDate(b.due, today)} ko due`}: ${money(b.left)}.`);
    return { title: `${v.name}`, lines, speak: lines.join(' '), kind: 'answer' };
  }
  if (w('kitna kitne kitni') && w('bika bikri sale kamai bikra bike') ) {
    const o = E.overview(state, today);
    const y = state.sales.filter((s) => s.date === addDays(today, -1)).reduce((s, x) => s + x.amount, 0);
    const lines = w('hafte hafta week') ? [`Pichle 7 din mein ${money(o.weekSales)} ki bikri hui.`, `Usse pehle ke 7 din mein ${money(o.prevWeekSales)} thi.`] :
      w('kal') ? [`Kal ${money(y)} ki bikri hui thi.`] : [`Aaj ab tak ${money(o.todaySales)} ki bikri hui.`];
    return { title: 'Bikri', lines, speak: lines.join(' '), kind: 'answer' };
  }
  if (w('stock bacha bache khatam') || (w('kitna kitne') && findProducts(state, atoms, []).length)) {
    const prods = findProducts(state, atoms, []);
    if (prods.length) {
      const lines = prods.map((pr) => { const v = E.productView(pr.p, state, today); return `${v.name}: ${v.stock} ${v.unit} bache${v.daysLeft !== null ? `, lagbhag ${v.daysLeft} din ka` : ''}${v.low ? ' (kam hai)' : ''}.`; });
      return { title: 'Stock', lines, speak: lines.join(' '), kind: 'answer' };
    }
    const low = state.products.filter((p) => p.stock <= p.reorder);
    const lines = low.length ? low.map((p) => `${p.name}: ${p.stock} bache (${p.reorder} se kam)`) : ['Abhi koi cheez kam nahi hai.'];
    return { title: 'Kam stock', lines, speak: (low.length ? 'Ye cheezein kam hain. ' : '') + lines.join('. '), kind: 'answer' };
  }
  if (w('expire expiry kharab')) {
    const lines = [];
    for (const p of state.products) for (const b of p.batches || []) if (b.qty > 0 && diffDays(b.expiry, today) <= 7) lines.push(`${p.name}: ${b.qty} ${p.unit}, ${diffDays(b.expiry, today) < 0 ? 'expire ho chuka' : diffDays(b.expiry, today) === 0 ? 'aaj expire' : diffDays(b.expiry, today) + ' din mein expire'}`);
    if (!lines.length) lines.push('Agle 7 din mein kuch expire nahi ho raha.');
    return { title: 'Expiry', lines, speak: lines.join('. '), kind: 'answer' };
  }
  if (w('kitna kitne kitni') && w('udhaar udhar baki baaki vasooli vasuli')) {
    const o = E.overview(state, today);
    const lines = [`Total ${money(o.pendingCollections)} baaki hai, ${o.debtorCount} logon ka.`];
    return { title: 'Baaki vasooli', lines, speak: lines.join(' '), kind: 'answer' };
  }
  if (w('dena payment') && w('kitna kitne kya')) {
    const o = E.overview(state, today);
    const lines = E.dueList(state).filter((d) => diffDays(d.due, today) <= 7).map((d) => `${d.supplier.name}: ${money(d.amount)} (${prettyDate(d.due, today)})`);
    lines.unshift(`Agle 7 din mein ${money(o.upcomingPayments)} dena hai.`);
    return { title: 'Agle payments', lines, speak: lines.join('. '), kind: 'answer' };
  }
  if (w('gallay galle gala cash paisa paise') && w('kitna kitne kitni')) {
    const p = E.projection(state, today, 10);
    const lines = [`Gallay mein lagbhag ${money(state.cash)} hai (andaza).`];
    lines.push(p.firstGap ? `${prettyDate(p.firstGap.date, today)} tak ${money(p.firstGap.gap)} ki kami lag sakti hai.` : 'Agle 10 din ke payments ke liye paisa theek lag raha hai.');
    return { title: 'Gallay ka andaza', lines, speak: lines.join(' '), kind: 'answer' };
  }
  return null;
}

// ---------- entry point ----------
const EXAMPLES = [
  'Sunita Devi ko 2 Aashirvaad atta aur ek Tata namak udhaar diya',
  'Irfan bhai ne 800 rupaye diye, UPI se',
  'Sharma Distributors se Parle-G ke 3 dabbe aaye, 1300 ka bill, payment Friday ko',
  'Aaj 12 Maggi aur 5 Amul butter cash mein bik gaye',
  'Kal mujhe kis cheez ka dhyan rakhna hai?',
  'Ramesh ko 500 ka udhaar diya',
  'Gupta Oil se tel ke 3 carton aaye, 9000 ka bill, payment parso ko',
];

function parse(state, text, ctx = {}) {
  const today = ctx.today || T.todayIST();
  const raw = String(text || '').trim().slice(0, 400);
  if (!raw) return { kind: 'unknown', message: 'Kuch sunai nahi diya. Dobara boliye ya type kijiye.', examples: EXAMPLES.slice(0, 3) };
  const atoms = collapseNumbers(tokenize(raw));
  const c2 = { ...ctx, today, raw };
  const pending = Array.isArray(ctx.pending) ? ctx.pending : [];

  // a correction while cards are on screen: "nahi, 600 tha" / "Sunita nahi Pooja"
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
      if (nums.length) { t.amount = nums[0]; notes.push(`Amount ${inr(nums[0])} kar diya.`); }
      if (has(atoms, UPI)) { t.mode = 'upi'; notes.push('UPI kar diya.'); } else if (has(atoms, CASH) && t.type !== 'purchase') { t.mode = 'cash'; notes.push('Cash kar diya.'); }
      const swap = [...atoms.entries()].filter(([i]) => true);
      if (peopleC && t.customerId && peopleC.e.id !== t.customerId && ['udhaar', 'payment'].includes(t.type)) {
        // pick the person who is not the original one
        const alt = matchPeople(state.customers, atoms).find((m) => m.e.id !== t.customerId);
        if (alt) { t.customerId = alt.e.id; delete t.newCustomerName; notes.push(`Customer ${alt.e.name} kar diya.`); }
      } else if (peopleS && t.supplierId && peopleS.e.id !== t.supplierId) { t.supplierId = peopleS.e.id; notes.push(`Supplier ${peopleS.e.name} kar diya.`); }
      const dh = findDate(atoms, today);
      if (dh && t.type === 'purchase') { t.due = dh.date; t.dueAssumed = false; notes.push(`Payment date ${prettyDate(dh.date, today)} kar di.`); }
      if (notes.length) {
        const cards = updated.map((a) => describe(state, a, today));
        return { kind: 'actions', cards, notes, heard: raw, corrected: true };
      }
    }
  }

  // questions first
  const looksQuestion = has(atoms, QUESTION) || /\?/.test(raw) || has(atoms, K('briefing brifing summary dhyan dhyaan yaad'));
  const txnVerb = has(atoms, UDHAAR) && has(atoms, GIVE) || has(atoms, PURCH_STRONG) || has(atoms, SALE) && !has(atoms, QUESTION);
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
    cards.push(describe(state, r.action, today));
  }
  if (cards.length) return { kind: 'actions', cards, notes, heard: raw };

  // maybe an unmatched question
  if (looksQuestion) {
    const ans = answerQuery(state, atoms, c2);
    if (ans) return { kind: 'answer', answer: ans, heard: raw };
  }
  return { kind: 'unknown', heard: raw, message: 'Samajh nahi aaya. Aise bol sakte hain:', examples: EXAMPLES };
}

module.exports = { parse, describe, EXAMPLES };
