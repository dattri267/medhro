'use strict';
/* Medhro front end. Plain JavaScript, no build step. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = (n) => { const v = Math.round(Number(n) || 0); const neg = v < 0; let s = String(Math.abs(v)); if (s.length > 3) { s = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + s.slice(-3); } return (neg ? '-' : '') + '₹' + s; };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDate = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${d} ${MON[m - 1]}`; };
  const daysBetween = (a, b) => Math.round((new Date(a + 'T00:00:00Z') - new Date(b + 'T00:00:00Z')) / 864e5);

  // ---------- language toggle (labels only; the shopkeeper's own words are never translated) ----------
  const L = {
    home: ['Ghar', 'घर'], customers: ['Customer', 'ग्राहक'], suppliers: ['Supplier', 'सप्लायर'], stock: ['Stock', 'स्टॉक'], overview: ['Hisaab', 'हिसाब'],
    mic: ['Bolo', 'बोलो'], listening: ['Sun raha hoon…', 'सुन रहा हूँ…'], attention: ['Dhyan dene wali baatein', 'ध्यान देने वाली बातें'],
    today: ['Aaj ki bikri', 'आज की बिक्री'], week: ['Is hafte', 'इस हफ़्ते'], collect: ['Vasooli baaki', 'वसूली बाकी'], pay: ['Agle 7 din dena hai', 'अगले 7 दिन देना है'],
  };
  let lang = 0; try { lang = localStorage.getItem('lang') === '1' ? 1 : 0; } catch (e) { /* storage blocked */ }
  const t = (k) => L[k][lang];

  const ICONS = {
    cash: '<path fill="currentColor" d="M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Zm9 2.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/>',
    person: '<path fill="currentColor" d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4 0-8 2-8 5v1h16v-1c0-3-4-5-8-5Z"/>',
    truck: '<path fill="currentColor" d="M3 5h11v9H3V5Zm11 3h4l3 3v3h-7V8ZM6.5 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/>',
    box: '<path fill="currentColor" d="m12 2 9 4.5v11L12 22l-9-4.5v-11L12 2Zm0 2.2L6 7.2l6 3 6-3-6-3ZM5 8.9v7.4l6 3v-7.4l-6-3Zm14 0-6 3v7.4l6-3V8.9Z"/>',
    clock: '<path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 5v5.4l3.6 2.1-1 1.7L11 13V7h2Z"/>',
    trend: '<path fill="currentColor" d="m3 17 6-6 4 4 7-8v4h2V4h-7v2h4l-6 7-4-4-8 8 2 .0Z"/>',
    home: '<path fill="currentColor" d="M12 3 2 12h3v8h5v-5h4v5h5v-8h3L12 3Z"/>',
    users: '<path fill="currentColor" d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7 1a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM9 13c-4 0-7 2-7 5v2h14v-2c0-3-3-5-7-5Zm7 1c-.5 0-1 0-1.500.1 1.600 1.100 2.500 2.700 2.500 4.900v1h5v-1.500c0-2.600-3-4.500-6-4.500Z"/>',
    grid: '<path fill="currentColor" d="M3 3h8v8H3V3Zm10 0h8v8h-8V3ZM3 13h8v8H3v-8Zm10 0h8v8h-8v-8Z"/>',
    chart: '<path fill="currentColor" d="M4 20V10h4v10H4Zm6 0V4h4v16h-4Zm6 0v-7h4v7h-4Z"/>',
  };
  const svgI = (n, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICONS[n] || ICONS.box}</svg>`;

  // ---------- state ----------
  let V = null, CFG = { cloudVoice: false, examples: [] };
  let tab = 'home', open = {}, subtab = 'cash';
  let pending = null; // what is currently on the confirmation sheet
  let freshIds = new Set();

  async function api(path, body) {
    const r = await fetch('/api' + path, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'Kuch gadbad ho gayi'), { status: r.status, data: j });
    return j;
  }
  function toast(msg, ms = 2600) {
    const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg; $('#toastRoot').appendChild(el); setTimeout(() => el.remove(), ms);
  }

  // ---------- rendering ----------
  function setView(v, keepFresh) {
    const prev = new Set((V ? V.attention : []).map((a) => a.id));
    V = v;
    if (!keepFresh) freshIds = new Set(v.attention.filter((a) => !prev.has(a.id) && prev.size).map((a) => a.id));
    render();
  }
  function render() {
    if (!V) return;
    $('#shopName').textContent = V.shop.name;
    $('#shopSub').textContent = V.shop.owner;
    $('#micLabel').textContent = t('mic');
    const lb = $('#langBtn'); if (lb) lb.textContent = lang ? 'EN' : 'हिन्दी';
    const tabs = [['home', 'home'], ['customers', 'users'], ['suppliers', 'truck'], ['stock', 'grid'], ['overview', 'chart']];
    $('#tabs').innerHTML = tabs.map(([k, ic]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${svgI(ic, 24)}<span>${t(k)}</span></button>`).join('');
    const scr = $('#screen');
    scr.innerHTML = ({ home: viewHome, customers: viewCustomers, suppliers: viewSuppliers, stock: viewStock, overview: viewOverview }[tab])();
    freshIds = new Set();
  }

  function attentionCard(a) {
    const acts = (a.actions || []).map((x, i) => `<button class="btn ${i ? 'alt' : ''} sm" data-act="${esc(x.kind)}" data-id="${esc(a.id)}" data-i="${i}">${esc(x.label)}${x.kind === 'remind' || x.kind === 'order' ? '<span class="sim">copy</span>' : ''}</button>`).join('');
    return `<article class="att s${a.sev} ${freshIds.has(a.id) ? 'fresh' : ''}" data-aid="${esc(a.id)}"><div class="ic">${svgI(a.icon)}</div><div class="body"><h3>${esc(a.title)}</h3><p>${esc(a.reason)}</p>${a.extra ? `<div class="fix">${esc(a.extra)}</div>` : ''}<div class="acts">${acts}${a.kind === 'expiry' ? '' : `<button class="btn ghost sm" data-act="dismiss" data-id="${esc(a.id)}">Baad mein</button>`}</div></article>`;
  }

  function viewHome() {
    const o = V.overview; const list = V.attention;
    const top = list.slice(0, 6);
    const gapNote = V.projection.firstGap ? '' : `<div class="note">Agle 10 din ke payments ke liye gallay ka andaza theek hai.</div>`;
    return `
      <h1>Namaste, ${esc(V.shop.owner.split(' ')[0])} ji</h1>
      <p class="sub">Bolkar likhiye: <i>“Sunita Devi ko 2 atta udhaar diya”</i></p>
      <h2 style="margin-top:8px">${t('attention')} <span class="pill ${list.some((a) => a.sev >= 3) ? 'bad' : 'warn'}">${list.length}</span></h2>
      ${top.length ? top.map(attentionCard).join('') : '<div class="empty"><b>Sab theek hai.</b><br>Abhi kuch zaroori nahi.</div>'}
      ${list.length > 6 ? `<button class="btn ghost" id="moreAtt" style="width:100%">Baaki ${list.length - 6} aur dekhein</button>` : ''}
      ${gapNote}
      <h2>Ek nazar mein</h2>
      <div class="tiles">
        <div class="tile"><small>${t('today')}</small><b>${inr(o.todaySales)}</b><em>${o.todayExpenses ? 'kharcha ' + inr(o.todayExpenses) : 'abhi tak'}</em></div>
        <div class="tile"><small>${t('week')}</small><b>${inr(o.weekSales)}</b><em>pichle hafte ${inr(o.prevWeekSales)}</em></div>
        <div class="tile ${o.pendingCollections > 4000 ? 'bad' : ''}"><small>${t('collect')}</small><b>${inr(o.pendingCollections)}</b><em>${o.debtorCount} log</em></div>
        <div class="tile"><small>${t('pay')}</small><b>${inr(o.upcomingPayments)}</b><em>${o.upcomingCount} supplier</em></div>
      </div>`;
  }

  function viewCustomers() {
    const total = V.customers.reduce((s, c) => s + Math.max(0, c.balance), 0);
    return `<h1>${t('customers')}</h1><p class="sub">Total baaki ${inr(total)}. Naam par dabayein.</p>
      <div class="list">${V.customers.map((c) => {
        const st = c.status === 'overdue' ? `<span class="pill bad">${c.oldestOpenDays} din se</span>` : c.balance > 0 ? '<span class="pill warn">baaki</span>' : '<span class="pill ok">clear</span>';
        const lp = c.lastPayment ? `Aakhri payment ${c.daysSincePayment} din pehle` : 'Abhi tak koi payment nahi';
        const det = open['c' + c.id] ? `<div class="detail">
            <div class="acts" style="margin:8px 0 4px">${c.balance > 0 ? `<button class="btn sm" data-act="receive" data-cid="${esc(c.id)}">Payment mili</button><button class="btn alt sm" data-act="remind" data-cid="${esc(c.id)}">Yaad dilao<span class="sim">copy</span></button>` : ''}</div>
            ${c.timeline.slice(0, 10).map((e) => `<div class="tl"><div>${e.type === 'udhaar' ? 'Udhaar' : 'Payment'} · ${esc(e.note || '')}<div class="d">${fmtDate(e.date)}${e.mode ? ' · ' + e.mode.toUpperCase() : ''}</div></div><div style="text-align:right"><b class="${e.type === 'udhaar' ? '' : 'exp-ok'}">${e.type === 'udhaar' ? '+' : '−'}${inr(e.amount)}</b><div class="d">baaki ${inr(e.running)}</div></div></div>`).join('')}
          </div>` : '';
        return `<div class="row" data-toggle="c${esc(c.id)}"><div><div class="nm">${esc(c.name)} ${st}</div><div class="meta">${lp}</div></div><div class="amt ${c.balance > 0 ? (c.status === 'overdue' ? 'bad' : '') : 'ok'}">${inr(c.balance)}</div></div>${det}`;
      }).join('')}</div>`;
  }

  function viewSuppliers() {
    const total = V.suppliers.reduce((s, x) => s + x.pending, 0);
    return `<h1>${t('suppliers')}</h1><p class="sub">Total dena hai ${inr(total)}.</p>
      <div class="list">${V.suppliers.map((s) => {
        const nd = s.nextDue; const st = !nd ? '<span class="pill ok">sab chuka diya</span>' : nd.late ? `<span class="pill bad">${-nd.days} din late</span>` : nd.days <= 1 ? `<span class="pill bad">${nd.days === 0 ? 'aaj' : 'kal'} due</span>` : nd.days <= 3 ? `<span class="pill warn">${fmtDate(nd.date)} ko due</span>` : `<span class="pill">${fmtDate(nd.date)} ko due</span>`;
        const det = open['s' + s.id] ? `<div class="detail"><div class="meta" style="margin:8px 0">${esc(s.category)} · ${esc(s.terms)}</div>
          ${s.bills.slice(0, 6).map((b) => `<div class="tl"><div>${esc(b.items || 'Bill')}<div class="d">Bill ${fmtDate(b.date)} · ${b.paid ? 'chukaya ' + (b.paidDate ? fmtDate(b.paidDate) : '') : (b.days < 0 ? -b.days + ' din late' : 'due ' + fmtDate(b.due))}</div></div><div style="text-align:right"><b>${inr(b.amount)}</b><div class="d">${b.paid ? 'paid' : 'baaki ' + inr(b.left)}</div></div></div>`).join('')}
          ${s.pending > 0 ? `<div class="acts"><button class="btn sm" data-act="paysup" data-sid="${esc(s.id)}">Payment ho gaya</button></div>` : ''}</div>` : '';
        return `<div class="row" data-toggle="s${esc(s.id)}"><div><div class="nm">${esc(s.name)}</div><div class="meta">${st}</div></div><div class="amt ${s.pending > 0 ? '' : 'ok'}">${inr(s.pending)}</div></div>${det}`;
      }).join('')}</div>`;
  }

  function viewStock() {
    const low = V.products.filter((p) => p.low).length;
    const exp = V.products.filter((p) => p.nearestExpiry && p.nearestExpiry.days <= 4).length;
    return `<h1>${t('stock')}</h1><p class="sub">${low} kam, ${exp} jaldi expire.</p>
      <div class="list">${V.products.map((p) => {
        const ne = p.nearestExpiry;
        const ex = ne ? `<span class="${ne.days <= 1 ? 'exp-bad' : ne.days <= 4 ? 'pill warn' : 'exp-ok'}"> · ${ne.qty} ${ne.days < 0 ? 'expire ho chuka' : ne.days === 0 ? 'aaj expire' : ne.days === 1 ? 'kal expire' : ne.days + ' din mein expire'}</span>` : '';
        const cover = p.daysLeft !== null ? ` · lagbhag ${p.daysLeft} din ka` : '';
        return `<div class="row" style="cursor:default"><div><div class="nm">${esc(p.name)}</div><div class="meta">${inr(p.price)} · ${p.supplier ? esc(p.supplier) : ''}${cover}${ex}</div></div><div style="text-align:right"><div class="amt ${p.low ? 'bad' : ''}">${p.stock}</div>${p.low ? '<span class="pill bad">kam</span>' : ''}</div></div>`;
      }).join('')}</div>`;
  }

  function barChart(rows) {
    const W = 600, H = 190, pad = 26, bw = (W - pad * 2) / rows.length;
    const max = Math.max(1, ...rows.map((r) => r.cash + r.upi + r.udhaar));
    let g = ''; const colors = { cash: '#D9601A', upi: '#2F6B3F', udhaar: '#C9B37A' };
    rows.forEach((r, i) => {
      let y = H - 22; const x = pad + i * bw + 3;
      for (const k of ['cash', 'upi', 'udhaar']) { const h = (r[k] / max) * (H - 50); y -= h; g += `<rect x="${x}" y="${y.toFixed(1)}" width="${(bw - 6).toFixed(1)}" height="${Math.max(h, 0).toFixed(1)}" rx="3" fill="${colors[k]}"/>`; }
      g += `<text x="${x + (bw - 6) / 2}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#7A6B5A">${r.wd[0]}</text>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Pichle 14 din ki bikri">${g}</svg>
      <div class="legend"><span><i style="background:#D9601A"></i>Cash</span><span><i style="background:#2F6B3F"></i>UPI</span><span><i style="background:#C9B37A"></i>Udhaar</span></div>`;
  }
  function cashChart(p) {
    const W = 600, H = 190, pl = 12, pr = 12, pt = 14, pb = 26;
    const vals = p.points.map((x) => x.projected);
    const lo = Math.min(0, ...vals), hi = Math.max(1, ...vals); const span = hi - lo || 1;
    const X = (i) => pl + (i / (p.points.length - 1)) * (W - pl - pr);
    const Y = (v) => pt + (1 - (v - lo) / span) * (H - pt - pb);
    const path = p.points.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(x.projected).toFixed(1)}`).join(' ');
    const dots = p.points.map((x, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(x.projected).toFixed(1)}" r="4" fill="${x.projected < 0 ? '#B3261E' : '#D9601A'}"/>`).join('');
    const labels = p.points.map((x, i) => (i % 2 === 0 ? `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#7A6B5A">${fmtDate(x.date).split(' ')[0]}</text>` : '')).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Agle 10 din ka gallay ka andaza"><line x1="${pl}" x2="${W - pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="#B3261E" stroke-dasharray="5 4"/><path d="${path}" fill="none" stroke="#D9601A" stroke-width="3" stroke-linejoin="round"/>${dots}${labels}</svg>`;
  }
  function gapSummary(p) {
    if (!p.firstGap) return `<p><b class="exp-ok">Agle 10 din ke payments nikalne ke baad bhi gallay mein paisa bacha rahega.</b> Sabse kam andaza ${inr(Math.min(...p.points.map((x) => x.projected)))}.</p>`;
    const g = p.firstGap; const s = p.suggest;
    return `<p><b class="exp-bad">${fmtDate(g.date)} tak ${inr(g.gap)} ki kami lag sakti hai.</b></p>${s && s.picks.length ? `<div class="fix" style="background:var(--ok-soft);padding:10px;border-radius:12px">${esc(s.picks.map((x) => `${x.name} (${inr(x.amount)})`).join(' + '))} se vasooli ho jaye to ${s.covers ? 'kaam chal jayega' : inr(s.total) + ' mil jayega'}.</div>` : ''}`;
  }

  function viewOverview() {
    const o = V.overview; const p = V.projection;
    const delta = o.prevWeekSales ? Math.round(((o.weekSales - o.prevWeekSales) / o.prevWeekSales) * 100) : 0;
    return `<h1>${t('overview')}</h1>
      <div class="tiles">
        <div class="tile"><small>${t('today')}</small><b>${inr(o.todaySales)}</b></div>
        <div class="tile"><small>${t('week')}</small><b>${inr(o.weekSales)}</b><em>${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}% pichle hafte se</em></div>
        <div class="tile"><small>Is hafte ka kharcha</small><b>${inr(o.weekExpenses)}</b></div>
        <div class="tile"><small>Gallay mein (andaza)</small><b>${inr(o.cash)}</b></div>
        <div class="tile ${o.pendingCollections > 4000 ? 'bad' : ''}"><small>${t('collect')}</small><b>${inr(o.pendingCollections)}</b><em>${o.debtorCount} logon se</em></div>
        <div class="tile"><small>${t('pay')}</small><b>${inr(o.upcomingPayments)}</b><em>${o.upcomingCount} bill</em></div>
      </div>
      <h2>Paise ka agle 10 din ka andaza</h2>
      <div class="card gap-card">${gapSummary(p)}${cashChart(p)}
        <div class="note">Andaza = gallay ka paisa + roz ki bikri ka ${Math.round(p.confidence * 100)}% (cash/UPI) − roz ka kharcha − supplier ke due payments. Ye sirf aapke diye hue records par based hai.</div></div>
      <h2>Pichle 14 din ki bikri</h2>
      <div class="card">${barChart(o.chart)}<div class="note">Udhaar ki bikri total ka ${o.udhaarShare}% hai (is hafte).</div></div>
      <h2>Is hafte sabse zyada bika</h2>
      <div class="list">${o.top.map((x) => `<div class="row" style="cursor:default"><span>${esc(x.name)}</span><b>${x.qty}</b></div>`).join('')}</div>
      <h2>Haal ka kharcha</h2>
      <div class="list">${V.expenses.slice(0, 6).map((e) => `<div class="row" style="cursor:default"><span>${esc(e.note)}<div class="meta">${fmtDate(e.date)}</div></span><b>${inr(e.amount)}</b></div>`).join('')}</div>`;
  }

  // ---------- sheets ----------
  function sheet(html, onClose) {
    closeSheet();
    const root = $('#sheetRoot');
    root.innerHTML = `<div class="scrim" id="scrim"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div></div>`;
    $('#scrim').addEventListener('click', (e) => { if (e.target.id === 'scrim') closeSheet(); });
    root._onClose = onClose;
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() {
    const root = $('#sheetRoot'); if (root._onClose) { try { root._onClose(); } catch (e) { /* ignore */ } root._onClose = null; }
    root.innerHTML = ''; document.body.style.overflow = ''; stopVoice(true); pending = null; clearInterval(undoTimer);
  }

  // ---------- voice ----------
  let rec = null, recStream = null, chunks = [], recTimer = null, sr = null, voiceMode = null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function voiceSheet(prefill, autoSend) {
    const ex = CFG.examples || [];
    sheet(`<div id="vBody">
      <div class="heard"><input id="vText" type="text" inputmode="text" autocomplete="off" placeholder="Yahan bolein ya type karein…" value="${esc(prefill || '')}" aria-label="Aapne kya kaha"><button class="btn" id="vGo">Bhejo</button></div>
      <div class="live" id="vLive"></div>
      <div id="vOut"></div>
      <div id="vSay"><div class="note" style="margin-top:12px">Mic nahi chal raha? Neeche se koi bhi dabayein:</div><div class="say">${ex.map((e) => `<button data-say="${esc(e)}">${esc(e)}</button>`).join('')}</div></div>
    </div>`);
    $('#vGo').onclick = () => send($('#vText').value);
    $('#vText').addEventListener('keydown', (e) => { if (e.key === 'Enter') send($('#vText').value); });
    document.querySelectorAll('[data-say]').forEach((b) => (b.onclick = () => { $('#vText').value = b.dataset.say; send(b.dataset.say); }));
    if (autoSend && prefill) send(prefill);
  }

  function setLive(msg) { const el = $('#vLive'); if (el) el.textContent = msg || ''; }
  function micState(on) { $('#mic').classList.toggle('rec', on); $('#micLabel').textContent = on ? t('listening') : t('mic'); }

  async function startVoice() {
    if (!$('#vText')) voiceSheet('');
    stopVoice(true);
    if (CFG.cloudVoice && navigator.mediaDevices && window.MediaRecorder) { if (await startCloud()) return; }
    if (SR) { startBrowser(); return; }
    setLive('Is browser mein awaaz nahi chalti. Type karein ya neeche se koi line dabayein.');
    const i = $('#vText'); if (i) i.focus();
  }
  async function startCloud() {
    try {
      recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = []; const mt = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m));
      rec = new MediaRecorder(recStream, mt ? { mimeType: mt } : undefined);
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = async () => {
        micState(false); const type = rec.mimeType || 'audio/webm'; recStream.getTracks().forEach((x) => x.stop());
        const blob = new Blob(chunks, { type }); chunks = [];
        if (!blob.size || voiceMode === 'cancelled') return;
        setLive('Samajh raha hoon…');
        try {
          const r = await fetch('/api/transcribe', { method: 'POST', headers: { 'Content-Type': type }, body: blob });
          const j = await r.json();
          if (!r.ok) throw Object.assign(new Error(j.error), { data: j });
          if (!j.transcript) { setLive('Kuch sunai nahi diya. Dobara dabayein.'); return; }
          $('#vText').value = j.transcript; send(j.transcript);
        } catch (e) {
          if (SR) { setLive('Cloud voice nahi chali, browser wali try kar raha hoon…'); startBrowser(); } else setLive(e.message || 'Voice nahi chali. Type karein.');
        }
      };
      voiceMode = 'cloud'; rec.start(); micState(true); setLive('Boliye… (khatam hone par mic dobara dabayein)');
      recTimer = setTimeout(() => { if (rec && rec.state === 'recording') rec.stop(); }, 14000);
      return true;
    } catch (e) {
      setLive(e && e.name === 'NotAllowedError' ? 'Mic ki ijazat nahi mili. Browser settings mein allow karein, ya type karein.' : '');
      return false;
    }
  }
  function startBrowser() {
    try {
      sr = new SR(); sr.lang = 'hi-IN'; sr.interimResults = true; sr.continuous = false; sr.maxAlternatives = 1;
      let finalText = '';
      sr.onstart = () => { voiceMode = 'browser'; micState(true); setLive('Boliye…'); };
      sr.onresult = (e) => { let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript; } const txt = (finalText + interim).trim(); const inp = $('#vText'); if (inp) inp.value = txt; setLive(txt ? '“' + txt + '”' : 'Boliye…'); };
      sr.onerror = (e) => { micState(false); setLive(e.error === 'not-allowed' ? 'Mic ki ijazat nahi mili. Browser settings mein allow karein, ya type karein.' : e.error === 'no-speech' ? 'Kuch sunai nahi diya. Dobara dabayein.' : 'Voice nahi chali. Type karein.'); };
      sr.onend = () => { micState(false); const txt = finalText.trim() || ($('#vText') ? $('#vText').value.trim() : ''); sr = null; if (txt && voiceMode === 'browser') send(txt); };
      sr.start();
    } catch (e) { micState(false); setLive('Voice shuru nahi hui. Type karein.'); }
  }
  function stopVoice(cancel) {
    clearTimeout(recTimer);
    if (cancel) voiceMode = 'cancelled';
    try { if (rec && rec.state === 'recording') rec.stop(); } catch (e) { /* ignore */ }
    try { if (sr) { sr.onend = null; sr.abort(); } } catch (e) { /* ignore */ }
    sr = null; if (recStream) recStream.getTracks().forEach((x) => x.stop()); micState(false);
  }
  function micTap() {
    if ($('#mic').classList.contains('rec')) { // second tap = done speaking
      if (voiceMode === 'cloud' && rec && rec.state === 'recording') { voiceMode = 'cloud'; rec.stop(); return; }
      if (voiceMode === 'browser' && sr) { sr.stop(); return; }
      stopVoice(true); return;
    }
    voiceMode = null; startVoice();
  }

  // ---------- understanding what was said ----------
  async function send(text, extra) {
    text = String(text || '').trim(); if (!text) return;
    stopVoice(false); voiceMode = null;
    const out = $('#vOut'); const say = $('#vSay'); if (say) say.style.display = 'none';
    setLive('Samajh raha hoon…');
    const payload = { text, ...(extra || {}) };
    if (!payload.pending && pending && pending.actions && pending.actions.length) {
      payload.pending = pending.actions;
    }
    try {
      const r = await api('/command', payload);
      setLive(''); showResult(r, text, extra);
    } catch (e) { setLive(''); if (out) out.innerHTML = `<div class="warn">${esc(e.message)}</div>`; }
  }

  function showResult(r, text, extra) {
    const out = $('#vOut'); if (!out) return;
    if (r.kind === 'actions') {
      pending = { actions: r.cards.map((c) => c.action), cards: r.cards, heard: r.heard || text, editing: null };
      renderCards(r.notes);
    } else if (r.kind === 'answer') {
      const a = r.answer; const canSpeak = 'speechSynthesis' in window;
      out.innerHTML = `<div class="answer"><h3 style="margin:0 0 4px">${esc(a.title)}</h3><ul>${a.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>${canSpeak ? '<button class="btn alt sm" id="speak">🔊 Sunao</button>' : ''}</div>
        <div class="bar"><button class="btn ghost" id="again">Aur kuch poochein</button><button class="btn" id="closeX">Theek hai</button></div>`;
      if (canSpeak) $('#speak').onclick = () => speak(a.speak);
      $('#again').onclick = () => { out.innerHTML = ''; $('#vText').value = ''; $('#vText').focus(); const s = $('#vSay'); if (s) s.style.display = ''; startVoice(); };
      $('#closeX').onclick = closeSheet;
    } else if (r.kind === 'ask') {
      const a = r.ask;
      out.innerHTML = `<div class="answer"><h3 style="margin:0 0 8px">${esc(a.question)}</h3>${a.options.length ? a.options.map((o, i) => `<button class="btn alt" style="width:100%;margin:5px 0;text-align:left" data-opt="${i}">${esc(o.label)}</button>`).join('') : `<ul>${(a.examples || []).map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`}</div>`;
      a.options.forEach((o, i) => { out.querySelector(`[data-opt="${i}"]`).onclick = () => { const resolve = { ...(extra && extra.resolve || {}), [o.resolve.key]: o.resolve.id }; $('#vOut').innerHTML = ''; send(text, { resolve }); }; });
    } else {
      out.innerHTML = `<div class="answer"><b>${esc(r.message || 'Samajh nahi aaya.')}</b><ul>${(r.examples || []).map((e) => `<li><a href="#" data-say="${esc(e)}">${esc(e)}</a></li>`).join('')}</ul></div>`;
      out.querySelectorAll('[data-say]').forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); $('#vText').value = a.dataset.say; send(a.dataset.say); }));
    }
  }

  function speak(txt) {
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(txt); u.lang = 'hi-IN'; const v = speechSynthesis.getVoices().find((x) => /hi[-_]IN/i.test(x.lang)); if (v) u.voice = v; u.rate = 0.95; speechSynthesis.speak(u); } catch (e) { toast('Is browser mein bolkar sunana nahi chalta.'); }
  }

  // ---------- confirmation cards ----------
  function renderCards(notes) {
    const out = $('#vOut'); const { cards, editing } = pending;
    const bad = cards.some((c) => c.card.missing.length);
    out.innerHTML = `<h2 style="margin:12px 0 0">${cards.length > 1 ? `${cards.length} cheezein samjhi. Sahi hai?` : 'Sahi hai?'}</h2>
      ${(notes || []).map((n) => `<div class="note">${esc(n)}</div>`).join('')}
      ${cards.map((c, i) => cardHtml(c, i, editing === i)).join('')}
      <div class="bar"><button class="btn ghost" id="cancel">Cancel</button><button class="btn ok" id="confirm" ${bad ? 'disabled' : ''}>${cards.length > 1 ? 'Sab sahi hai' : 'Sahi hai'}</button></div>
      ${bad ? '<div class="note" style="text-align:center">Amount likhna baaki hai. Badlein dabayein, ya bolein: “nahi, 600 tha”.</div>' : ''}`;
    $('#cancel').onclick = closeSheet; $('#confirm').onclick = confirmAll;
    out.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => { pending.editing = pending.editing === Number(b.dataset.edit) ? null : Number(b.dataset.edit); renderCards(); }));
    out.querySelectorAll('[data-drop]').forEach((b) => (b.onclick = () => { const i = Number(b.dataset.drop); pending.cards.splice(i, 1); pending.actions.splice(i, 1); pending.editing = null; if (!pending.cards.length) closeSheet(); else renderCards(); }));
    out.querySelectorAll('[data-apply]').forEach((b) => (b.onclick = () => applyEdit(Number(b.dataset.apply))));
  }
  function cardHtml(c, i, editing) {
    const k = c.card;
    return `<div class="acard"><h3>${esc(k.title)}</h3><div class="big">${esc(k.text)}</div>
      <div class="kv">${k.rows.map((r) => `<span>${esc(r[0])}</span><span>${esc(r[1])}</span>`).join('')}</div>
      ${k.warnings.map((w) => `<div class="warn">${esc(w)}</div>`).join('')}
      ${editing ? editForm(c, i) : ''}
      <div class="acts"><button class="btn alt sm" data-edit="${i}">${editing ? 'Band karein' : 'Badlein'}</button>${pending.cards.length > 1 ? `<button class="btn ghost sm" data-drop="${i}">Hatao</button>` : ''}</div></div>`;
  }
  function editForm(c, i) {
    const a = c.action; const dict = V.dictionary; const f = [];
    if (['udhaar', 'payment'].includes(a.type)) f.push(`<label>Customer<select data-f="customerId">${a.newCustomerName && !a.customerId ? `<option value="" selected>${esc(a.newCustomerName)} (naya)</option>` : ''}${dict.customers.map((x) => `<option value="${x.id}" ${x.id === a.customerId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`);
    if (['purchase', 'supplier_payment'].includes(a.type)) f.push(`<label>Supplier<select data-f="supplierId">${dict.suppliers.map((x) => `<option value="${x.id}" ${x.id === a.supplierId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`);
    (a.items || []).forEach((it, j) => f.push(`<label>${esc(it.name)} (matra)<input type="number" inputmode="decimal" min="0" step="any" data-f="qty${j}" value="${it.qty}"></label>`));
    f.push(`<label>Amount (₹)<input type="number" inputmode="numeric" min="0" data-f="amount" value="${a.amount || ''}" placeholder="${a.items && a.items.length ? 'khali = saaman ka rate se' : ''}"></label>`);
    if (a.type === 'payment') f.push(`<label>Kaise mile<select data-f="mode"><option value="cash" ${a.mode !== 'upi' ? 'selected' : ''}>Cash</option><option value="upi" ${a.mode === 'upi' ? 'selected' : ''}>UPI</option></select></label>`);
    if (a.type === 'sale') f.push(`<label>Kaise mile<select data-f="mode">${['cash', 'upi', 'udhaar'].map((m) => `<option value="${m}" ${a.mode === m ? 'selected' : ''}>${m === 'upi' ? 'UPI' : m[0].toUpperCase() + m.slice(1)}</option>`).join('')}</select></label>`);
    if (a.type === 'purchase') f.push(`<label>Payment kab karni hai<input type="date" data-f="due" value="${a.due || ''}"></label>`);
    return `<div class="editgrid" data-form="${i}">${f.join('')}<button class="btn sm" data-apply="${i}">Ye rakhein</button></div>`;
  }
  async function applyEdit(i) {
    const form = document.querySelector(`[data-form="${i}"]`); const a = { ...pending.actions[i], items: (pending.actions[i].items || []).map((x) => ({ ...x })) };
    form.querySelectorAll('[data-f]').forEach((el) => {
      const k = el.dataset.f; const v = el.value;
      if (k.startsWith('qty')) { a.items[Number(k.slice(3))].qty = Number(v) || 0; a.items[Number(k.slice(3))].assumed = false; a.items[Number(k.slice(3))].cartons = null; }
      else if (k === 'amount') a.amount = v ? Number(v) : null;
      else if (k === 'customerId') { if (v) { a.customerId = v; delete a.newCustomerName; } }
      else if (k === 'due') { if (v) { a.due = v; a.dueAssumed = false; } }
      else a[k] = v;
    });
    if (!form.querySelector('[data-f="amount"]').value && a.items.length) a.amount = null;
    try { const d = await api('/describe', { action: a }); pending.cards[i] = d; pending.actions[i] = d.action; pending.editing = null; renderCards(); } catch (e) { toast(e.message); }
  }

  let undoTimer = null;
  async function confirmAll() {
    const btn = $('#confirm'); btn.disabled = true;
    try {
      const r = await api('/confirm', { actions: pending.actions, heard: pending.heard });
      pending = null; const prevIds = new Set(V.attention.map((a) => a.id));
      V = r.view; freshIds = new Set(V.attention.filter((a) => !prevIds.has(a.id)).map((a) => a.id)); render();
      const goneN = r.goneCount;
      const out = $('#vOut');
      out.innerHTML = `<div class="done undo"><b>✓ Likh diya.</b><ul>${r.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
        ${r.warn.map((w) => `<div class="warn">${esc(w)}</div>`).join('')}
        ${r.fresh.length ? `<div class="note" style="color:#7a3a00">Naya dhyan dene layak: ${esc(r.fresh.map((f) => f.title).join(' · '))}</div>` : ''}
        ${goneN ? `<div class="note">${goneN} kaam ab list se hat gaya.</div>` : ''}
        <div class="acts"><button class="btn ghost sm" id="undoBtn">Undo (<span id="uSec">10</span>)</button><button class="btn sm" id="doneBtn">Theek hai</button></div></div>`;
      $('#doneBtn').onclick = closeSheet;
      let sec = 10; clearInterval(undoTimer);
      undoTimer = setInterval(() => { sec--; const el = $('#uSec'); if (!el || sec <= 0) { clearInterval(undoTimer); const u = $('#undoBtn'); if (u) u.remove(); return; } el.textContent = sec; }, 1000);
      $('#undoBtn').onclick = async () => { clearInterval(undoTimer); try { const u = await api('/undo', { logId: r.logId }); V = u.view; render(); closeSheet(); toast('Undo ho gaya.'); } catch (e) { toast(e.message); } };
      const bt = $('#vText'); if (bt) bt.value = '';
    } catch (e) { btn.disabled = false; toast(e.message, 3500); }
  }

  // ---------- attention actions ----------
  function showMessage(title, msg, note, phone) {
    const waPhone = phone ? String(phone).replace(/\D/g, '') : '';
    const waBtn = waPhone ? `<a class="btn alt" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none;padding:12px 14px;white-space:nowrap" href="https://wa.me/91${waPhone}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a>` : '';
    sheet(`<h2 style="margin-top:4px">${esc(title)}</h2><div class="msg" id="msgBox">${esc(msg)}</div><div class="note">${esc(note)}</div>
      <div class="bar"><button class="btn ghost" id="mClose">Band karein</button>${waBtn}<button class="btn" id="mCopy">Copy karein</button></div>`);
    $('#mClose').onclick = closeSheet;
    $('#mCopy').onclick = async () => { try { await navigator.clipboard.writeText(msg); toast('Copy ho gaya.'); } catch (e) { const r = document.createRange(); r.selectNodeContents($('#msgBox')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('Select ho gaya, copy kar lein.'); } };
  }
  async function remind(customerId) {
    try { const r = await api('/remind', { customerId }); showMessage('Yaad dilane ka message', r.message, 'Ye sirf copy hota hai ya WhatsApp kholta hai. Medhro koi message apne aap nahi bhejta.', r.phone); } catch (e) { toast(e.message); }
  }
  function orderMsg(productId) {
    const p = V.products.find((x) => x.id === productId); if (!p) return;
    const qty = Math.max(p.reorder * 2 - p.stock, 6);
    const sup = V.suppliers.find((s) => s.name === p.supplier || s.id === p.supplier);
    const phone = sup ? sup.phone : '';
    showMessage('Order ka message', `Namaste ${p.supplier || ''} ji, ${V.shop.name} ke liye ${p.name} ${qty} chahiye. Kab tak bhej sakte hain? Dhanyavaad.`, 'Ye sirf copy hota hai ya WhatsApp kholta hai. Medhro order apne aap nahi bhejta.', phone);
  }

  async function attAction(btn) {
    const act = btn.dataset.act; const id = btn.dataset.id; const item = V.attention.find((a) => a.id === id);
    const payload = item && item.actions[Number(btn.dataset.i)] ? item.actions[Number(btn.dataset.i)].payload : {};
    if (act === 'dismiss') { const el = btn.closest('.att'); if (el) el.classList.add('out'); const r = await api('/dismiss', { id }); setTimeout(() => { V = r.view; render(); }, 280); return; }
    if (act === 'remind') return remind(payload.customerId || btn.dataset.cid);
    if (act === 'order') return orderMsg(payload.productId);
    if (act === 'receive') { const c = V.customers.find((x) => x.id === (payload.customerId || btn.dataset.cid)); if (!c) return; voiceSheet(`${c.name} ne ${c.balance} diye`, true); return; }
    if (act === 'pay') { const s = V.suppliers.find((x) => x.id === payload.supplierId); voiceSheet(`${s.name} ko ${payload.amount} diye`, true); return; }
    if (act === 'paysup') { const s = V.suppliers.find((x) => x.id === btn.dataset.sid); voiceSheet(`${s.name} ko ${s.nextDue ? s.nextDue.amount : s.pending} diye`, true); return; }
    if (act === 'collect') {
      const picks = (payload || []).map((cid) => V.customers.find((c) => c.id === cid)).filter(Boolean);
      sheet(`<h2 style="margin-top:4px">Vasooli list</h2><p class="sub">Inse paisa aa jaye to kami poori ho sakti hai.</p>${picks.map((c) => `<div class="card"><div class="nm"><b>${esc(c.name)}</b> <span class="amt">${inr(c.balance)}</span></div><div class="meta">${c.oldestOpenDays} din purana udhaar</div><div class="acts"><button class="btn alt sm" data-rm="${esc(c.id)}">Yaad dilao<span class="sim">copy</span></button><button class="btn sm" data-rc="${esc(c.id)}">Payment mili</button></div></div>`).join('')}<div class="bar"><button class="btn ghost" id="mClose">Band karein</button></div>`);
      $('#mClose').onclick = closeSheet;
      document.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => remind(b.dataset.rm)));
      document.querySelectorAll('[data-rc]').forEach((b) => (b.onclick = () => { const c = V.customers.find((x) => x.id === b.dataset.rc); voiceSheet(`${c.name} ne ${c.balance} diye`, true); }));
    }
  }

  function menu() {
    sheet(`<h2 style="margin-top:4px">Menu</h2><div class="list menu">
      <button class="item" id="mBrief">Aaj ka briefing sunao</button>
      <button class="item" id="mAbout">Kya asli hai, kya nakli?</button>
      <button class="item" id="mReset">Demo data wapas shuru karein</button></div>
      <div class="note">${CFG.cloudVoice ? 'Cloud voice: chalu' : 'Cloud voice: key not set (browser ki awaaz ya typing chalegi)'}</div>`);
    $('#mBrief').onclick = () => { voiceSheet('Aaj mujhe kis cheez ka dhyan rakhna hai', true); };
    $('#mReset').onclick = async () => { try { const r = await api('/reset', {}); V = r.view; render(); closeSheet(); toast('Demo data wapas aa gaya.'); } catch (e) { toast(e.message); } };
    $('#mAbout').onclick = () => sheet(`<h2 style="margin-top:4px">Asli aur nakli</h2><div class="answer"><b>Asli:</b><ul><li>Aapki bat samajhna, confirm karwana, aur records badalna</li><li>Udhaar, payment, maal aana, bikri, kharcha: sab ka hisaab aur stock apne aap badalta hai</li><li>Dhyan dene wali list aur paise ka andaza har entry ke baad dobara banta hai</li><li>Undo</li></ul><b>Nakli (demo):</b><ul><li>Yaad dilao / Order sirf message copy karta hai, kuch bhejta nahi</li><li>UPI sirf likha jata hai, paisa nahi jata</li><li>Ye ek demo dukaan hai. Billing, GST, bank se koi jod nahi</li></ul><div class="note">Data aapke is session ka apna hai. Doosre visitors ko nahi dikhta.</div></div><div class="bar"><button class="btn" id="mClose">Theek hai</button></div>`) || ($('#mClose').onclick = closeSheet);
  }

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const tb = e.target.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; render(); window.scrollTo(0, 0); return; }
    const tg = e.target.closest('[data-toggle]'); if (tg && !e.target.closest('button')) { const k = tg.dataset.toggle; open[k] = !open[k]; render(); return; }
    const ab = e.target.closest('[data-act]'); if (ab && !ab.closest('#sheetRoot .acard')) { attAction(ab).catch((er) => toast(er.message)); return; }
    if (e.target.id === 'moreAtt') { sheet(`<h2 style="margin-top:4px">${t('attention')}</h2>${V.attention.map(attentionCard).join('')}<div class="bar"><button class="btn" id="mClose">Band karein</button></div>`); $('#mClose').onclick = closeSheet; return; }
  });
  $('#mic').addEventListener('click', micTap);
  $('#langBtn').addEventListener('click', () => { lang = lang ? 0 : 1; try { localStorage.setItem('lang', String(lang)); } catch (e) { /* ignore */ } render(); });
  $('#menuBtn').addEventListener('click', menu);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

  async function boot() {
    try { CFG = await api('/config'); } catch (e) { /* use defaults */ }
    try { setView(await api('/state'), true); } catch (e) { $('#screen').innerHTML = `<div class="card"><b>Server se connect nahi ho paya.</b><p>Page dobara kholein.</p></div>`; }
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { /* optional */ });
    if ('speechSynthesis' in window) speechSynthesis.getVoices();
  }
  boot();
})();
