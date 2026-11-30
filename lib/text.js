'use strict';
// Text helpers for Hindi and English: Devanagari -> Roman, spelling normalisation,
// Hindi and English number words, and simple date phrases.

const CONS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h', 'ळ': 'l',
};
const NUKTA = { 'ड': 'r', 'ढ': 'rh', 'फ': 'f', 'ज': 'z', 'क': 'k', 'ख': 'kh', 'ग': 'g' };
const MATRA = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ॅ': 'e', 'ॉ': 'o',
};
const INDEP = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ii', 'उ': 'u', 'ऊ': 'uu', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o',
};
const DIGITS = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };

const isDev = (c) => c >= 'ऀ' && c <= 'ॿ';

function translit(str) {
  if (!/[ऀ-ॿ]/.test(str)) return str;
  const chars = Array.from(str);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (CONS[c]) {
      let r = CONS[c];
      let j = i + 1;
      if (chars[j] === '़') { r = NUKTA[c] || r; j++; }
      const nx = chars[j];
      if (nx && MATRA[nx]) { out += r + MATRA[nx]; i = j; }
      else if (nx === '्') { out += r; i = j; }
      else {
        // inherent 'a' is dropped at the end of a word
        const atEnd = !nx || !isDev(nx) || nx === 'ं' || nx === 'ँ' || nx === 'ः';
        out += atEnd && !(nx === 'ं' || nx === 'ँ') ? r : r + 'a';
        i = j - 1;
      }
    } else if (INDEP[c]) out += INDEP[c];
    else if (c === 'ं' || c === 'ँ') out += 'n';
    else if (c === 'ः' || c === '़' || c === '्') { /* skip */ }
    else if (DIGITS[c]) out += DIGITS[c];
    else if (c === '।') out += ' ';
    else out += c;
  }
  return out;
}

// Spelling-insensitive form of one word: "Aashirvaad"/"आशीर्वाद"/"ashirwad" all collapse together.
function normWord(w) {
  if (/^[0-9.]+$/.test(w)) return w;
  let s = w.toLowerCase();
  s = s.replace(/ck/g, 'k').replace(/w/g, 'v').replace(/z/g, 'j').replace(/q/g, 'k').replace(/x/g, 'ks');
  s = s.replace(/aa+/g, 'a').replace(/ee+/g, 'i').replace(/ii+/g, 'i').replace(/oo+/g, 'u').replace(/uu+/g, 'u');
  s = s.replace(/h/g, '');
  s = s.replace(/(.)\1+/g, '$1');
  return s;
}

// Returns an array of normalised tokens. Keeps `raw` (Romanized), `n` (normalised), and `orig` (original script word).
function tokenize(text) {
  let src = String(text || '')
    .replace(/[०-९]/g, (d) => DIGITS[d] || d)
    .replace(/₹/g, ' rs ')
    .replace(/(\d),(?=\d{2,3}\b)/g, '$1')
    .replace(/[-_/।,?!:;"'()\[\]{}]/g, ' ')
    .replace(/\bu\s+p\s+i\b/gi, 'upi')
    .replace(/यू\s*पी\s*आई/g, 'UPI')
    .replace(/\bg\s+pay\b/gi, 'gpay')
    .replace(/\bphone\s+pe\b/gi, 'phonepe')
    .replace(/फ़ोन\s*पे|फोन\s*पे/g, 'PhonePe')
    .replace(/गूगल\s*पे/g, 'GPay')
    .replace(/पे\s*टी\s*एम/g, 'Paytm');
  src = src.replace(/(\d)([^\d\s.])/g, '$1 $2').replace(/([^\d\s.])(\d)/g, '$1 $2');
  src = src.replace(/(?<!\d)\.|\.(?!\d)/g, ' ');
  const words = src.split(/\s+/).filter(Boolean);
  const out = [];
  for (const orig of words) {
    let tr = translit(orig).replace(/[^A-Za-z0-9.\s]/g, ' ').trim();
    if (!tr) continue;
    for (const r of tr.split(/\s+/).filter(Boolean)) {
      out.push({ raw: r, n: normWord(r), orig });
    }
  }
  return out;
}

function skeleton(word) {
  const n = normWord(translit(word));
  const k = n.replace(/[aeiouy]/g, '');
  return k.length >= 2 ? k : n;
}

function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

// ---------- Hindi numbers ----------
const WORDS = {
  0: 'shunya', 1: 'ek', 2: 'do', 3: 'teen', 4: 'char chaar', 5: 'paanch panch', 6: 'chhe chhah chah che', 7: 'saat sat',
  8: 'aath ath', 9: 'nau', 10: 'das', 11: 'gyarah giyarah', 12: 'barah', 13: 'terah', 14: 'chaudah', 15: 'pandrah',
  16: 'solah', 17: 'satrah', 18: 'atharah', 19: 'unnis unis', 20: 'bees', 21: 'ikkis ikis', 22: 'baais bais',
  23: 'teis', 24: 'chaubis', 25: 'pachchis pachis', 26: 'chhabbis chabbis', 27: 'sattais satais', 28: 'atthais athais',
  29: 'untis', 30: 'tees', 31: 'iktis', 32: 'battis', 33: 'tentis', 34: 'chauntis', 35: 'paintis', 36: 'chhattis chattis',
  37: 'saintis', 38: 'adtis', 39: 'untalis', 40: 'chalis', 41: 'iktalis', 42: 'bayalis', 43: 'taintalis',
  44: 'chauvalis', 45: 'paintalis', 46: 'chhiyalis', 47: 'saintalis', 48: 'adtalis', 49: 'unchas', 50: 'pachas',
  51: 'ikyavan', 52: 'bavan', 53: 'trepan', 54: 'chauvan', 55: 'pachpan', 56: 'chhappan', 57: 'sattavan',
  58: 'atthavan', 59: 'unsath', 60: 'saath sath', 61: 'iksath', 62: 'basath', 63: 'tirsath', 64: 'chausath',
  65: 'painsath', 66: 'chhiyasath', 67: 'sadsath', 68: 'adsath', 69: 'unhattar', 70: 'sattar', 71: 'ikhattar',
  72: 'bahattar', 73: 'tihattar', 74: 'chauhattar', 75: 'pachhattar', 76: 'chhihattar', 77: 'satahattar',
  78: 'athhattar', 79: 'unasi', 80: 'assi', 81: 'ikyasi', 82: 'bayasi', 83: 'tirasi', 84: 'chaurasi',
  85: 'pachasi', 86: 'chhiyasi', 87: 'sataasi', 88: 'athasi', 89: 'navasi', 90: 'nabbe', 91: 'ikyanbe',
  92: 'bayanbe', 93: 'tiranbe', 94: 'chauranbe', 95: 'pachanbe', 96: 'chhiyanbe', 97: 'sattanbe', 98: 'atthanbe',
  99: 'ninyanbe',
};
const NUM = {};
for (const [v, ws] of Object.entries(WORDS)) for (const w of ws.split(' ')) NUM[normWord(w)] = Number(v);
NUM[normWord('saat')] = 7; // 'saat' (7) and 'saath' (60) collapse to the same spelling; 7 is far more common in speech
// English
const EN = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
for (const [w, v] of Object.entries(EN)) NUM[normWord(w)] = v;
// "do" is also a verb ("de do"); we only treat it as 2 inside a number run or directly next to a product/unit.
const MULT = { [normWord('sau')]: 100, [normWord('hundred')]: 100, [normWord('hazaar')]: 1000, [normWord('hajar')]: 1000,
  [normWord('thousand')]: 1000, [normWord('lakh')]: 100000, [normWord('lac')]: 100000, [normWord('k')]: 1000 };
const HALF = { [normWord('dedh')]: 1.5, [normWord('derh')]: 1.5, [normWord('der')]: 1.5, [normWord('dhai')]: 2.5, [normWord('adhai')]: 2.5, [normWord('aadha')]: 0.5, [normWord('adha')]: 0.5 };
const FRAC = { [normWord('sawa')]: 0.25, [normWord('sade')]: 0.5, [normWord('saade')]: 0.5, [normWord('sarhe')]: 0.5, [normWord('sare')]: 0.5, [normWord('sadhe')]: 0.5, [normWord('paune')]: -0.25 };

// Turns [{n:'do'},{n:'hazar'},{n:'paanch'},{n:'sau'}] into [{num:2500}] and leaves other tokens untouched.
function collapseNumbers(tokens) {
  const out = [];
  const AMBIG = { bara: (r) => /^baa?rah?$/i.test(r) && !/bh/i.test(r), batar: (r) => /^baha/i.test(r) };
  const isNumTok = (t) => t && !(AMBIG[t.n] && !AMBIG[t.n](t.raw)) && (/^\d+(\.\d+)?$/.test(t.n) || NUM[t.n] !== undefined || MULT[t.n] || HALF[t.n] !== undefined || FRAC[t.n] !== undefined);
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    // a lone "k" after a digit is thousands (5k); a lone "k" otherwise is not a number
    if (!isNumTok(t) || (t.n === 'k' && !(out.length && out[out.length - 1].num !== undefined))) { out.push({ ...t }); i++; continue; }
    // single word numbers that are probably not numbers when alone: 'do' (give), 'sat', 'k'
    let total = 0, cur = 0, used = 0, any = false, startI = i, digitsOnly = true, seenMult = false;
    let pendingFrac = null;
    while (i < tokens.length && isNumTok(tokens[i])) {
      const w = tokens[i].n;
      if (/^\d+(\.\d+)?$/.test(w)) {
        const v = parseFloat(w);
        if (any && v >= 100 && !seenMult && cur > 0) break; // two separate numbers side by side
        if (any && cur > 0 && v < 100 && digitsOnly === true && !seenMult) break; // "5 2" -> two numbers
        cur += v; any = true;
      } else if (HALF[w] !== undefined) {
        if (cur > 0 && !seenMult) break;
        cur += HALF[w]; any = true; digitsOnly = false;
      } else if (FRAC[w] !== undefined) {
        pendingFrac = FRAC[w]; any = true; digitsOnly = false;
      } else if (NUM[w] !== undefined) {
        if (cur > 0 && cur < 100 && !seenMult && !(cur % 10 === 0 && NUM[w] < 10 && cur >= 20) && !pendingFrac) break;
        cur += NUM[w] + (pendingFrac || 0); pendingFrac = null; any = true; digitsOnly = false;
      } else if (MULT[w]) {
        if (!any) break;
        if (pendingFrac !== null) { cur += 1 + pendingFrac; pendingFrac = null; }
        const m = MULT[w];
        if (m >= 1000) { total += (cur || 1) * m; cur = 0; } else { cur = (cur || 1) * m; }
        seenMult = true; digitsOnly = false;
      }
      i++; used++;
    }
    if (pendingFrac !== null) { cur += 1 + pendingFrac; }
    if (!used) { out.push({ ...t }); i = startI + 1; continue; }
    const value = total + cur;
    const raw = tokens.slice(startI, i).map((x) => x.raw).join(' ');
    // a bare "do" / "sat" / "k" with nothing around it is not treated as a number
    if (used === 1 && (tokens[startI].n === 'do' || tokens[startI].n === 'der' || (tokens[startI].n === 'sat' && tokens[startI].raw.toLowerCase() === 'sat'))) {
      out.push({ ...tokens[startI], maybeNum: value });
      continue;
    }
    out.push({ num: value, raw, n: String(value) });
  }
  return out;
}

// ---------- Dates (IST) ----------
function todayIST(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function diffDays(a, b) { // a - b in days
  return Math.round((new Date(a + 'T00:00:00Z') - new Date(b + 'T00:00:00Z')) / 86400000);
}
function weekday(iso) { return new Date(iso + 'T00:00:00Z').getUTCDay(); } // 0=Sun
const WD = {};
[['ravivar itvar sunday sun', 0], ['somvar somavar monday mon', 1], ['mangalvar mangalavar mangal mangala tuesday tue', 2],
  ['budhvar budhavar budh budha wednesday wed', 3], ['guruvar veervar veeravar viravar brihaspativar thursday thu', 4],
  ['shukravar shukrvar jumma jumme friday fri', 5], ['shanivar shanivaar sanivar saturday sat', 6]].forEach(([ws, d]) => ws.split(' ').forEach((w) => { WD[normWord(w)] = d; }));
const MONTHS = {};
['january jan', 'february feb', 'march mar', 'april apr', 'may', 'june jun', 'july jul', 'august aug', 'september sep sept', 'october oct', 'november nov', 'december dec']
  .forEach((ws, i) => ws.split(' ').forEach((w) => { MONTHS[normWord(w)] = i + 1; }));

function nextWeekday(today, wd) {
  let delta = (wd - weekday(today) + 7) % 7;
  if (delta === 0) delta = 7;
  return addDays(today, delta);
}

// Finds a date phrase in the atoms ({n}|{num}). Returns {date, label, from, to} or null.
function findDate(atoms, today) {
  for (let i = 0; i < atoms.length; i++) {
    const a = atoms[i]; const nx = atoms[i + 1]; const nx2 = atoms[i + 2]; const n = a.n;
    if (WD[n] !== undefined && a.num === undefined) return { date: nextWeekday(today, WD[n]), at: i, len: 1, kind: 'wd' };
    if (n === 'aj' || n === 'today') return { date: today, at: i, len: 1, kind: 'today' };
    if (n === 'kal') return { date: addDays(today, 1), at: i, len: 1, ambiguous: true, kind: 'kal' };
    if (n === 'tomorov' || n === 'tomoro') return { date: addDays(today, 1), at: i, len: 1, kind: 'tomorrow' };
    if (n === 'yesterday') return { date: addDays(today, -1), at: i, len: 1, kind: 'yesterday' };
    if (n === 'day' && nx && nx.n === 'after' && nx2 && (nx2.n === 'tomorov' || nx2.n === 'tomoro')) return { date: addDays(today, 2), at: i, len: 3, kind: 'parso' };
    if (['parsu', 'parso', 'parson', 'paraso', 'parason'].includes(n)) return { date: addDays(today, 2), at: i, len: 1, ambiguous: true, kind: 'parso' };
    if (n === 'in' && nx && nx.num !== undefined && nx2 && ['day', 'days'].includes(nx2.n)) {
      return { date: addDays(today, nx.num), at: i, len: 3, kind: 'rel' };
    }
    if (a.num !== undefined && nx && ['day', 'days'].includes(nx.n)) {
      return { date: addDays(today, a.num), at: i, len: nx2 && ['later', 'after'].includes(nx2.n) ? 3 : 2, kind: 'rel' };
    }
    if (a.num !== undefined && nx && (nx.n === 'din' || nx.n === 'dn') && nx2 && ['men', 'me', 'mein', 'bad', 'baad', 'ba', 'bd', 'tk', 'tak'].includes(nx2.n)) {
      return { date: addDays(today, a.num), at: i, len: 3, kind: 'rel' };
    }
    if (a.num !== undefined && nx && ['hafte', 'hafta', 'haftah', 'week', 'weeks'].includes(nx.n)) return { date: addDays(today, 7 * a.num), at: i, len: 2 };
    if (['agle', 'agla', 'next'].includes(n) && nx && ['hafte', 'hafta', 'week'].includes(nx.n)) return { date: addDays(today, 7), at: i, len: 2 };
    if (['hafte', 'hafta'].includes(n) && nx && ['bhar', 'br'].includes(nx.n)) return { date: addDays(today, 7), at: i, len: 2 };
    if (a.num !== undefined && a.num >= 1 && a.num <= 31 && nx && ['tarikh', 'tariq', 'tarik', 'tarikhko', 'tareekh', 'tarik'].includes(nx.n)) {
      return { date: nextDayOfMonth(today, a.num), at: i, len: 2 };
    }
    if (a.num !== undefined && a.num >= 1 && a.num <= 31 && nx && MONTHS[nx.n]) return { date: dateFromDM(today, a.num, MONTHS[nx.n]), at: i, len: 2 };
    if (MONTHS[n] && nx && nx.num !== undefined && nx.num >= 1 && nx.num <= 31) return { date: dateFromDM(today, nx.num, MONTHS[n]), at: i, len: 2 };
  }
  return null;
}
function nextDayOfMonth(today, day) {
  let [y, m, d] = today.split('-').map(Number);
  for (let k = 0; k < 14; k++) {
    const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    if (day <= dim) {
      const iso = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (iso > today) return iso;
    }
    m++; if (m > 12) { m = 1; y++; }
  }
  return addDays(today, 7);
}
function dateFromDM(today, d, m) {
  const y = Number(today.slice(0, 4));
  let iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  if (iso < today) iso = `${y + 1}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return iso;
}

const MON_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MON_SHORT_HI = ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुला', 'अग', 'सित', 'अक्टू', 'नवं', 'दिसं'];
const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_HI = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
const normLang = (lang) => (lang === 'hi' ? 'hi' : 'en');
function fullDate(iso, lang = 'en') {
  const [, m, d] = iso.split('-').map(Number);
  const l = normLang(lang);
  const days = l === 'hi' ? DAY_HI : DAY_EN;
  const mons = l === 'hi' ? MON_SHORT_HI : MON_SHORT_EN;
  return `${days[weekday(iso)]} ${d} ${mons[m - 1]}`;
}
function prettyDate(iso, today, lang = 'en') {
  const l = normLang(lang);
  const diff = diffDays(iso, today);
  if (diff === 0) return l === 'hi' ? 'आज' : 'Today';
  if (diff === 1) return l === 'hi' ? 'कल' : 'Tomorrow';
  if (diff === -1) return l === 'hi' ? 'बीता कल' : 'Yesterday';
  return fullDate(iso, l);
}
function inr(n) {
  const v = Math.round(Number(n) || 0);
  const neg = v < 0; let s = String(Math.abs(v));
  if (s.length > 3) { const last3 = s.slice(-3); let rest = s.slice(0, -3); rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ','); s = rest + ',' + last3; }
  return (neg ? '-' : '') + '₹' + s;
}

module.exports = { translit, normWord, tokenize, skeleton, lev, collapseNumbers, todayIST, addDays, diffDays, weekday, findDate, prettyDate, fullDate, inr, normLang, DAY_EN, DAY_HI, NUM, MULT, WD };
