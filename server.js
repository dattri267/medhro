'use strict';
// Medhro server. Plain Node, no npm packages. Starts and works with no keys and no .env file.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const T = require('./lib/text');
const E = require('./lib/engine');
const P = require('./lib/parser');
const store = require('./lib/store');

const PORT = Number(process.env.PORT) || 3000;
const SARVAM_KEY = (process.env.SARVAM_API_KEY || '').trim();
const STT_MODEL = process.env.SARVAM_STT_MODEL || 'saaras:v4';
const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

// ---------- tiny helpers ----------
const parseCookies = (h) => Object.fromEntries(String(h || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
const hits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now(); const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) { hits.set(key, arr); return true; }
  arr.push(now); hits.set(key, arr); return false;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some((t) => now - t < 600000)) hits.delete(k); }, 300000).unref();

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > limit) { reject(Object.assign(new Error('too big'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req) {
  const b = await readBody(req, 64 * 1024);
  try { return b.length ? JSON.parse(b.toString('utf8')) : {}; } catch (e) { throw Object.assign(new Error('Invalid data'), { status: 400 }); }
}
const msg = (lang, en, hi) => (T.normLang(lang) === 'hi' ? hi : en);
function reqLang(req, url, body) {
  return T.normLang((body && body.lang) || url.searchParams.get('lang') || req.headers['x-lang']);
}
function send(res, code, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

function session(req, res) {
  const ck = parseCookies(req.headers.cookie);
  let sid = /^[a-f0-9]{32}$/.test(ck.mid || '') ? ck.mid : null;
  let isNew = false;
  if (!sid) { sid = crypto.randomBytes(16).toString('hex'); isNew = true; }
  const headers = isNew ? { 'Set-Cookie': `mid=${sid}; Path=/; Max-Age=1209600; HttpOnly; SameSite=Lax` } : {};
  return { sid, s: store.get(sid), headers };
}

// ---------- shaping data for the screens ----------
function view(state, today, lang = 'en') {
  const l = T.normLang(lang);
  return {
    today, lang: l, shop: state.shop,
    attention: E.attention(state, today, l),
    overview: E.overview(state, today, l),
    projection: E.projection(state, today, 10),
    customers: state.customers.map((c) => E.customerView(c, today)).sort((a, b) => b.balance - a.balance),
    suppliers: state.suppliers.map((s) => E.supplierView(s, today)).sort((a, b) => b.pending - a.pending),
    products: state.products.map((p) => E.productView(p, state, today)).sort((a, b) => (Number(b.low) - Number(a.low)) || a.name.localeCompare(b.name)),
    expenses: state.expenses.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12),
    log: state.log.slice(0, 8),
    dictionary: { products: state.products.map((p) => ({ id: p.id, name: p.name, price: p.price })), customers: state.customers.map((c) => ({ id: c.id, name: c.name })), suppliers: state.suppliers.map((s) => ({ id: s.id, name: s.name })) },
  };
}

// ---------- routes ----------
async function api(req, res, url) {
  const { sid, s, headers } = session(req, res);
  const today = T.todayIST();
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const out = (code, obj) => send(res, code, obj, headers);
  const urlLang = reqLang(req, url);

  if (req.method === 'GET' && url.pathname === '/api/health') return out(200, { ok: true, sessions: store.count() });
  if (req.method === 'GET' && url.pathname === '/api/config') {
    return out(200, { cloudVoice: !!SARVAM_KEY, cloudVoiceModel: SARVAM_KEY ? STT_MODEL : null, examples: P.examplesFor(urlLang), examplesByLang: { en: P.EXAMPLES_EN, hi: P.EXAMPLES_HI }, lang: urlLang, today });
  }
  if (req.method === 'GET' && url.pathname === '/api/state') return out(200, view(s.state, today, urlLang));

  if (req.method === 'POST' && url.pathname === '/api/command') {
    const body = await readJson(req);
    const l = reqLang(req, url, body);
    if (limited('cmd:' + sid, 90, 60000)) return out(429, { error: msg(l, 'Too many requests. Please wait a moment and try again.', 'बहुत तेज़ अनुरोध। कृपया थोड़ी देर बाद प्रयास करें।') });
    const r = P.parse(s.state, body.text, { today, resolve: body.resolve || null, pending: body.pending || null, lang: l });
    return out(200, r);
  }

  if (req.method === 'POST' && url.pathname === '/api/describe') {
    const body = await readJson(req);
    const l = reqLang(req, url, body);
    if (!body.action || typeof body.action !== 'object') return out(400, { error: msg(l, 'Invalid data', 'अमान्य डेटा') });
    return out(200, P.describe(s.state, body.action, today, l));
  }

  if (req.method === 'POST' && url.pathname === '/api/confirm') {
    const body = await readJson(req);
    const l = reqLang(req, url, body);
    const actions = Array.isArray(body.actions) ? body.actions.slice(0, 5) : [];
    if (!actions.length) return out(400, { error: msg(l, 'Nothing to confirm.', 'पुष्टि करने के लिए कुछ नहीं है।') });
    // re-describe on the server so a card the person edited is validated the same way as one the parser made
    const clean = actions.map((a) => P.describe(s.state, a, today, l).action);
    for (const a of clean) {
      if ((a.type === 'udhaar' || a.type === 'payment') && !a.customerId && !a.newCustomerName) return out(400, { error: msg(l, 'Please select a customer.', 'कृपया ग्राहक चुनें।') });
      if (['purchase', 'supplier_payment'].includes(a.type) && !a.supplierId) return out(400, { error: msg(l, 'Please select a supplier.', 'कृपया सप्लायर चुनें।') });
      if (!(Number(a.amount) > 0)) return out(400, { error: msg(l, 'Amount is required.', 'राशि लिखना ज़रूरी है।') });
      if (a.amount > 5000000) return out(400, { error: msg(l, 'Amount is too large.', 'राशि बहुत बड़ी है।') });
    }
    const snapshotJson = JSON.stringify(s.state);
    try {
      const r = E.applyActions(s.state, clean, today, String(body.heard || '').slice(0, 300), l);
      s.undo.push({ logId: r.logId, json: snapshotJson, ts: Date.now() }); if (s.undo.length > 5) s.undo.shift();
      store.saveSoon();
      return out(200, { ok: true, ...r, view: view(s.state, today, l) });
    } catch (e) {
      s.state = JSON.parse(snapshotJson);
      return out(400, { error: e.message || msg(l, 'Could not save.', 'सेव नहीं हो पाया।') });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/undo') {
    const body = await readJson(req);
    const l = reqLang(req, url, body);
    const ok = store.undo(s, body.logId);
    return out(ok ? 200 : 409, ok ? { ok: true, view: view(s.state, today, l) } : { error: msg(l, 'Undo is no longer available.', 'अब पूर्ववत नहीं किया जा सकता।') });
  }

  if (req.method === 'POST' && url.pathname === '/api/dismiss') {
    const body = await readJson(req);
    const l = reqLang(req, url, body);
    if (typeof body.id === 'string' && body.id.length < 80) { s.state.dismissed[body.id] = today; store.saveSoon(); }
    return out(200, { ok: true, view: view(s.state, today, l) });
  }

  if (req.method === 'POST' && url.pathname === '/api/reset') {
    const body = await readJson(req);
    const l = reqLang(req, url, body);
    if (limited('reset:' + sid, 20, 60000)) return out(429, { error: msg(l, 'Please wait a moment and try again.', 'कृपया थोड़ी देर बाद प्रयास करें।') });
    const fresh = store.reset(sid);
    return out(200, { ok: true, view: view(fresh.state, today, l) });
  }

  if (req.method === 'POST' && url.pathname === '/api/remind') {
    const body = await readJson(req);
    const l = reqLang(req, url, body);
    const c = s.state.customers.find((x) => x.id === body.customerId);
    if (!c) return out(404, { error: msg(l, 'Customer not found.', 'ग्राहक नहीं मिला।') });
    const v = E.customerView(c, today);
    const shop = s.state.shop.name;
    const owner = (s.state.shop.owner || 'Mukesh').split(' ')[0];
    const message = l === 'hi'
      ? `नमस्ते ${c.name} जी, ${shop} से ${owner} बोल रहा हूँ। आपका ${T.inr(v.balance)} हमारे यहाँ बाकी है। जब सुविधा हो तब दुकान पर आकर या UPI से भेज दीजिए। धन्यवाद 🙏`
      : `Hello ${c.name}, this is ${owner} from ${shop}. Your balance of ${T.inr(v.balance)} is pending. Please settle it at the shop or via UPI whenever convenient. Thank you 🙏`;
    return out(200, { message, phone: c.phone });
  }

  // Optional cloud speech-to-text. Without a key this answers "key not set" and the browser's own recognizer is used.
  if (req.method === 'POST' && url.pathname === '/api/transcribe') {
    if (!SARVAM_KEY) return out(503, { error: 'key not set', keyNotSet: true });
    if (limited('stt:' + sid, 25, 600000) || limited('stt-ip:' + ip, 60, 600000)) {
      return out(429, { error: msg(urlLang, 'Voice limit reached. Please try again later or type.', 'वॉइस सीमा पूरी हो गई। कृपया थोड़ी देर बाद प्रयास करें या टाइप करें।') });
    }
    const ct = String(req.headers['content-type'] || 'audio/webm').split(';')[0];
    if (!/^audio\/|^video\/webm$/.test(ct)) return out(400, { error: msg(urlLang, 'Audio is required.', 'ऑडियो आवश्यक है।') });
    const audio = await readBody(req, 2 * 1024 * 1024);
    if (audio.length < 800) return out(400, { error: msg(urlLang, 'Recording was too short.', 'आवाज़ बहुत छोटी थी।') });
    try {
      const form = new FormData();
      form.append('file', new Blob([audio], { type: ct }), ct.includes('mp4') ? 'v.m4a' : ct.includes('ogg') ? 'v.ogg' : 'v.webm');
      form.append('model', STT_MODEL);
      form.append('mode', 'transcribe');
      form.append('language_code', urlLang === 'hi' ? 'hi-IN' : 'en-IN');
      const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 20000);
      const r = await fetch('https://api.sarvam.ai/speech-to-text', { method: 'POST', headers: { 'api-subscription-key': SARVAM_KEY }, body: form, signal: ac.signal });
      clearTimeout(to);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        console.warn('[stt] provider error', r.status, JSON.stringify(j).slice(0, 200));
        return out(502, { error: msg(urlLang, 'Voice service is unavailable right now. Use browser voice or type.', 'वॉइस सेवा अभी उपलब्ध नहीं है। ब्राउज़र वॉइस का उपयोग करें या टाइप करें।'), fallback: true });
      }
      return out(200, { transcript: String(j.transcript || '').trim(), language: j.language_code || null });
    } catch (e) {
      console.warn('[stt] failed', e.message);
      return out(502, { error: msg(urlLang, 'Could not connect to voice service. Use browser voice or type.', 'वॉइस सेवा से कनेक्ट नहीं हो पाया। ब्राउज़र वॉइस का उपयोग करें या टाइप करें।'), fallback: true });
    }
  }
  return out(404, { error: 'Not found' });
}

// ---------- static files ----------
function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC + path.sep) && file !== PUBLIC) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) {
      // single page app: unknown paths without an extension get the main screen
      if (!path.extname(p)) return fs.readFile(path.join(PUBLIC, 'index.html'), (e2, d2) => { if (e2) { res.writeHead(500); return res.end('Missing index.html'); } res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' }); res.end(d2); });
      res.writeHead(404); return res.end('Not found');
    }
    const ext = path.extname(file);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' || p === '/sw.js' ? 'no-cache' : 'public, max-age=3600' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Permissions-Policy', 'microphone=(self)');
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    return serveStatic(req, res, url);
  } catch (e) {
    const code = e.status || 500;
    const l = reqLang(req, new URL(req.url, 'http://localhost'));
    if (code === 500) console.error('[server]', e);
    if (!res.headersSent) send(res, code, { error: code === 500 ? msg(l, 'Something went wrong.', 'कुछ गड़बड़ हो गई।') : e.message });
  }
});

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Medhro running on http://localhost:${PORT}`);
    console.log(SARVAM_KEY ? `Cloud voice: on (${STT_MODEL})` : 'Cloud voice: key not set (browser voice and typing still work)');
  });
}
module.exports = { server, view };
