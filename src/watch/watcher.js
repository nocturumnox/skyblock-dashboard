#!/usr/bin/env node
// Preis-Wächter: runs in the background, also while the planner is closed. Checks the prices of the items you gave a wish price
// and reports with a desktop notification. It never buys anything. It quits by itself when there is nothing to watch.
// Needs no API key: Bazaar and auction prices are public.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.js';
import { getJson } from '../sources/http.js';
import { loadLowestBin } from '../sources/lowestbin.js';
import { buildPriceBook } from '../sources/prices.js';
import { loadWatch, loadState, saveState, evaluate, priceOf, isActive, inQuiet, WATCH_FILE, HOUR } from './store.js';
import { hitMessage, staleMessage, notify } from './messages.js';
import { codeStamp, watcherPid } from './service.js';
import { setLang } from '../../public/i18n.js';

const MIN = 60_000;

async function bazaar() {
  const b = await getJson('https://api.hypixel.net/v2/skyblock/bazaar');
  if (!b?.products || !Object.keys(b.products).length) throw new Error('empty bazaar');
  if (Date.now() - b.lastUpdated > 15 * MIN) throw new Error('old bazaar prices');
  return b;
}
async function auctions(cfg) {
  const r = await loadLowestBin(cfg);
  if (!r.source || r.stale || Date.now() - r.updated > 15 * MIN) throw new Error(`no fresh auction prices (${(r.failures || []).join(', ')})`);
  return r;
}

/** A set can have pieces from both markets, then it needs both. */
const needs = (it) => (it.parts.length > 1 ? ['bazaar', 'ah'] : [it.ah ? 'ah' : 'bazaar']);

/** One round. `src` can be replaced in tests. Never throws for a price source that is down. */
export async function check({ watch, state, cfg, now = Date.now(), src = { bazaar, auctions } }) {
  const list = Object.values(watch.items).filter((x) => x.on);
  const out = { ...state, down: { ...state.down } };
  // After the laptop slept the sources were not down, we just did not look.
  if (state.lastCheck && now - state.lastCheck > 3 * watch.settings.interval * MIN + MIN) out.down = {};
  const got = {};
  const ask = async (name, need, fn) => {
    if (!need) { delete out.down[name]; return; }
    try { got[name] = await fn(cfg); delete out.down[name]; } catch (e) { out.down[name] ||= { since: now }; out.down[name].why = e.message; console.warn(`[watch] ${name}: ${e.message}`); }
  };
  await Promise.all([ask('bazaar', list.some((x) => needs(x).includes('bazaar')), src.bazaar), ask('ah', list.some((x) => needs(x).includes('ah')), src.auctions)]);
  const book = buildPriceBook({ bazaar: got.bazaar, lowestBin: got.ah?.data });
  const prices = {};
  for (const [key, it] of Object.entries(watch.items)) if (it.on && needs(it).every((k) => got[k])) prices[key] = priceOf(it, book, watch.settings.bazaar);
  const r = evaluate({ watch, state: out, prices, now });
  r.state.lastCheck = now; if (Object.keys(got).length) r.state.lastOk = now;
  const messages = [];
  if (r.hits.length || r.gone.length) messages.push(hitMessage(r.hits, r.gone));
  const late = Object.entries(r.state.down).filter(([, d]) => !d.told && now - d.since >= HOUR);
  if (late.length && !inQuiet(watch.settings, new Date(now)) && !((state.snoozeUntil || 0) > now)) {
    messages.push(staleMessage(late.map(([k]) => k))); late.forEach(([, d]) => { d.told = true; });
  }
  // Without a price feed the auctions are read page by page (about 60 requests): then less often.
  r.state.slowAh = got.ah?.source === 'Hypixel auctions';
  return { state: r.state, messages, hits: r.hits };
}

const mtime = () => { try { return fs.statSync(WATCH_FILE).mtimeMs; } catch { return 0; } };

async function main() {
  const other = watcherPid(); if (other && other !== process.pid) { console.log(`[watch] already running (${other})`); return; }
  let state = { ...loadState(), pid: process.pid, code: codeStamp(), started: Date.now() }; saveState(state);
  const stop = () => { saveState({ ...state, pid: null }); process.exit(0); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
  console.log('[watch] started');
  let seen = 0; let due = 0;
  for (;;) {
    const m = mtime(); const changed = m !== seen; seen = m;
    const watch = loadWatch();
    if (!isActive(watch)) { console.log('[watch] nothing to watch'); break; }
    if (changed || Date.now() >= due) {
      const cfg = loadConfig(); setLang(cfg.lang);
      const r = await check({ watch, state, cfg });
      state = { ...r.state, snoozeUntil: state.snoozeUntil };
      for (const msg of r.messages) {
        try {
          await notify(msg, { sound: watch.settings.sound, onAction: (a) => { if (a === 'snooze') { state.snoozeUntil = Date.now() + HOUR; saveState(state); } } });
          state.notifyError = null;
        } catch (e) {
          console.error('[watch]', e.message); state.notifyError = e.message;
          for (const h of r.hits) if (state.items[h.key]) Object.assign(state.items[h.key], { told: null, toldAt: 0 }); // not seen by anyone: try again
        }
      }
      saveState(state);
      const since = Math.min(...Object.values(state.down).map((d) => d.since)); // a source just went away (or no network yet after login): look again soon
      due = Date.now() + (Date.now() - since < 10 * MIN ? 1 : Math.max(watch.settings.interval, state.slowAh ? 15 : 0)) * MIN;
    }
    await new Promise((res) => { setTimeout(res, 3000); });
  }
  saveState({ ...state, pid: null });
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main().then(() => process.exit(0), (e) => { console.error('[watch]', e); process.exit(1); });
