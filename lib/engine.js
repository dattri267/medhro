'use strict';
// Business logic: balances, Needs Attention rules, cash-gap projection, briefing, and applying actions.
const { addDays, diffDays, weekday, prettyDate, fullDate, inr, todayIST } = require('./text');

// Only this share of the average daily takings is counted when projecting cash (conservative on purpose;
// part of every day's takings goes straight back into small cash purchases we never see).
const SALES_CONFIDENCE = 0.6;
const OVERDUE_DAYS = 14;
const DAY_NAMES = ['Ravivar', 'Somvar', 'Mangalvar', 'Budhvar', 'Guruvar', 'Shukravar', 'Shanivar'];

const sum = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0);
const byId = (arr, id) => arr.find((x) => x.id === id);
const nextId = (state, p) => `${p}-${state.seq++}`;

// ---------- customers ----------
function balanceOf(c) { return sum(c.ledger, (e) => (e.type === 'udhaar' ? e.amount : -e.amount)); }
function lastPayment(c) {
  const p = c.ledger.filter((e) => e.type === 'payment').sort((a, b) => b.date.localeCompare(a.date))[0];
  return p || null;
}
// FIFO: payments clear the oldest udhaar first; what is left tells us how old the unpaid part is.
function outstanding(c) {
  const entries = c.ledger.slice().sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
  let paid = sum(entries.filter((e) => e.type === 'payment'), (e) => e.amount);
  const open = [];
  for (const e of entries) {
    if (e.type !== 'udhaar') continue;
    const used = Math.min(paid, e.amount); paid -= used;
    if (e.amount - used > 0) open.push({ date: e.date, amount: e.amount - used });
  }
  return open;
}
function customerView(c, today) {
  const bal = balanceOf(c);
  const open = outstanding(c);
  const lp = lastPayment(c);
  const oldestOpenDays = open.length ? diffDays(today, open[0].date) : 0;
  const sincePay = lp ? diffDays(today, lp.date) : null;
  const stale = bal > 0 ? Math.max(oldestOpenDays, 0) : 0;
  let running = 0;
  const timeline = c.ledger.slice().sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)))
    .map((e) => { running += e.type === 'udhaar' ? e.amount : -e.amount; return { ...e, running }; }).reverse();
  return {
    id: c.id, name: c.name, phone: c.phone, note: c.note, balance: bal, lastPayment: lp, daysSincePayment: sincePay,
    oldestOpenDays, status: bal <= 0 ? 'clear' : stale >= OVERDUE_DAYS ? 'overdue' : 'open', timeline,
    udhaarCount: c.ledger.filter((e) => e.type === 'udhaar').length,
  };
}

// ---------- suppliers ----------
const billLeft = (b) => Math.max(0, b.amount - (b.paidAmount || 0));
function pendingOf(s) { return sum(s.bills.filter((b) => !b.paid), billLeft); }
function supplierView(s, today) {
  const open = s.bills.filter((b) => !b.paid).sort((a, b) => a.due.localeCompare(b.due));
  const next = open[0] || null;
  return {
    id: s.id, name: s.name, category: s.category, phone: s.phone, terms: s.terms, pending: pendingOf(s),
    nextDue: next ? { date: next.due, amount: billLeft(next), days: diffDays(next.due, today), late: next.due < today } : null,
    bills: s.bills.slice().sort((a, b) => b.date.localeCompare(a.date)).map((b) => ({ ...b, left: billLeft(b), days: diffDays(b.due, today) })),
    payments: s.payments.slice().sort((a, b) => b.date.localeCompare(a.date)),
  };
}

// ---------- stock ----------
function soldPerDay(state, productId, today, days = 14) {
  const from = addDays(today, -days);
  let q = 0;
  for (const s of state.sales) {
    if (s.date <= from || s.date > today) continue;
    for (const it of s.items || []) if (it.productId === productId) q += it.qty;
  }
  return q / days;
}
function productView(p, state, today) {
  const rate = soldPerDay(state, p.id, today);
  const daysLeft = rate > 0.2 ? Math.round((p.stock / rate) * 10) / 10 : null;
  const batches = (p.batches || []).filter((b) => b.qty > 0).sort((a, b) => a.expiry.localeCompare(b.expiry));
  const near = batches[0] || null;
  return {
    id: p.id, name: p.name, unit: p.unit, price: p.price, stock: p.stock, reorder: p.reorder, cat: p.cat, perishable: !!p.perishable,
    low: p.stock <= p.reorder, perDay: Math.round(rate * 10) / 10, daysLeft,
    supplier: p.supplier ? (byId(state.suppliers, p.supplier) || {}).name : null,
    batches: batches.map((b) => ({ ...b, days: diffDays(b.expiry, today) })),
    nearestExpiry: near ? { date: near.expiry, qty: near.qty, days: diffDays(near.expiry, today) } : null,
  };
}

// ---------- money ----------
function averages(state, today) {
  const from = addDays(today, -14);
  const days = new Set(); let takings = 0;
  for (const s of state.sales) {
    if (s.date <= from || s.date >= today || s.mode === 'udhaar') continue;
    takings += s.amount; days.add(s.date);
  }
  const takingsPerDay = takings / Math.max(days.size, 7);
  const efrom = addDays(today, -30);
  const exp = sum(state.expenses.filter((e) => e.date > efrom && e.date <= today), (e) => e.amount);
  return { takingsPerDay, expensePerDay: exp / 30 };
}

function dueList(state) {
  const out = [];
  for (const s of state.suppliers) for (const b of s.bills) if (!b.paid) out.push({ supplier: s, bill: b, amount: billLeft(b), due: b.due });
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

function projection(state, today, horizon = 10) {
  const { takingsPerDay, expensePerDay } = averages(state, today);
  const net = takingsPerDay * SALES_CONFIDENCE - expensePerDay;
  const dues = dueList(state).filter((d) => diffDays(d.due, today) <= horizon);
  const points = [];
  for (let day = 0; day <= horizon; day++) {
    const date = addDays(today, day);
    const cum = sum(dues.filter((d) => (day === 0 ? d.due <= today : d.due <= date)), (d) => d.amount);
    points.push({ day, date, dues: cum, projected: Math.round(state.cash + net * day - cum) });
  }
  let firstGap = null;
  for (const p of points) {
    if (p.projected < 0) {
      const bills = dues.filter((d) => (p.day === 0 ? d.due <= today : d.due <= p.date));
      // the bill that tips it over is the one due on (or just before) this day
      const trigger = bills.slice().sort((a, b) => b.due.localeCompare(a.due))[0];
      firstGap = { day: p.day, date: p.date, dues: p.dues, projected: p.projected, gap: -p.projected,
        triggerSupplier: trigger ? trigger.supplier.name : null, triggerDue: trigger ? trigger.due : p.date,
        bills: bills.map((d) => ({ supplier: d.supplier.name, amount: d.amount, due: d.due })) };
      break;
    }
  }
  const out = { points, net: Math.round(net), takingsPerDay: Math.round(takingsPerDay), expensePerDay: Math.round(expensePerDay), cash: state.cash, firstGap, confidence: SALES_CONFIDENCE };
  if (firstGap) {
    const cands = state.customers.map((c) => customerView(c, today)).filter((v) => v.balance > 0)
      .sort((a, b) => (b.oldestOpenDays - a.oldestOpenDays) || (b.balance - a.balance));
    const picks = []; let got = 0;
    for (const v of cands) { if (got >= firstGap.gap) break; picks.push({ id: v.id, name: v.name, amount: v.balance, days: v.oldestOpenDays }); got += v.balance; }
    out.suggest = { picks, total: got, covers: got >= firstGap.gap, allCollectable: sum(cands, (v) => v.balance) };
  }
  return out;
}

function overview(state, today) {
  const wkFrom = addDays(today, -6), pwFrom = addDays(today, -13), pwTo = addDays(today, -7);
  const s = state.sales;
  const todaySales = sum(s.filter((x) => x.date === today), (x) => x.amount);
  const weekSales = sum(s.filter((x) => x.date >= wkFrom && x.date <= today), (x) => x.amount);
  const prevWeek = sum(s.filter((x) => x.date >= pwFrom && x.date <= pwTo), (x) => x.amount);
  const weekExp = sum(state.expenses.filter((x) => x.date >= wkFrom && x.date <= today), (x) => x.amount);
  const todayExp = sum(state.expenses.filter((x) => x.date === today), (x) => x.amount);
  const debtors = state.customers.map((c) => customerView(c, today)).filter((v) => v.balance > 0);
  const payables = dueList(state).filter((d) => diffDays(d.due, today) <= 7);
  const chart = [];
  for (let i = 13; i >= 0; i--) {
    const date = addDays(today, -i);
    const day = s.filter((x) => x.date === date);
    chart.push({ date, wd: DAY_NAMES[weekday(date)].slice(0, 3), cash: sum(day.filter((x) => x.mode === 'cash'), (x) => x.amount),
      upi: sum(day.filter((x) => x.mode === 'upi'), (x) => x.amount), udhaar: sum(day.filter((x) => x.mode === 'udhaar'), (x) => x.amount) });
  }
  const tally = {};
  for (const x of s.filter((x) => x.date >= wkFrom)) for (const it of x.items || []) tally[it.name] = (tally[it.name] || 0) + it.qty;
  const top = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, qty]) => ({ name, qty }));
  const weekUdhaar = sum(s.filter((x) => x.date >= wkFrom && x.mode === 'udhaar'), (x) => x.amount);
  return {
    todaySales, todayExpenses: todayExp, weekSales, prevWeekSales: prevWeek, weekExpenses: weekExp,
    pendingCollections: sum(debtors, (v) => v.balance), debtorCount: debtors.length,
    upcomingPayments: sum(payables, (d) => d.amount), upcomingCount: payables.length,
    cash: state.cash, chart, top, udhaarShare: weekSales ? Math.round((weekUdhaar / weekSales) * 100) : 0,
  };
}

// ---------- Needs Attention ----------
function attention(state, today) {
  const items = [];
  const push = (it) => { if (state.dismissed[it.id] !== today) items.push(it); };

  const proj = projection(state, today, 10);
  if (proj.firstGap) {
    const g = proj.firstGap; const sg = proj.suggest;
    let reason = `${prettyDate(g.triggerDue, today)} tak ${inr(g.dues)} dena hai, par gallay mein ${inr(state.cash)} hai`
      + ` aur roz ki bikri se andaza ${inr(Math.max(proj.net, 0) * g.day)} aur aayega.`;
    let fix = '';
    if (sg && sg.picks.length) {
      const names = sg.picks.map((p) => `${p.name} (${inr(p.amount)})`).join(' aur ');
      fix = sg.covers ? `${names} se vasooli ho jaye to kaam chal jayega.` : `${names} se vasooli karein; phir bhi ${inr(g.gap - sg.total)} kam padega, ek supplier se date badhwa lein.`;
    }
    push({ id: 'gap', kind: 'gap', sev: 4, icon: 'cash', title: `${prettyDate(g.date, today)} tak ${inr(g.gap)} ki kami lag sakti hai`, reason, extra: fix,
      actions: sg && sg.picks.length ? [{ label: 'Vasooli list dekho', kind: 'collect', payload: sg.picks.map((p) => p.id) }] : [] });
  }

  for (const c of state.customers) {
    const v = customerView(c, today);
    if (v.balance > 0 && v.oldestOpenDays >= OVERDUE_DAYS) {
      const sev = v.oldestOpenDays >= 30 || v.balance >= 2000 ? 3 : 2;
      const lp = v.lastPayment ? `aakhri payment ${v.daysSincePayment} din pehle (${inr(v.lastPayment.amount)})` : 'ab tak koi payment nahi';
      push({ id: `ov-${c.id}`, kind: 'udhaar', sev, icon: 'person', title: `${c.name} se ${inr(v.balance)} vasooli baaki`,
        reason: `Sabse purana udhaar ${v.oldestOpenDays} din ka hai; ${lp}.`,
        actions: [{ label: 'Yaad dilao', kind: 'remind', payload: { customerId: c.id } }, { label: 'Payment mili', kind: 'receive', payload: { customerId: c.id } }] });
    }
  }

  for (const d of dueList(state)) {
    const left = diffDays(d.due, today);
    if (left > 3) continue;
    const sev = left <= 1 ? 3 : 2;
    const when = left < 0 ? `${-left} din se late` : left === 0 ? 'aaj due' : left === 1 ? 'kal due' : `${prettyDate(d.due, today)} ko due`;
    push({ id: `due-${d.bill.id}`, kind: 'supplier', sev, icon: 'truck', title: `${d.supplier.name} ko ${inr(d.amount)} dena hai`,
      reason: `${when}. ${d.bill.items ? 'Maal: ' + d.bill.items + '.' : ''}`,
      actions: [{ label: 'Payment ho gaya', kind: 'pay', payload: { supplierId: d.supplier.id, billId: d.bill.id, amount: d.amount } }] });
  }

  for (const p of state.products) {
    const v = productView(p, state, today);
    const sup = v.supplier ? ` ${v.supplier} se mangwana hoga.` : '';
    if (p.stock <= p.reorder) {
      const rate = v.perDay > 0 ? ` Roz lagbhag ${v.perDay} bikta hai${v.daysLeft !== null ? `, ${v.daysLeft} din ka stock` : ''}.` : '';
      push({ id: `low-${p.id}`, kind: 'lowstock', sev: p.stock <= p.reorder / 2 ? 3 : 2, icon: 'box', title: `${p.name} kam hai (${p.stock} bache)`,
        reason: `${p.reorder} se neeche aa gaya.${rate}${sup}`, actions: [{ label: 'Order likho', kind: 'order', payload: { productId: p.id } }] });
    } else if (v.daysLeft !== null && v.daysLeft <= 2.5 && v.perDay >= 2) {
      push({ id: `cover-${p.id}`, kind: 'cover', sev: 1, icon: 'box', title: `${p.name} ${Math.max(1, Math.round(v.daysLeft))} din mein khatam ho sakta hai`,
        reason: `${p.stock} bache hain aur roz lagbhag ${v.perDay} bikta hai.${sup}`, actions: [{ label: 'Order likho', kind: 'order', payload: { productId: p.id } }] });
    }
    for (const b of v.batches) {
      if (b.days > 4) continue;
      const when = b.days < 0 ? `${-b.days} din pehle expire ho chuka` : b.days === 0 ? 'aaj expire' : b.days === 1 ? 'kal expire' : `${b.days} din mein expire`;
      push({ id: `exp-${p.id}-${b.expiry}`, kind: 'expiry', sev: b.days <= 1 ? 3 : 2, icon: 'clock', title: `${p.name}: ${b.qty} ${p.unit} ${when}`,
        reason: b.days < 0 ? 'Shelf se hata dein.' : 'Aage rakh dein, aur chaho to thodi chhoot par jaldi bech dein.',
        actions: [{ label: 'Dekh liya', kind: 'dismiss', payload: {} }] });
    }
  }

  // Insight: udhaar that keeps growing with no payment in between
  for (const c of state.customers) {
    const v = customerView(c, today);
    const recent = c.ledger.filter((e) => diffDays(today, e.date) <= 28);
    const ud = recent.filter((e) => e.type === 'udhaar');
    if (v.balance >= 800 && ud.length >= 3 && !recent.some((e) => e.type === 'payment')) {
      push({ id: `grow-${c.id}`, kind: 'insight', sev: 2, icon: 'trend', title: `${c.name} ka udhaar badhta ja raha hai`,
        reason: `Pichle 4 hafte mein ${ud.length} baar udhaar liya, ek bhi payment nahi. Ab ${inr(v.balance)} ho gaya hai. Naya udhaar dene se pehle ek baar baat kar lein.`,
        actions: [{ label: 'Yaad dilao', kind: 'remind', payload: { customerId: c.id } }] });
    }
  }
  return items.sort((a, b) => b.sev - a.sev);
}

// ---------- briefing ("Kal kya dhyan rakhna hai?") ----------
function briefing(state, today, offset = 1) {
  const day = addDays(today, offset);
  const label = offset === 0 ? 'Aaj' : offset === 1 ? 'Kal' : prettyDate(day, today);
  const lines = []; const items = [];
  const todo = (text, sev = 2) => { lines.push(text); items.push({ text, sev }); };

  const dues = dueList(state).filter((d) => d.due <= day);
  for (const d of dues) {
    const late = d.due < today;
    todo(late ? `${d.supplier.name} ka ${inr(d.amount)} late ho chuka hai, pehle ise dekhein.` : `${d.supplier.name} ko ${inr(d.amount)} dena hai${d.due === day ? ` (${label.toLowerCase()} due)` : ''}.`, 3);
  }
  for (const p of state.products) for (const b of p.batches || []) {
    if (b.qty > 0 && b.expiry <= day) todo(`${p.name} ke ${b.qty} ${p.unit} ${b.expiry < today ? 'expire ho chuke hain, hata dein' : b.expiry === day ? `${label.toLowerCase()} expire honge, aage rakhein` : 'jaldi expire honge'}.`, 3);
  }
  const low = state.products.filter((p) => p.stock <= p.reorder);
  if (low.length) todo(`Stock kam hai: ${low.map((p) => `${p.name} (${p.stock})`).join(', ')}.`, 2);
  const over = state.customers.map((c) => customerView(c, today)).filter((v) => v.balance > 0 && v.oldestOpenDays >= OVERDUE_DAYS).sort((a, b) => b.balance - a.balance);
  if (over.length) todo(`Vasooli: ${over.slice(0, 3).map((v) => `${v.name} ${inr(v.balance)} (${v.oldestOpenDays} din)`).join(', ')}.`, 2);
  const proj = projection(state, today, 10);
  if (proj.firstGap) {
    const g = proj.firstGap;
    todo(`Paise ka dhyan: ${prettyDate(g.date, today)} tak ${inr(g.gap)} ki kami lag sakti hai.${proj.suggest && proj.suggest.picks.length ? ' Vasooli: ' + proj.suggest.picks.map((p) => p.name).join(', ') + '.' : ''}`, 4);
  }
  // usual takings on that weekday
  const wd = weekday(day);
  const past = {}; for (const s of state.sales) { if (weekday(s.date) === wd && s.date < today) past[s.date] = (past[s.date] || 0) + s.amount; }
  const vals = Object.values(past);
  let usual = null;
  if (vals.length >= 2) { usual = Math.round(sum(vals) / vals.length / 100) * 100; lines.push(`${DAY_NAMES[wd]} ko aam taur par ${inr(usual)} ki bikri hoti hai.`); }
  if (!items.length) lines.unshift(`${label} ke liye koi bada kaam nahi hai. Sab theek chal raha hai.`);
  const title = `${label} ka dhyan · ${fullDate(day)}`;
  return { title, lines, items, usual, speak: `${label} ke liye. ${lines.join(' ')}` };
}

// ---------- applying confirmed actions ----------
function ensureCustomer(state, a) {
  let c = a.customerId ? byId(state.customers, a.customerId) : null;
  if (!c && a.newCustomerName) {
    const name = String(a.newCustomerName).trim().slice(0, 40);
    c = { id: nextId(state, 'c'), name, keys: name.toLowerCase().split(/\s+/), aliases: [], phone: '', note: 'Nayi entry (voice se)', ledger: [] };
    state.customers.push(c);
  }
  return c;
}
function itemsText(items) { return items.map((i) => `${i.name} x${i.qty}`).join(', '); }

function takeStock(state, p, qty, today, warn) {
  const before = p.stock;
  if (qty > p.stock) warn.push(`Dhyan: ${p.name} ka stock system mein ${p.stock} tha, par ${qty} nikla. Stock ginti dobara dekh lein.`);
  p.stock = Math.max(0, p.stock - qty);
  if (p.batches) { // earliest expiry goes first
    let need = qty;
    for (const b of p.batches.slice().sort((x, y) => x.expiry.localeCompare(y.expiry))) { const t = Math.min(b.qty, need); b.qty -= t; need -= t; }
    p.batches = p.batches.filter((b) => b.qty > 0);
  }
  return `${p.name}: ${before} → ${p.stock} bache`;
}

function applyOne(state, a, today, heard) {
  const lines = []; const warn = [];
  const date = a.date && /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : today;
  const amountOk = Number.isFinite(Number(a.amount)) && Number(a.amount) > 0;
  const items = (a.items || []).map((i) => {
    const p = byId(state.products, i.productId); if (!p) return null;
    return { productId: p.id, name: p.name, qty: Math.max(0, Number(i.qty) || 0), price: Number(i.price) || p.price };
  }).filter((i) => i && i.qty > 0);
  const amount = amountOk ? Math.round(Number(a.amount)) : Math.round(sum(items, (i) => i.qty * i.price));

  if (a.type === 'udhaar' || a.type === 'payment') {
    const c = ensureCustomer(state, a); if (!c) throw new Error('Customer nahi mila');
    if (!(amount > 0)) throw new Error('Amount chahiye');
    const before = balanceOf(c);
    if (a.type === 'udhaar') {
      c.ledger.push({ id: nextId(state, 'l'), date, type: 'udhaar', amount, note: items.length ? itemsText(items) : (a.note || 'Udhaar'), mode: null, heard });
      state.sales.push({ id: nextId(state, 's'), date, amount, mode: 'udhaar', customerId: c.id, items });
      for (const it of items) lines.push(takeStock(state, byId(state.products, it.productId), it.qty, today, warn));
      lines.unshift(`${c.name} ka baaki: ${inr(before)} → ${inr(balanceOf(c))}`);
    } else {
      const mode = a.mode === 'upi' ? 'upi' : 'cash';
      c.ledger.push({ id: nextId(state, 'l'), date, type: 'payment', amount, note: mode === 'upi' ? 'UPI' : 'Cash', mode, heard });
      state.cash += amount;
      lines.push(`${c.name} ka baaki: ${inr(before)} → ${inr(balanceOf(c))}`);
      if (balanceOf(c) < 0) warn.push(`${c.name} ne ${inr(-balanceOf(c))} zyada diye, ye advance dikhega.`);
      lines.push(`Gallay mein andaza: ${inr(state.cash)}`);
    }
  } else if (a.type === 'purchase') {
    const s = byId(state.suppliers, a.supplierId); if (!s) throw new Error('Supplier nahi mila');
    if (!(amount > 0)) throw new Error('Bill ka amount chahiye');
    const due = a.due && /^\d{4}-\d{2}-\d{2}$/.test(a.due) ? a.due : addDays(today, 7);
    const before = pendingOf(s);
    s.bills.push({ id: nextId(state, 'b'), date, amount, due, items: items.map((i) => `${i.name} x${i.qty}`).join(', ') || a.note || '', paid: false, paidDate: null, paidAmount: 0, heard });
    for (const it of items) {
      const p = byId(state.products, it.productId); const b4 = p.stock; p.stock += it.qty;
      if (items.length === 1 && it.qty > 0 && amount > 0) p.cost = Math.round((amount / it.qty) * 10) / 10;
      if (p.perishable) { (p.batches = p.batches || []).push({ qty: it.qty, expiry: addDays(date, p.shelf || 30) }); }
      lines.push(`${p.name}: ${b4} → ${p.stock} stock`);
    }
    lines.unshift(`${s.name} ka pending: ${inr(before)} → ${inr(pendingOf(s))} (due ${prettyDate(due, today)})`);
  } else if (a.type === 'supplier_payment') {
    const s = byId(state.suppliers, a.supplierId); if (!s) throw new Error('Supplier nahi mila');
    if (!(amount > 0)) throw new Error('Amount chahiye');
    const before = pendingOf(s); let left = amount;
    const open = s.bills.filter((b) => !b.paid).sort((x, y) => x.due.localeCompare(y.due));
    const target = a.billId ? open.filter((b) => b.id === a.billId).concat(open.filter((b) => b.id !== a.billId)) : open;
    for (const b of target) { if (left <= 0) break; const t = Math.min(left, billLeft(b)); b.paidAmount = (b.paidAmount || 0) + t; left -= t; if (billLeft(b) <= 0) { b.paid = true; b.paidDate = date; } }
    const paidNow = amount - left;
    s.payments.push({ id: nextId(state, 'sp'), date, amount: paidNow, note: 'Payment' });
    state.cash -= paidNow;
    lines.push(`${s.name} ka pending: ${inr(before)} → ${inr(pendingOf(s))}`);
    lines.push(`Gallay mein andaza: ${inr(state.cash)}`);
    if (left > 0) warn.push(`${inr(left)} zyada tha, bill se adjust nahi hua.`);
  } else if (a.type === 'sale') {
    if (!(amount > 0)) throw new Error('Amount chahiye');
    const mode = ['cash', 'upi', 'udhaar'].includes(a.mode) ? a.mode : 'cash';
    state.sales.push({ id: nextId(state, 's'), date, amount, mode, items });
    for (const it of items) lines.push(takeStock(state, byId(state.products, it.productId), it.qty, today, warn));
    if (mode !== 'udhaar') state.cash += amount;
    lines.unshift(`${date === today ? 'Aaj' : prettyDate(date, today)} ki bikri me ${inr(amount)} jude (${mode === 'upi' ? 'UPI' : 'cash'})`);
  } else if (a.type === 'expense') {
    if (!(amount > 0)) throw new Error('Amount chahiye');
    state.expenses.push({ id: nextId(state, 'e'), date, amount, category: a.category || 'Other', note: a.note || a.category || 'Kharcha', heard });
    state.cash -= amount;
    lines.push(`${a.category || 'Kharcha'}: ${inr(amount)} likh diya`);
    lines.push(`Gallay mein andaza: ${inr(state.cash)}`);
  } else throw new Error('Ye kaam abhi nahi aata');
  return { lines, warn };
}

function applyActions(state, actions, today, heard) {
  const before = new Set(attention(state, today).map((i) => i.id));
  const lines = []; const warn = [];
  for (const a of actions) { const r = applyOne(state, a, today, heard); lines.push(...r.lines); warn.push(...r.warn); }
  const after = attention(state, today);
  const fresh = after.filter((i) => !before.has(i.id)).map((i) => ({ id: i.id, title: i.title, sev: i.sev }));
  const gone = [...before].filter((id) => !after.some((i) => i.id === id));
  const entry = { id: nextId(state, 'log'), ts: Date.now(), date: today, heard: heard || '', lines: lines.slice(0, 4), kinds: actions.map((a) => a.type) };
  state.log.unshift(entry); state.log = state.log.slice(0, 30);
  return { lines, warn, fresh, goneCount: gone.length, logId: entry.id };
}

module.exports = {
  balanceOf, lastPayment, customerView, supplierView, productView, pendingOf, projection, overview, attention, briefing,
  applyActions, averages, dueList, byId, outstanding, soldPerDay, SALES_CONFIDENCE, OVERDUE_DAYS, DAY_NAMES, billLeft,
};
