'use strict';
// Demo shop: Bansal General Store. Everything is dated relative to "today" so the
// alerts (overdue udhaar, due payments, expiry) always look alive whenever the app is opened.
const { addDays, todayIST } = require('./text');

function rng(seed) { // small deterministic PRNG so the demo data is the same every time
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const PRODUCTS = [
  { id: 'p-atta', name: 'Aashirvaad Atta 5kg', aliases: ['atta', 'aata', 'aashirvaad', 'ashirwad', 'ashirvad', 'आटा', 'आशीर्वाद'], unit: 'packet', price: 265, cost: 238, stock: 14, reorder: 6, supplier: 's-gupta', cat: 'Anaaj' },
  { id: 'p-oil', name: 'Fortune Soyabean Oil 1L', aliases: ['fortune', 'tel', 'oil', 'refined', 'तेल', 'soyabean'], unit: 'bottle', price: 142, cost: 128, stock: 6, reorder: 8, supplier: 's-gupta', cat: 'Tel-Masala', carton: 12 },
  { id: 'p-salt', name: 'Tata Salt 1kg', aliases: ['tata namak', 'tata salt', 'namak', 'salt', 'नमक'], unit: 'packet', price: 28, cost: 24, stock: 40, reorder: 12, supplier: 's-gupta', cat: 'Tel-Masala', carton: 25 },
  { id: 'p-maggi', name: 'Maggi Masala 70g', aliases: ['maggi', 'magi', 'noodles', 'मैगी'], unit: 'packet', price: 14, cost: 12, stock: 22, reorder: 12, supplier: 's-sharma', cat: 'Snacks', carton: 48 },
  { id: 'p-parle', name: 'Parle-G Biscuit', aliases: ['parle g', 'parle', 'parleg', 'पारले'], unit: 'packet', price: 5, cost: 4.3, stock: 140, reorder: 60, supplier: 's-sharma', cat: 'Biscuit', carton: 100 },
  { id: 'p-goodday', name: 'Britannia Good Day Cashew', aliases: ['good day', 'goodday', 'gud de', 'cashew biscuit'], unit: 'packet', price: 20, cost: 17, stock: 36, reorder: 20, supplier: 's-sharma', cat: 'Biscuit', carton: 48 },
  { id: 'p-butter', name: 'Amul Butter 100g', aliases: ['amul butter', 'butter', 'makhan', 'बटर', 'मक्खन'], unit: 'pack', price: 58, cost: 52, stock: 9, reorder: 6, supplier: 's-kishan', cat: 'Dairy', perishable: true, shelf: 45,
    batches: [{ qty: 5, off: 3 }, { qty: 4, off: 40 }] },
  { id: 'p-milk', name: 'Amul Taaza Milk 500ml', aliases: ['amul taaza', 'taaza', 'amul doodh', 'doodh', 'dudh', 'milk', 'दूध'], unit: 'packet', price: 29, cost: 27, stock: 11, reorder: 10, supplier: 's-kishan', cat: 'Dairy', perishable: true, shelf: 3,
    batches: [{ qty: 4, off: 1 }, { qty: 7, off: 2 }] },
  { id: 'p-surf', name: 'Surf Excel Easy Wash 1kg', aliases: ['surf excel', 'surf', 'excel', 'detergent', 'सर्फ'], unit: 'packet', price: 210, cost: 188, stock: 5, reorder: 6, supplier: 's-jain', cat: 'Ghar-Saaf', carton: 10 },
  { id: 'p-dal', name: 'Toor Dal 1kg', aliases: ['toor dal', 'arhar dal', 'arhar', 'dal', 'daal', 'दाल'], unit: 'packet', price: 165, cost: 148, stock: 18, reorder: 8, supplier: 's-gupta', cat: 'Anaaj' },
  { id: 'p-tea', name: 'Tata Tea Gold 250g', aliases: ['tata tea', 'tata chai', 'chai patti', 'chai', 'tea', 'चाय'], unit: 'packet', price: 145, cost: 128, stock: 10, reorder: 5, supplier: 's-jain', cat: 'Chai-Cheeni' },
  { id: 'p-sugar', name: 'Sugar 1kg', aliases: ['sugar', 'cheeni', 'chini', 'चीनी'], unit: 'kg', price: 46, cost: 42, stock: 25, reorder: 10, supplier: 's-gupta', cat: 'Chai-Cheeni' },
  { id: 'p-soap', name: 'Lifebuoy Soap 100g', aliases: ['lifebuoy', 'soap', 'sabun', 'साबुन'], unit: 'piece', price: 32, cost: 28, stock: 20, reorder: 10, supplier: 's-jain', cat: 'Ghar-Saaf', carton: 72 },
];

const SUPPLIERS = [
  { id: 's-sharma', name: 'Sharma Distributors', keys: ['sharma'], aliases: ['sharma distributor', 'sharma ji', 'शर्मा'], category: 'Biscuit aur Snacks', phone: '98370 11222', terms: 'Credit, 10 din' },
  { id: 's-gupta', name: 'Gupta Oil & Dal Traders', keys: ['gupta'], aliases: ['gupta traders', 'gupta ji', 'gupta oil', 'गुप्ता'], category: 'Tel, Dal, Atta', phone: '98971 33445', terms: 'Credit, 7 din' },
  { id: 's-kishan', name: 'Kishan Dairy', keys: ['kishan'], aliases: ['kishan dairy', 'dairy wala', 'किशन'], category: 'Doodh, Butter, Dahi', phone: '94123 55667', terms: 'Hafte ka hisaab' },
  { id: 's-jain', name: 'Jain Agencies', keys: ['jain'], aliases: ['jain agency', 'jain ji', 'जैन'], category: 'Sabun, Surf, Chai', phone: '99273 88001', terms: 'Credit, 15 din' },
];

// ledger: [dayOffset, 'u'|'p', amount, note, mode?]
const CUSTOMERS = [
  { id: 'c-rverma', name: 'Ramesh Verma', keys: ['ramesh', 'verma'], phone: '98374 21001', note: 'Mohalla: Ambala Road',
    ledger: [[-24, 'u', 280, 'Atta, dal'], [-17, 'u', 410, 'Tel, chai patti, cheeni'], [-9, 'u', 260, 'Dal, namak'], [-3, 'u', 290, 'Atta']] },
  { id: 'c-rkush', name: 'Ramesh Kushwaha', keys: ['ramesh', 'kushwaha'], phone: '94120 76543', note: 'Mohalla: Court Road',
    ledger: [[-30, 'u', 500, 'Mahine ka saaman'], [-26, 'p', 500, 'Cash', 'cash'], [-5, 'u', 300, 'Surf, sabun']] },
  { id: 'c-sunita', name: 'Sunita Devi', keys: ['sunita'], aliases: ['sunita ji', 'सुनीता'], phone: '98973 12090', note: 'Mohalla: Nehru Market',
    ledger: [[-12, 'u', 620, 'Atta, tel'], [-10, 'p', 620, 'Cash', 'cash'], [-4, 'u', 350, 'Dal, cheeni']] },
  { id: 'c-irfan', name: 'Mohd. Irfan', keys: ['irfan'], aliases: ['irfan bhai', 'mohammad irfan', 'इरफ़ान', 'इरफान'], phone: '98370 66450', note: 'Mohalla: Kasai Mandi',
    ledger: [[-65, 'u', 1000, 'Mahine ka saaman'], [-42, 'p', 1000, 'Cash', 'cash'], [-38, 'u', 700, 'Atta, tel, dal'], [-30, 'u', 650, 'Chai, cheeni, maggi'], [-21, 'u', 450, 'Atta'], [-14, 'u', 300, 'Doodh, butter']] },
  { id: 'c-pooja', name: 'Pooja Tiwari', keys: ['pooja', 'puja', 'tiwari'], aliases: ['pooja ji', 'पूजा'], phone: '98971 44231', note: 'Mohalla: Civil Lines',
    ledger: [[-9, 'u', 450, 'Atta, maggi'], [-8, 'p', 450, 'UPI', 'upi'], [-2, 'u', 220, 'Doodh, butter'], [-1, 'p', 220, 'UPI', 'upi']] },
  { id: 'c-anil', name: 'Anil Saini', keys: ['anil', 'saini'], aliases: ['anil bhai', 'अनिल'], phone: '94123 90871', note: 'Mohalla: Gandhi Chowk',
    ledger: [[-6, 'u', 540, 'Tel, dal, surf'], [-2, 'u', 320, 'Chai, cheeni']] },
  { id: 'c-savita', name: 'Savita Rani', keys: ['savita'], aliases: ['savita ji', 'सविता'], phone: '98976 20114', note: 'Mohalla: Nehru Market',
    ledger: [[-3, 'u', 520, 'Atta, namak, sabun']] },
];

// Supplier bills: [dayOffsetBilled, amount, dueOffset (null = paid), items text, paidOffset]
const BILLS = {
  's-sharma': [[-14, 3100, -6, 'Parle-G, Maggi', -7, true], [-6, 4200, 6, 'Good Day, Parle-G, Maggi', null, false]],
  's-gupta': [[-12, 5200, -3, 'Tel, dal, atta', -3, true], [-4, 3800, 3, 'Tel, dal, cheeni', null, false]],
  's-kishan': [[-6, 1380, -1, 'Doodh, butter', -1, true], [-1, 1450, 1, 'Doodh, butter, dahi', null, false]],
  's-jain': [[-9, 2300, -3, 'Surf, sabun, chai', -3, true]],
};

const EXPENSES = [ // [dayOffset, amount, category, note]
  [-27, 6000, 'Kiraya', 'Dukaan ka kiraya'], [-24, 6500, 'Salary', 'Helper Raju ki tankhwa'], [-22, 1850, 'Bijli', 'Bijli ka bill'],
  [-20, 250, 'Chai-Nashta', 'Chai nashta'], [-18, 600, 'Transport', 'Maal ka bhada'], [-15, 300, 'Repair', 'Tarazu theek karwayi'],
  [-13, 220, 'Chai-Nashta', 'Chai nashta'], [-11, 500, 'Mazdoor', 'Mazdoor ko'], [-9, 450, 'Transport', 'Maal ka bhada'],
  [-7, 200, 'Chai-Nashta', 'Chai nashta'], [-5, 350, 'Safai', 'Safai aur packing'], [-3, 600, 'Transport', 'Maal ka bhada'],
  [-1, 180, 'Chai-Nashta', 'Chai nashta'],
];

function buildSeed(today = todayIST()) {
  const R = rng(20261124);
  const d = (off) => addDays(today, off);
  let uid = 1; const id = (p) => `${p}-${uid++}`;

  const products = PRODUCTS.map((p) => {
    const q = { ...p, aliases: [...p.aliases] };
    if (p.batches) q.batches = p.batches.map((b) => ({ qty: b.qty, expiry: d(b.off) }));
    return q;
  });
  const suppliers = SUPPLIERS.map((s) => ({ ...s, bills: [], payments: [] }));
  for (const s of suppliers) {
    for (const b of BILLS[s.id] || []) {
      const [billed, amount, due, items, paidOff, paid] = b;
      s.bills.push({ id: id('b'), date: d(billed), amount, due: d(due), items, paid, paidDate: paid ? d(paidOff) : null, paidAmount: paid ? amount : 0 });
      if (paid) s.payments.push({ id: id('sp'), date: d(paidOff), amount, note: 'Bill paid' });
    }
  }
  const sales = [];
  const customers = CUSTOMERS.map((c) => {
    const ledger = c.ledger.map(([off, k, amount, note, mode]) => {
      const e = { id: id('l'), date: d(off), type: k === 'u' ? 'udhaar' : 'payment', amount, note, mode: mode || null };
      if (k === 'u') sales.push({ id: id('s'), date: d(off), amount, mode: 'udhaar', customerId: c.id, items: [] });
      return e;
    });
    return { id: c.id, name: c.name, keys: c.keys, aliases: c.aliases || [], phone: c.phone, note: c.note, ledger };
  });

  // 21 days of ordinary counter sales (cash + UPI). Weekends are busier.
  const pool = products.filter((p) => !['p-oil', 'p-surf'].includes(p.id) || R() < 0.5);
  const weights = { 'p-parle': 6, 'p-maggi': 5, 'p-milk': 5, 'p-salt': 2, 'p-goodday': 3, 'p-sugar': 3, 'p-butter': 2, 'p-atta': 2.5, 'p-dal': 2, 'p-tea': 1.5, 'p-soap': 1.5, 'p-oil': 1.5, 'p-surf': 1 };
  const bag = []; for (const p of pool) for (let k = 0; k < Math.round((weights[p.id] || 1) * 2); k++) bag.push(p);
  for (let off = -21; off <= 0; off++) {
    const wd = new Date(d(off) + 'T00:00:00Z').getUTCDay();
    const target = (wd === 0 || wd === 6 ? 3000 : 2300) * (0.82 + R() * 0.36) * (off === 0 ? 0.55 : 1);
    let sum = 0;
    while (sum < target) {
      const lines = [];
      const n = 1 + Math.floor(R() * 3);
      let amt = 0;
      for (let i = 0; i < n; i++) {
        const p = bag[Math.floor(R() * bag.length)];
        const qty = p.price < 30 ? 1 + Math.floor(R() * 4) : 1 + (R() < 0.2 ? 1 : 0);
        lines.push({ productId: p.id, name: p.name, qty, price: p.price });
        amt += qty * p.price;
      }
      sum += amt;
      sales.push({ id: id('s'), date: d(off), amount: Math.round(amt), mode: R() < 0.3 ? 'upi' : 'cash', items: lines });
    }
  }
  const expenses = EXPENSES.map(([off, amount, category, note]) => ({ id: id('e'), date: d(off), amount, category, note }));
  const state = {
    version: 1, seededOn: today,
    shop: { name: 'Bansal General Store', owner: 'Mukesh Bansal', place: 'Nehru Market' },
    customers, suppliers, products, sales, expenses, log: [], dismissed: {}, seq: uid + 1000,
    cash: 0,
  };
  // Money in the drawer. Chosen so the next 10 days are tight but fine; a new supplier purchase tips it over.
  state.cash = calibrateCash(state, today);
  return state;
}

function calibrateCash(state, today) {
  const { projection } = require('./engine');
  const probe = { ...state, cash: 0 };
  const proj = projection(probe, today, 10);
  const minNeed = Math.max(...proj.points.map((p) => -p.projected));
  return Math.ceil((minNeed + 500) / 100) * 100;
}

module.exports = { buildSeed, PRODUCTS };
