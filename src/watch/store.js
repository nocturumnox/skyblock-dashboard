// Preis-Wächter: files, settings and the decision when to report. No network and no timers in here, so it can be tested.
//   watch.json        what you want: wish prices and settings (written by the planner)
//   watch-state.json  what the watcher saw: prices, 7 days of history, what was already reported (written by the watcher)
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../config.js';
import { $t } from '../../public/i18n.js';

export const WATCH_FILE = path.join(DATA_DIR, 'watch.json');
export const STATE_FILE = path.join(DATA_DIR, 'watch-state.json');
export const MAX_WATCHES = 10;
const MIN = 60_000; export const HOUR = 60 * MIN;
const KEEP = 7 * 24 * HOUR; const BUCKET = 30 * MIN;
const AGAIN = 30 * MIN; // a price that dances around the wish price does not report more often than this

export const DEFAULT_SETTINGS = { autostart: true, interval: 5, bazaar: 'instant', repeat: 'once', quiet: true, from: '23:00', to: '08:00', sound: false };

const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
function write(f, v) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(v), { mode: 0o600 }); fs.renameSync(tmp, f);
}
export const loadWatch = () => { const w = read(WATCH_FILE); return { paused: Boolean(w.paused), settings: { ...DEFAULT_SETTINGS, ...w.settings }, items: w.items || {} }; };
export const saveWatch = (w) => write(WATCH_FILE, w);
export const loadState = () => ({ items: {}, missed: {}, ...read(STATE_FILE) });
export const saveState = (s) => write(STATE_FILE, s);

/** Parts are what has to be bought for one unit: [["RECOMBOBULATOR_3000", 1]], or all pieces of an armor set. */
export const keyOf = (parts) => parts.map(([id, n]) => (n === 1 ? id : `${id}*${n}`)).join('+');
export const isActive = (w) => !w.paused && Object.values(w.items).some((x) => x.on);

const bad = (m) => { throw Object.assign(new Error(m), { status: 400 }); };
const text = (v, max = 120) => String(v ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, max);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Applies one change from the planner. Everything is checked, because the watcher works with it unattended. */
export function change(w, body) {
  const out = { ...w, settings: { ...w.settings }, items: { ...w.items } };
  if ('paused' in body) out.paused = Boolean(body.paused);
  for (const key of [].concat(body.remove || [])) delete out.items[key];
  if (body.settings) {
    const s = body.settings; const t = out.settings;
    for (const k of ['autostart', 'quiet', 'sound']) if (k in s) t[k] = Boolean(s[k]);
    if ('interval' in s) t.interval = [5, 15, 30].includes(Number(s.interval)) ? Number(s.interval) : bad('interval');
    if ('bazaar' in s) t.bazaar = s.bazaar === 'order' ? 'order' : 'instant';
    if ('repeat' in s) t.repeat = s.repeat === 'hourly' ? 'hourly' : 'once';
    for (const k of ['from', 'to']) if (k in s) t[k] = TIME.test(s[k]) ? s[k] : bad($t`Uhrzeit bitte so eingeben: 23:00`);
  }
  if (body.set) {
    const x = body.set; const parts = x.parts;
    if (!Array.isArray(parts) || !parts.length || parts.length > 8 || !parts.every((p) => Array.isArray(p) && /^[A-Z0-9_;:.+-]{1,80}$/.test(p[0]) && Number.isInteger(p[1]) && p[1] > 0)) bad($t`Dieses Item kann der Wächter nicht beobachten`);
    const wish = Number(x.wish); if (!(wish > 0 && wish < 1e13)) bad($t`Der Wunschpreis fehlt`);
    const key = keyOf(parts);
    out.items[key] = { parts, name: text(x.name), cmd: text(x.cmd), q: Math.max(1, Math.min(1e7, Math.round(Number(x.q)) || 1)), ah: Boolean(x.ah), wish, on: Boolean(x.on) };
    if (Object.values(out.items).filter((i) => i.on).length > MAX_WATCHES) bad($t`Mehr als ${MAX_WATCHES} Items beobachtet der Wächter nicht. Schalte erst ein anderes aus.`);
  }
  return out;
}

/** Price of one unit, or null when a part has no offer right now. */
export function priceOf(item, book, bazaar = 'instant') {
  let sum = 0;
  for (const [id, n] of item.parts) {
    const b = book.buy(id); if (!b) return null;
    sum += (bazaar === 'order' && b.source === 'bazaar' && b.orderUnit ? b.orderUnit : b.unit) * n;
  }
  return sum;
}

/** History point: one per half hour as [time, price, lowest], older than a week is dropped. */
export function addPoint(list, price, now) {
  const h = (list || []).filter((p) => now - p[0] <= KEEP); const last = h.at(-1);
  if (last && Math.floor(last[0] / BUCKET) === Math.floor(now / BUCKET)) h[h.length - 1] = [last[0], price, Math.min(last[2], price)];
  else h.push([now, price, price]);
  return h;
}

export function inQuiet(s, d) {
  if (!s.quiet || s.from === s.to) return false;
  const m = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); const n = d.getHours() * 60 + d.getMinutes(); const a = m(s.from); const b = m(s.to);
  return a < b ? n >= a && n < b : n >= a || n < b;
}

/**
 * One check. `prices` has the unit price of every item whose source answered (null: no offer); an item that is missing in it
 * had no fresh price and is left alone. Returns the new state and what to report now.
 */
export function evaluate({ watch, state, prices, now = Date.now() }) {
  const s = watch.settings; const next = { ...state, items: { ...state.items }, missed: { ...state.missed } }; const hits = [];
  const hold = inQuiet(s, new Date(now)) || (state.snoozeUntil || 0) > now;
  for (const [key, st] of Object.entries(next.items)) if (!watch.items[key]) { const h = (st.h || []).filter((p) => now - p[0] <= KEEP); if (h.length) next.items[key] = { h }; else delete next.items[key]; }
  for (const key of Object.keys(next.missed)) if (!watch.items[key]?.on) delete next.missed[key];
  for (const [key, it] of Object.entries(watch.items)) {
    if (!(key in prices)) continue;
    const price = prices[key]; const st = { ...next.items[key], price, at: now };
    if (price != null) st.h = addPoint(st.h, price, now);
    if (st.wish !== it.wish) { st.wish = it.wish; st.told = null; } // a new wish price starts fresh
    if (!it.on) st.told = null;
    else if (price != null && price > it.wish) st.told = null; // above it again: the next time counts as new
    else if (price != null) {
      const since = now - (st.toldAt || 0);
      const due = !st.told || (s.repeat === 'hourly' && since >= HOUR - MIN);
      const jitter = !st.told && st.toldWish === it.wish && since < AGAIN;
      if (due && hold) next.missed[key] = Math.min(price, next.missed[key] ?? price);
      else if (due && !jitter) { hits.push({ key, ...it, price }); Object.assign(st, { told: true, toldAt: now, toldWish: it.wish }); }
    }
    next.items[key] = st;
  }
  // After the quiet time: also say what was cheap enough in between and is not any more.
  const gone = [];
  if (!hold) {
    for (const [key, low] of Object.entries(next.missed)) if (!(next.items[key]?.price <= watch.items[key].wish)) gone.push({ key, ...watch.items[key], price: low });
    next.missed = {};
  }
  return { state: next, hits, gone };
}
