'use strict';
// One demo shop per visitor. Anyone opening the live link gets their own copy, so judges
// do not overwrite each other's data. Sessions are kept in memory and saved to one JSON file.
const fs = require('fs');
const path = require('path');
const { buildSeed } = require('./seed');
const { todayIST } = require('./text');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'sessions.json');
const MAX_SESSIONS = 300;
const MAX_AGE_MS = 14 * 24 * 3600 * 1000;

const sessions = new Map();
let timer = null;

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    for (const [sid, s] of Object.entries(raw)) sessions.set(sid, { state: s.state, undo: [], touched: s.touched || Date.now() });
  } catch (e) { /* first run, or file unreadable: start fresh */ }
}
function saveSoon() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const out = {};
      for (const [sid, s] of sessions) out[sid] = { state: s.state, touched: s.touched };
      const tmp = FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(out));
      fs.renameSync(tmp, FILE);
    } catch (e) { console.warn('[store] could not save sessions:', e.message); }
  }, 1500);
}
function prune() {
  const now = Date.now();
  for (const [sid, s] of sessions) if (now - s.touched > MAX_AGE_MS) sessions.delete(sid);
  if (sessions.size > MAX_SESSIONS) {
    const old = [...sessions.entries()].sort((a, b) => a[1].touched - b[1].touched).slice(0, sessions.size - MAX_SESSIONS);
    for (const [sid] of old) sessions.delete(sid);
  }
}

function get(sid) {
  const today = todayIST();
  let s = sessions.get(sid);
  // an untouched demo from an earlier day or schema version is re-dated so the alerts stay clean
  if (s && s.state.log.length === 0 && (s.state.seededOn !== today || s.state.version !== 3)) s = null;
  if (!s) { s = { state: buildSeed(today), undo: [], touched: Date.now() }; sessions.set(sid, s); prune(); saveSoon(); }
  s.touched = Date.now();
  return s;
}
function reset(sid) { sessions.delete(sid); return get(sid); }
function snapshot(s, logId) { s.undo.push({ logId, json: JSON.stringify(s.state), ts: Date.now() }); if (s.undo.length > 5) s.undo.shift(); }
function undo(s, logId) {
  const last = s.undo[s.undo.length - 1];
  if (!last || last.logId !== logId) return false;
  s.state = JSON.parse(last.json); s.undo.pop(); saveSoon(); return true;
}
load();
module.exports = { get, reset, saveSoon, snapshot, undo, count: () => sessions.size };
