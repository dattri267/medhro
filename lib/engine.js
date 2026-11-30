'use strict';
// Business logic: balances, Needs Attention rules, cash-gap projection, briefing, and applying actions.
const { addDays, diffDays, weekday, prettyDate, fullDate, inr, todayIST, normLang, translit, normWord, DAY_EN, DAY_HI } = require('./text');

// Only this share of the average daily takings is counted when projecting cash (conservative on purpose;
// part of every day's takings goes straight back into small cash purchases we never see).
const SALES_CONFIDENCE = 0.6;
const OVERDUE_DAYS = 14;
const DAY_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_SHORT_HI = ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'];
const DAY_NAMES = DAY_EN;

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

function overview(state, today, lang = 'en') {
  const hi = normLang(lang) === 'hi';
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
    chart.push({ date, wd: (hi ? DAY_SHORT_HI : DAY_SHORT_EN)[weekday(date)], cash: sum(day.filter((x) => x.mode === 'cash'), (x) => x.amount),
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
function attention(state, today, lang = 'en') {
  const l = normLang(lang);
  const hi = l === 'hi';
  const items = [];
  const push = (it) => { if (state.dismissed[it.id] !== today) items.push(it); };

  const proj = projection(state, today, 10);
  if (proj.firstGap) {
    const g = proj.firstGap; const sg = proj.suggest;
    const estSales = inr(Math.max(proj.net, 0) * g.day);
    const reason = hi
      ? `${prettyDate(g.triggerDue, today, l)} तक ${inr(g.dues)} देना है, पर गल्ले में ${inr(state.cash)} हैं और रोज़ की बिक्री से अनुमानित ${estSales} और आएंगे।`
      : `${inr(g.dues)} is due by ${prettyDate(g.triggerDue, today, l)}, with ${inr(state.cash)} in the drawer and about ${estSales} expected from daily sales.`;
    let fix = '';
    if (sg && sg.picks.length) {
      const names = sg.picks.map((p) => `${p.name} (${inr(p.amount)})`).join(hi ? ' और ' : ' and ');
      fix = hi
        ? (sg.covers ? `${names} से वसूली हो जाए तो काम चल जाएगा।` : `${names} से वसूली करें; फिर भी ${inr(g.gap - sg.total)} कम पड़ेंगे, किसी सप्लायर से समय बढ़वा लें।`)
        : (sg.covers ? `Collecting from ${names} will cover the shortfall.` : `Collect from ${names}; you will still be short by ${inr(g.gap - sg.total)} — ask a supplier to extend the due date.`);
    }
    push({
      id: 'gap', kind: 'gap', sev: 4, icon: 'cash',
      title: hi ? `${prettyDate(g.date, today, l)} तक ${inr(g.gap)} की कमी हो सकती है` : `Possible ${inr(g.gap)} cash shortfall by ${prettyDate(g.date, today, l)}`,
      reason, extra: fix,
      actions: sg && sg.picks.length ? [{ label: hi ? 'वसूली सूची देखें' : 'View collection list', kind: 'collect', payload: sg.picks.map((p) => p.id) }] : [],
    });
  }

  for (const c of state.customers) {
    const v = customerView(c, today);
    if (v.balance > 0 && v.oldestOpenDays >= OVERDUE_DAYS) {
      const sev = v.oldestOpenDays >= 30 || v.balance >= 2000 ? 3 : 2;
      const lp = hi
        ? (v.lastPayment ? `आख़िरी भुगतान ${v.daysSincePayment} दिन पहले (${inr(v.lastPayment.amount)})` : 'अभी तक कोई भुगतान नहीं')
        : (v.lastPayment ? `last payment ${v.daysSincePayment} days ago (${inr(v.lastPayment.amount)})` : 'no payments yet');
      push({
        id: `ov-${c.id}`, kind: 'udhaar', sev, icon: 'person',
        title: hi ? `${c.name} से ${inr(v.balance)} वसूली बाकी` : `${inr(v.balance)} overdue from ${c.name}`,
        reason: hi ? `सबसे पुराना उधार ${v.oldestOpenDays} दिन का है; ${lp}।` : `Oldest unpaid credit is ${v.oldestOpenDays} days old; ${lp}.`,
        actions: [
          { label: hi ? 'याद दिलाएं' : 'Remind', kind: 'remind', payload: { customerId: c.id } },
          { label: hi ? 'भुगतान मिला' : 'Payment received', kind: 'receive', payload: { customerId: c.id } },
        ],
      });
    }
  }

  for (const d of dueList(state)) {
    const left = diffDays(d.due, today);
    if (left > 3) continue;
    const sev = left <= 1 ? 3 : 2;
    const when = hi
      ? (left < 0 ? `${-left} दिन से लेट` : left === 0 ? 'आज देय' : left === 1 ? 'कल देय' : `${prettyDate(d.due, today, l)} को देय`)
      : (left < 0 ? `${-left} days overdue` : left === 0 ? 'Due today' : left === 1 ? 'Due tomorrow' : `Due ${prettyDate(d.due, today, l)}`);
    push({
      id: `due-${d.bill.id}`, kind: 'supplier', sev, icon: 'truck',
      title: hi ? `${d.supplier.name} को ${inr(d.amount)} देना है` : `Pay ${inr(d.amount)} to ${d.supplier.name}`,
      reason: `${when}. ${d.bill.items ? (hi ? 'माल: ' : 'Items: ') + d.bill.items + '.' : ''}`,
      actions: [{ label: hi ? 'भुगतान हो गया' : 'Mark paid', kind: 'pay', payload: { supplierId: d.supplier.id, billId: d.bill.id, amount: d.amount } }],
    });
  }

  for (const p of state.products) {
    const v = productView(p, state, today);
    const sup = v.supplier ? (hi ? ` ${v.supplier} से मँगवाना होगा।` : ` Reorder from ${v.supplier}.`) : '';
    if (p.stock <= p.reorder) {
      const rate = v.perDay > 0
        ? (hi ? ` रोज़ लगभग ${v.perDay} बिकता है${v.daysLeft !== null ? `, ${v.daysLeft} दिन का स्टॉक` : ''}।` : ` Sells ~${v.perDay}/day${v.daysLeft !== null ? `, ~${v.daysLeft} days of stock left` : ''}.`)
        : '';
      push({
        id: `low-${p.id}`, kind: 'lowstock', sev: p.stock <= p.reorder / 2 ? 3 : 2, icon: 'box',
        title: hi ? `${p.name} कम है (${p.stock} बचे)` : `Low stock: ${p.name} (${p.stock} left)`,
        reason: (hi ? `${p.reorder} से नीचे आ गया।` : `Below reorder level of ${p.reorder}.`) + rate + sup,
        actions: [{ label: hi ? 'ऑर्डर लिखें' : 'Draft order', kind: 'order', payload: { productId: p.id } }],
      });
    } else if (v.daysLeft !== null && v.daysLeft <= 2.5 && v.perDay >= 2) {
      const dLeft = Math.max(1, Math.round(v.daysLeft));
      push({
        id: `cover-${p.id}`, kind: 'cover', sev: 1, icon: 'box',
        title: hi ? `${p.name} ${dLeft} दिन में खत्म हो सकता है` : `${p.name} may run out in ${dLeft} day${dLeft > 1 ? 's' : ''}`,
        reason: (hi ? `${p.stock} बचे हैं और रोज़ लगभग ${v.perDay} बिकता है।` : `${p.stock} left and sells ~${v.perDay}/day.`) + sup,
        actions: [{ label: hi ? 'ऑर्डर लिखें' : 'Draft order', kind: 'order', payload: { productId: p.id } }],
      });
    }
    for (const b of v.batches) {
      if (b.days > 4) continue;
      const when = hi
        ? (b.days < 0 ? `${-b.days} दिन पहले एक्सपायर हो चुका` : b.days === 0 ? 'आज एक्सपायर' : b.days === 1 ? 'कल एक्सपायर' : `${b.days} दिन में एक्सपायर`)
        : (b.days < 0 ? `expired ${-b.days} days ago` : b.days === 0 ? 'expires today' : b.days === 1 ? 'expires tomorrow' : `expires in ${b.days} days`);
      push({
        id: `exp-${p.id}-${b.expiry}`, kind: 'expiry', sev: b.days <= 1 ? 3 : 2, icon: 'clock',
        title: `${p.name}: ${b.qty} ${p.unit} ${when}`,
        reason: hi
          ? (b.days < 0 ? 'शेल्फ़ से हटा दें।' : 'आगे रख दें, और चाहें तो थोड़ी छूट पर जल्दी बेच दें।')
          : (b.days < 0 ? 'Remove from the shelf.' : 'Move to the front and consider discounting to clear quickly.'),
        actions: [{ label: hi ? 'देख लिया' : 'Got it', kind: 'dismiss', payload: {} }],
      });
    }
  }

  // Insight: udhaar that keeps growing with no payment in between
  for (const c of state.customers) {
    const v = customerView(c, today);
    const recent = c.ledger.filter((e) => diffDays(today, e.date) <= 28);
    const ud = recent.filter((e) => e.type === 'udhaar');
    if (v.balance >= 800 && ud.length >= 3 && !recent.some((e) => e.type === 'payment')) {
      push({
        id: `grow-${c.id}`, kind: 'insight', sev: 2, icon: 'trend',
        title: hi ? `${c.name} का उधार बढ़ता जा रहा है` : `${c.name}'s credit balance keeps growing`,
        reason: hi
          ? `पिछले 4 हफ़्तों में ${ud.length} बार उधार लिया, एक भी भुगतान नहीं। अब ${inr(v.balance)} हो गया है। नया उधार देने से पहले बात कर लें।`
          : `${ud.length} credit entries in the past 4 weeks with no payments. Balance is now ${inr(v.balance)}. Check in before adding more credit.`,
        actions: [{ label: hi ? 'याद दिलाएं' : 'Remind', kind: 'remind', payload: { customerId: c.id } }],
      });
    }
  }
  return items.sort((a, b) => b.sev - a.sev);
}

// ---------- briefing ----------
function briefing(state, today, offset = 1, lang = 'en') {
  const l = normLang(lang);
  const hi = l === 'hi';
  const day = addDays(today, offset);
  const label = hi
    ? (offset === 0 ? 'आज' : offset === 1 ? 'कल' : prettyDate(day, today, l))
    : (offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : prettyDate(day, today, l));
  const lines = []; const items = [];
  const todo = (text, sev = 2) => { lines.push(text); items.push({ text, sev }); };

  const dues = dueList(state).filter((d) => d.due <= day);
  for (const d of dues) {
    const late = d.due < today;
    if (hi) {
      todo(late ? `${d.supplier.name} का ${inr(d.amount)} लेट हो चुका है, पहले इसे देखें।` : `${d.supplier.name} को ${inr(d.amount)} देना है${d.due === day ? ` (${label} देय)` : ''}।`, 3);
    } else {
      todo(late ? `${d.supplier.name}'s ${inr(d.amount)} payment is overdue — handle this first.` : `Pay ${inr(d.amount)} to ${d.supplier.name}${d.due === day ? ` (due ${label.toLowerCase()})` : ''}.`, 3);
    }
  }
  for (const p of state.products) for (const b of p.batches || []) {
    if (b.qty > 0 && b.expiry <= day) {
      if (hi) {
        todo(`${p.name} के ${b.qty} ${p.unit} ${b.expiry < today ? 'एक्सपायर हो चुके हैं, हटा दें' : b.expiry === day ? `${label} एक्सपायर होंगे, आगे रखें` : 'जल्दी एक्सपायर होंगे'}।`, 3);
      } else {
        todo(`${b.qty} ${p.unit} of ${p.name} ${b.expiry < today ? 'already expired — remove from shelf' : b.expiry === day ? `expire ${label.toLowerCase()} — move to front` : 'expiring soon'}.`, 3);
      }
    }
  }
  const low = state.products.filter((p) => p.stock <= p.reorder);
  if (low.length) todo(hi ? `स्टॉक कम है: ${low.map((p) => `${p.name} (${p.stock})`).join(', ')}।` : `Low stock: ${low.map((p) => `${p.name} (${p.stock})`).join(', ')}.`, 2);
  const over = state.customers.map((c) => customerView(c, today)).filter((v) => v.balance > 0 && v.oldestOpenDays >= OVERDUE_DAYS).sort((a, b) => b.balance - a.balance);
  if (over.length) todo(hi ? `वसूली: ${over.slice(0, 3).map((v) => `${v.name} ${inr(v.balance)} (${v.oldestOpenDays} दिन)`).join(', ')}।` : `Collect from: ${over.slice(0, 3).map((v) => `${v.name} ${inr(v.balance)} (${v.oldestOpenDays} days)`).join(', ')}.`, 2);
  const proj = projection(state, today, 10);
  if (proj.firstGap) {
    const g = proj.firstGap;
    if (hi) {
      todo(`पैसे का ध्यान: ${prettyDate(g.date, today, l)} तक ${inr(g.gap)} की कमी हो सकती है।${proj.suggest && proj.suggest.picks.length ? ' वसूली: ' + proj.suggest.picks.map((p) => p.name).join(', ') + '।' : ''}`, 4);
    } else {
      todo(`Cash alert: possible ${inr(g.gap)} shortfall by ${prettyDate(g.date, today, l)}.${proj.suggest && proj.suggest.picks.length ? ' Collect from: ' + proj.suggest.picks.map((p) => p.name).join(', ') + '.' : ''}`, 4);
    }
  }
  // usual takings on that weekday
  const wd = weekday(day);
  const past = {}; for (const s of state.sales) { if (weekday(s.date) === wd && s.date < today) past[s.date] = (past[s.date] || 0) + s.amount; }
  const vals = Object.values(past);
  let usual = null;
  if (vals.length >= 2) {
    usual = Math.round(sum(vals) / vals.length / 100) * 100;
    const dName = (hi ? DAY_HI : DAY_EN)[wd];
    lines.push(hi ? `${dName} को आमतौर पर ${inr(usual)} की बिक्री होती है।` : `Usual sales on ${dName} are around ${inr(usual)}.`);
  }
  if (!items.length) lines.unshift(hi ? `${label} के लिए कोई बड़ा काम नहीं है। सब ठीक चल रहा है।` : `Nothing urgent for ${label.toLowerCase()}. Everything looks good.`);
  const title = hi ? `${label} का ध्यान · ${fullDate(day, l)}` : `Focus for ${label} · ${fullDate(day, l)}`;
  return { title, lines, items, usual, speak: hi ? `${label} के लिए। ${lines.join(' ')}` : `For ${label}. ${lines.join(' ')}` };
}

// ---------- applying confirmed actions ----------
function ensureCustomer(state, a, lang = 'en') {
  const hi = normLang(lang) === 'hi';
  let c = a.customerId ? byId(state.customers, a.customerId) : null;
  if (!c && a.newCustomerName) {
    const name = String(a.newCustomerName).trim().slice(0, 40);
    const norm = normWord(translit(name));
    c = state.customers.find((x) => normWord(translit(x.name)) === norm);
    if (!c) {
      const keys = translit(name).toLowerCase().split(/\s+/).filter(Boolean);
      c = { id: nextId(state, 'c'), name, keys, aliases: [name], phone: '', note: hi ? 'नई एंट्री (वॉइस से)' : 'New entry (voice)', ledger: [] };
      state.customers.push(c);
    }
  }
  return c;
}
function itemsText(items) { return items.map((i) => `${i.name} x${i.qty}`).join(', '); }

function takeStock(state, p, qty, today, warn, lang = 'en') {
  const hi = normLang(lang) === 'hi';
  const before = p.stock;
  if (qty > p.stock) warn.push(hi ? `ध्यान दें: ${p.name} का स्टॉक सिस्टम में ${p.stock} था, पर ${qty} निकला। स्टॉक गिनती दोबारा देख लें।` : `Note: ${p.name} had ${p.stock} in stock, but ${qty} were recorded. Please recount stock.`);
  p.stock = Math.max(0, p.stock - qty);
  if (p.batches) { // earliest expiry goes first
    let need = qty;
    for (const b of p.batches.slice().sort((x, y) => x.expiry.localeCompare(y.expiry))) { const t = Math.min(b.qty, need); b.qty -= t; need -= t; }
    p.batches = p.batches.filter((b) => b.qty > 0);
  }
  return hi ? `${p.name}: ${before} → ${p.stock} बचे` : `${p.name}: ${before} → ${p.stock} left`;
}

function applyOne(state, a, today, heard, lang = 'en') {
  const l = normLang(lang);
  const hi = l === 'hi';
  const lines = []; const warn = [];
  const date = a.date && /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : today;
  const amountOk = Number.isFinite(Number(a.amount)) && Number(a.amount) > 0;
  const items = (a.items || []).map((i) => {
    const p = byId(state.products, i.productId); if (!p) return null;
    return { productId: p.id, name: p.name, qty: Math.max(0, Number(i.qty) || 0), price: Number(i.price) || p.price };
  }).filter((i) => i && i.qty > 0);
  const amount = amountOk ? Math.round(Number(a.amount)) : Math.round(sum(items, (i) => i.qty * i.price));

  if (a.type === 'udhaar' || a.type === 'payment') {
    const c = ensureCustomer(state, a, l); if (!c) throw new Error(hi ? 'ग्राहक नहीं मिला' : 'Customer not found');
    if (!(amount > 0)) throw new Error(hi ? 'राशि आवश्यक है' : 'Amount is required');
    const before = balanceOf(c);
    if (a.type === 'udhaar') {
      c.ledger.push({ id: nextId(state, 'l'), date, type: 'udhaar', amount, note: items.length ? itemsText(items) : (a.note || (hi ? 'उधार' : 'Credit')), mode: null, heard });
      state.sales.push({ id: nextId(state, 's'), date, amount, mode: 'udhaar', customerId: c.id, items });
      for (const it of items) lines.push(takeStock(state, byId(state.products, it.productId), it.qty, today, warn, l));
      lines.unshift(hi ? `${c.name} का बाकी: ${inr(before)} → ${inr(balanceOf(c))}` : `${c.name}'s balance: ${inr(before)} → ${inr(balanceOf(c))}`);
    } else {
      const mode = a.mode === 'upi' ? 'upi' : 'cash';
      c.ledger.push({ id: nextId(state, 'l'), date, type: 'payment', amount, note: mode === 'upi' ? 'UPI' : 'Cash', mode, heard });
      state.cash += amount;
      lines.push(hi ? `${c.name} का बाकी: ${inr(before)} → ${inr(balanceOf(c))}` : `${c.name}'s balance: ${inr(before)} → ${inr(balanceOf(c))}`);
      if (balanceOf(c) < 0) warn.push(hi ? `${c.name} ने ${inr(-balanceOf(c))} ज़्यादा दिए, यह एडवांस दिखेगा।` : `${c.name} paid ${inr(-balanceOf(c))} extra; this will show as advance.`);
      lines.push(hi ? `गल्ले में अनुमानित नकद: ${inr(state.cash)}` : `Estimated cash in drawer: ${inr(state.cash)}`);
    }
  } else if (a.type === 'purchase') {
    const s = byId(state.suppliers, a.supplierId); if (!s) throw new Error(hi ? 'सप्लायर नहीं मिला' : 'Supplier not found');
    if (!(amount > 0)) throw new Error(hi ? 'बिल की राशि आवश्यक है' : 'Bill amount is required');
    const due = a.due && /^\d{4}-\d{2}-\d{2}$/.test(a.due) ? a.due : addDays(today, 7);
    const before = pendingOf(s);
    s.bills.push({ id: nextId(state, 'b'), date, amount, due, items: items.map((i) => `${i.name} x${i.qty}`).join(', ') || a.note || '', paid: false, paidDate: null, paidAmount: 0, heard });
    for (const it of items) {
      const p = byId(state.products, it.productId); const b4 = p.stock; p.stock += it.qty;
      if (items.length === 1 && it.qty > 0 && amount > 0) p.cost = Math.round((amount / it.qty) * 10) / 10;
      if (p.perishable) { (p.batches = p.batches || []).push({ qty: it.qty, expiry: addDays(date, p.shelf || 30) }); }
      lines.push(hi ? `${p.name}: ${b4} → ${p.stock} स्टॉक` : `${p.name}: ${b4} → ${p.stock} in stock`);
    }
    lines.unshift(hi ? `${s.name} का बकाया: ${inr(before)} → ${inr(pendingOf(s))} (देय ${prettyDate(due, today, l)})` : `${s.name} pending: ${inr(before)} → ${inr(pendingOf(s))} (due ${prettyDate(due, today, l)})`);
  } else if (a.type === 'supplier_payment') {
    const s = byId(state.suppliers, a.supplierId); if (!s) throw new Error(hi ? 'सप्लायर नहीं मिला' : 'Supplier not found');
    if (!(amount > 0)) throw new Error(hi ? 'राशि आवश्यक है' : 'Amount is required');
    const before = pendingOf(s); let left = amount;
    const open = s.bills.filter((b) => !b.paid).sort((x, y) => x.due.localeCompare(y.due));
    const target = a.billId ? open.filter((b) => b.id === a.billId).concat(open.filter((b) => b.id !== a.billId)) : open;
    for (const b of target) { if (left <= 0) break; const t = Math.min(left, billLeft(b)); b.paidAmount = (b.paidAmount || 0) + t; left -= t; if (billLeft(b) <= 0) { b.paid = true; b.paidDate = date; } }
    const paidNow = amount - left;
    s.payments.push({ id: nextId(state, 'sp'), date, amount: paidNow, note: 'Payment' });
    state.cash -= paidNow;
    lines.push(hi ? `${s.name} का बकाया: ${inr(before)} → ${inr(pendingOf(s))}` : `${s.name} pending: ${inr(before)} → ${inr(pendingOf(s))}`);
    lines.push(hi ? `गल्ले में अनुमानित नकद: ${inr(state.cash)}` : `Estimated cash in drawer: ${inr(state.cash)}`);
    if (left > 0) warn.push(hi ? `${inr(left)} ज़्यादा था, बिल से समायोजित नहीं हुआ।` : `${inr(left)} exceeded open bills and was not adjusted.`);
  } else if (a.type === 'sale') {
    if (!(amount > 0)) throw new Error(hi ? 'राशि आवश्यक है' : 'Amount is required');
    const mode = ['cash', 'upi', 'udhaar'].includes(a.mode) ? a.mode : 'cash';
    state.sales.push({ id: nextId(state, 's'), date, amount, mode, items });
    for (const it of items) lines.push(takeStock(state, byId(state.products, it.productId), it.qty, today, warn, l));
    if (mode !== 'udhaar') state.cash += amount;
    const modeLbl = mode === 'upi' ? 'UPI' : mode === 'udhaar' ? (hi ? 'उधार' : 'credit') : (hi ? 'नकद' : 'cash');
    lines.unshift(hi ? `${date === today ? 'आज' : prettyDate(date, today, l)} की बिक्री में ${inr(amount)} जुड़े (${modeLbl})` : `Added ${inr(amount)} to ${date === today ? 'today' : prettyDate(date, today, l)}'s sales (${modeLbl})`);
  } else if (a.type === 'expense') {
    if (!(amount > 0)) throw new Error(hi ? 'राशि आवश्यक है' : 'Amount is required');
    const cat = a.category || (hi ? 'अन्य' : 'Other');
    state.expenses.push({ id: nextId(state, 'e'), date, amount, category: cat, note: a.note || cat, heard });
    state.cash -= amount;
    lines.push(hi ? `${cat}: ${inr(amount)} लिख दिया` : `${cat}: recorded ${inr(amount)}`);
    lines.push(hi ? `गल्ले में अनुमानित नकद: ${inr(state.cash)}` : `Estimated cash in drawer: ${inr(state.cash)}`);
  } else throw new Error(hi ? 'यह कार्य अभी समर्थित नहीं है' : 'Unsupported action');
  return { lines, warn };
}

function applyActions(state, actions, today, heard, lang = 'en') {
  const l = normLang(lang);
  const before = new Set(attention(state, today, l).map((i) => i.id));
  const lines = []; const warn = [];
  for (const a of actions) { const r = applyOne(state, a, today, heard, l); lines.push(...r.lines); warn.push(...r.warn); }
  const after = attention(state, today, l);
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
