'use strict';
// Demo shop: Bansal General Store. Everything is dated relative to "today" so the
// alerts (overdue udhaar, due payments, expiry) always look alive whenever the app is opened.
const { addDays, todayIST } = require('./text');

function rng(seed) { // small deterministic PRNG so the demo data is the same every time
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const PRODUCTS = [
  { id: 'p-atta', name: 'Aashirvaad Atta 5kg', aliases: ['atta', 'aata', 'aate', 'aashirvaad', 'ashirwad', 'ashirvad', 'आटा', 'आटे', 'आशीर्वाद', 'flour', 'wheat flour'], unit: 'packet', price: 265, cost: 238, stock: 14, reorder: 6, supplier: 's-gupta', cat: 'Grains' },
  { id: 'p-oil', name: 'Fortune Soyabean Oil 1L', aliases: ['fortune', 'tel', 'oil', 'refined', 'तेल', 'soyabean', 'cooking oil'], unit: 'bottle', price: 142, cost: 128, stock: 6, reorder: 8, supplier: 's-gupta', cat: 'Oil & Spices', carton: 12 },
  { id: 'p-salt', name: 'Tata Salt 1kg', aliases: ['tata namak', 'tata salt', 'namak', 'salt', 'नमक'], unit: 'packet', price: 28, cost: 24, stock: 40, reorder: 12, supplier: 's-gupta', cat: 'Oil & Spices', carton: 25 },
  { id: 'p-maggi', name: 'Maggi Masala 70g', aliases: ['maggi', 'magi', 'noodles', 'मैगी'], unit: 'packet', price: 14, cost: 12, stock: 22, reorder: 12, supplier: 's-sharma', cat: 'Snacks', carton: 48 },
  { id: 'p-parle', name: 'Parle-G Biscuit', aliases: ['parle g', 'parle', 'parleg', 'पारले', 'पारले जी'], unit: 'packet', price: 5, cost: 4.3, stock: 140, reorder: 60, supplier: 's-sharma', cat: 'Biscuits', carton: 100 },
  { id: 'p-goodday', name: 'Britannia Good Day Cashew', aliases: ['good day', 'goodday', 'gud de', 'cashew biscuit', 'गुड डे'], unit: 'packet', price: 20, cost: 17, stock: 36, reorder: 20, supplier: 's-sharma', cat: 'Biscuits', carton: 48 },
  { id: 'p-butter', name: 'Amul Butter 100g', aliases: ['amul butter', 'butter', 'makhan', 'बटर', 'मक्खन'], unit: 'pack', price: 58, cost: 52, stock: 9, reorder: 6, supplier: 's-kishan', cat: 'Dairy', perishable: true, shelf: 45,
    batches: [{ qty: 5, off: 3 }, { qty: 4, off: 40 }] },
  { id: 'p-milk', name: 'Amul Taaza Milk 500ml', aliases: ['amul taaza', 'taaza', 'amul doodh', 'doodh', 'dudh', 'milk', 'दूध'], unit: 'packet', price: 29, cost: 27, stock: 11, reorder: 10, supplier: 's-kishan', cat: 'Dairy', perishable: true, shelf: 3,
    batches: [{ qty: 4, off: 1 }, { qty: 7, off: 2 }] },
  { id: 'p-surf', name: 'Surf Excel Easy Wash 1kg', aliases: ['surf excel', 'surf', 'excel', 'detergent', 'सर्फ'], unit: 'packet', price: 210, cost: 188, stock: 5, reorder: 6, supplier: 's-jain', cat: 'Home Care', carton: 10 },
  { id: 'p-dal', name: 'Toor Dal 1kg', aliases: ['toor dal', 'arhar dal', 'arhar', 'dal', 'daal', 'दाल', 'lentils'], unit: 'packet', price: 165, cost: 148, stock: 18, reorder: 8, supplier: 's-gupta', cat: 'Grains' },
  { id: 'p-tea', name: 'Tata Tea Gold 250g', aliases: ['tata tea', 'tata chai', 'chai patti', 'chai', 'tea', 'चाय'], unit: 'packet', price: 145, cost: 128, stock: 10, reorder: 5, supplier: 's-jain', cat: 'Tea & Sugar' },
  { id: 'p-sugar', name: 'Sugar 1kg', aliases: ['sugar', 'cheeni', 'chini', 'चीनी', 'शक्कर'], unit: 'kg', price: 46, cost: 42, stock: 25, reorder: 10, supplier: 's-gupta', cat: 'Tea & Sugar' },
  { id: 'p-soap', name: 'Lifebuoy Soap 100g', aliases: ['lifebuoy', 'soap', 'sabun', 'साबुन'], unit: 'piece', price: 32, cost: 28, stock: 20, reorder: 10, supplier: 's-jain', cat: 'Home Care', carton: 72 },
];

const SUPPLIERS = [
  { id: 's-sharma', name: 'Sharma Distributors', keys: ['sharma'], aliases: ['sharma distributor', 'sharma ji', 'शर्मा', 'शर्मा डिस्ट्रीब्यूटर्स'], category: 'Biscuits & Snacks', phone: '98370 11222', terms: 'Credit, 10 days' },
  { id: 's-gupta', name: 'Gupta Oil & Dal Traders', keys: ['gupta'], aliases: ['gupta traders', 'gupta ji', 'gupta oil', 'गुप्ता', 'गुप्ता ऑयल'], category: 'Oil, Dal & Flour', phone: '98971 33445', terms: 'Credit, 7 days' },
  { id: 's-kishan', name: 'Kishan Dairy', keys: ['kishan'], aliases: ['kishan dairy', 'dairy wala', 'किशन', 'किशन डेयरी'], category: 'Milk, Butter & Curd', phone: '94123 55667', terms: 'Weekly settlement' },
  { id: 's-jain', name: 'Jain Agencies', keys: ['jain'], aliases: ['jain agency', 'jain ji', 'जैन', 'जैन एजेंसी'], category: 'Soap, Detergent & Tea', phone: '99273 88001', terms: 'Credit, 15 days' },
];

// ledger: [dayOffset, 'u'|'p', amount, note, mode?]
const CUSTOMERS = [
  { id: 'c-rverma', name: 'Ramesh Verma', keys: ['ramesh', 'verma'], aliases: ['रमेश', 'रमेश वर्मा'], phone: '98374 21001', note: 'Area: Ambala Road',
    ledger: [[-24, 'u', 280, 'Atta, dal'], [-17, 'u', 410, 'Oil, tea, sugar'], [-9, 'u', 260, 'Dal, salt'], [-3, 'u', 290, 'Atta']] },
  { id: 'c-rkush', name: 'Ramesh Kushwaha', keys: ['ramesh', 'kushwaha'], aliases: ['रमेश कुशवाहा'], phone: '94120 76543', note: 'Area: Court Road',
    ledger: [[-30, 'u', 500, 'Monthly groceries'], [-26, 'p', 500, 'Cash', 'cash'], [-5, 'u', 300, 'Surf, soap']] },
  { id: 'c-sunita', name: 'Sunita Devi', keys: ['sunita'], aliases: ['sunita ji', 'सुनीता', 'सुनीता देवी'], phone: '98973 12090', note: 'Area: Nehru Market',
    ledger: [[-12, 'u', 620, 'Atta, oil'], [-10, 'p', 620, 'Cash', 'cash'], [-4, 'u', 350, 'Dal, sugar']] },
  { id: 'c-irfan', name: 'Mohd. Irfan', keys: ['irfan'], aliases: ['irfan bhai', 'mohammad irfan', 'इरफ़ान', 'इरफान'], phone: '98370 66450', note: 'Area: Kasai Mandi',
    ledger: [[-65, 'u', 1000, 'Monthly groceries'], [-42, 'p', 1000, 'Cash', 'cash'], [-38, 'u', 700, 'Atta, oil, dal'], [-30, 'u', 650, 'Tea, sugar, Maggi'], [-21, 'u', 450, 'Atta'], [-14, 'u', 300, 'Milk, butter']] },
  { id: 'c-pooja', name: 'Pooja Tiwari', keys: ['pooja', 'puja', 'tiwari'], aliases: ['pooja ji', 'पूजा', 'पूजा तिवारी'], phone: '98971 44231', note: 'Area: Civil Lines',
    ledger: [[-9, 'u', 450, 'Atta, Maggi'], [-8, 'p', 450, 'UPI', 'upi'], [-2, 'u', 220, 'Milk, butter'], [-1, 'p', 220, 'UPI', 'upi']] },
  { id: 'c-anil', name: 'Anil Saini', keys: ['anil', 'saini'], aliases: ['anil bhai', 'अनिल', 'अनिल सैनी'], phone: '94123 90871', note: 'Area: Gandhi Chowk',
    ledger: [[-6, 'u', 540, 'Oil, dal, Surf'], [-2, 'u', 320, 'Tea, sugar']] },
  { id: 'c-savita', name: 'Savita Rani', keys: ['savita'], aliases: ['savita ji', 'सविता', 'सविता रानी'], phone: '98976 20114', note: 'Area: Nehru Market',
    ledger: [[-3, 'u', 520, 'Atta, salt, soap']] },
];

// Supplier bills: [dayOffsetBilled, amount, dueOffset (null = paid), items text, paidOffset]
const BILLS = {
  's-sharma': [[-14, 3100, -6, 'Parle-G, Maggi', -7, true], [-6, 4200, 6, 'Good Day, Parle-G, Maggi', null, false]],
  's-gupta': [[-12, 5200, -3, 'Oil, dal, atta', -3, true], [-4, 3800, 3, 'Oil, dal, sugar', null, false]],
  's-kishan': [[-6, 1380, -1, 'Milk, butter', -1, true], [-1, 1450, 1, 'Milk, butter, curd', null, false]],
  's-jain': [[-9, 2300, -3, 'Surf, soap, tea', -3, true]],
};

const EXPENSES = [ // [dayOffset, amount, category, note]
  [-27, 6000, 'Rent', 'Shop rent'], [-24, 6500, 'Salary', 'Helper Raju salary'], [-22, 1850, 'Electricity', 'Electricity bill'],
  [-20, 250, 'Tea & Snacks', 'Tea & snacks'], [-18, 600, 'Transport', 'Freight charges'], [-15, 300, 'Repair', 'Scale repair'],
  [-13, 220, 'Tea & Snacks', 'Tea & snacks'], [-11, 500, 'Labour', 'Loading labour'], [-9, 450, 'Transport', 'Freight charges'],
  [-7, 200, 'Tea & Snacks', 'Tea & snacks'], [-5, 350, 'Cleaning', 'Cleaning & packing'], [-3, 600, 'Transport', 'Freight charges'],
  [-1, 180, 'Tea & Snacks', 'Tea & snacks'],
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
    version: 2, seededOn: today,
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
