// Auction House lowest BIN prices, with fallbacks so one dead feed doesn't blank out AH prices.
//
// Order tried (first one that answers with real data wins, result cached 5 min):
//   1. cfg.lowestBinUrl           default moulberry.codes/lowestbin.json (NEU's feed)
//   2. cfg.lowestBinFallbacks     default lb.tricked.pro/lowestbins (Tricked's public feed)
//   3. Hypixel's keyless /v2/skyblock/auctions, computed locally (slowest, ~60 pages)
// If all of them fail, the last good result saved on disk is used, however old, and flagged as stale.
// A source that failed is skipped for a few minutes so a dead host doesn't slow every refresh.
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { getJson } from './http.js';
import { cached } from '../cache.js';
import { CACHE_DIR } from '../config.js';
import { parseNbt, tierIndex } from '../lib/nbt.js';

const TTL = 5 * 60_000;
const COOLDOWN = 10 * 60_000;
const MIN_ITEMS = 100; // a "working" feed has thousands of items; fewer means an error page or empty body
const LAST_GOOD = path.join(CACHE_DIR, 'lowestbin-lastgood.json');
const TIERS = new Set(['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC']);

const failedAt = new Map(); // source name -> time of last failure
let status = { source: null, items: 0, updated: null, stale: false, failures: [] };
export const lowestBinStatus = () => status;

const hostOf = (url) => { try { return new URL(url).host; } catch { return url; } };

/**
 * Map feed keys to NEU internal names (what the rest of the app uses).
 * Moulberry already uses NEU names. Tricked's feed uses dashes:
 *   ENCHANTED_BOOK-SHARPNESS-6 -> SHARPNESS;6     PET-ENDER_DRAGON-LEGENDARY -> ENDER_DRAGON;4
 *   RUNE-MUSIC-1 -> MUSIC_RUNE;1                  anything else is kept as is.
 */
export function neuKey(key) {
  if (!key.includes('-')) return key;
  const parts = key.split('-');
  if (parts[0] === 'ENCHANTED_BOOK' && parts.length === 3) return `${parts[1]};${parts[2]}`;
  if (parts[0] === 'RUNE' && parts.length === 3) return `${parts[1]}_RUNE;${parts[2]}`;
  const last = parts[parts.length - 1];
  if (TIERS.has(last)) {
    const type = parts.slice(parts[0] === 'PET' ? 1 : 0, -1).join('-');
    if (type) return `${type};${tierIndex(last)}`;
  }
  return key;
}

/** Clean a feed body into { NEU_ID: price }. Keeps the cheaper price if two keys map to one id. */
export function normalizeLowestBin(body) {
  const out = {};
  if (!body || typeof body !== 'object' || Array.isArray(body)) return out;
  for (const [k, v] of Object.entries(body)) {
    const price = Number(v);
    if (!Number.isFinite(price) || price <= 0) continue;
    for (const id of new Set([k, neuKey(k)])) {
      if (!(id in out) || price < out[id]) out[id] = price;
    }
  }
  return out;
}

/** NEU id for one auctioned item (decoded item_bytes), or null. */
export function auctionItemId(b64) {
  let buf = Buffer.from(b64, 'base64');
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
  const it = parseNbt(buf).i?.[0];
  const ea = it?.tag?.ExtraAttributes;
  if (!ea?.id) return null;
  const count = it.Count || 1;
  if (ea.id === 'PET' && ea.petInfo) {
    try { const p = JSON.parse(ea.petInfo); return { id: `${p.type};${tierIndex(p.tier)}`, count }; } catch { return null; }
  }
  if (ea.id === 'ENCHANTED_BOOK' && ea.enchantments) {
    const e = Object.entries(ea.enchantments);
    return e.length === 1 ? { id: `${e[0][0].toUpperCase()};${e[0][1]}`, count } : { id: 'ENCHANTED_BOOK', count };
  }
  if ((ea.id === 'RUNE' || ea.id === 'UNIQUE_RUNE') && ea.runes) {
    const r = Object.entries(ea.runes);
    if (r.length === 1) return { id: `${r[0][0].toUpperCase()}_RUNE;${r[0][1]}`, count };
  }
  return { id: ea.id, count };
}

/** Lowest BIN per item from Hypixel's public auction pages. `fetchPage(n)` is injectable for tests. */
export async function computeFromHypixel({
  fetchPage = (n) => getJson(`https://api.hypixel.net/v2/skyblock/auctions?page=${n}`, { timeoutMs: 30_000 }),
  concurrency = 4,
} = {}) {
  const first = await fetchPage(0);
  if (first?.success === false || !Array.isArray(first?.auctions)) throw new Error('unexpected auctions response');
  const total = Math.min(Number(first.totalPages) || 1, 200);
  const out = {};
  const add = (page) => {
    for (const a of page?.auctions || []) {
      if (!a.bin || a.claimed || !a.item_bytes) continue;
      let item;
      try { item = auctionItemId(a.item_bytes); } catch { continue; }
      if (!item) continue;
      const unit = a.starting_bid / item.count;
      if (unit > 0 && (!(item.id in out) || unit < out[item.id])) out[item.id] = unit;
    }
  };
  add(first);
  let next = 1;
  let pageErrors = 0;
  const worker = async () => {
    while (next < total) {
      const n = next++;
      try { add(await fetchPage(n)); } catch { pageErrors++; }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  if (pageErrors > total / 4) throw new Error(`${pageErrors} of ${total} auction pages failed`);
  return out;
}

function sourcesFor(cfg) {
  const list = [];
  const seen = new Set();
  for (const url of [cfg.lowestBinUrl, ...(cfg.lowestBinFallbacks || [])]) {
    if (!url || seen.has(url)) continue;
    seen.add(url);
    list.push({ name: hostOf(url), fetch: () => getJson(url, { timeoutMs: 15_000 }) });
  }
  if (cfg.computeLowestBin !== false) list.push({ name: 'Hypixel auctions', fetch: () => computeFromHypixel() });
  return list;
}

async function fetchChain(cfg, sources = sourcesFor(cfg)) {
  const failures = [];
  const now = Date.now();
  const ready = sources.filter((s) => !(now - (failedAt.get(s.name) || 0) < COOLDOWN));
  // If everything is cooling down, try them all anyway rather than give up.
  for (const s of ready.length ? ready : sources) {
    try {
      const data = normalizeLowestBin(await s.fetch());
      const items = Object.keys(data).length;
      if (items < MIN_ITEMS) throw new Error(`only ${items} prices`);
      failedAt.delete(s.name);
      return { source: s.name, data, failures, t: Date.now() };
    } catch (e) {
      failedAt.set(s.name, Date.now());
      failures.push(`${s.name}: ${e.message}`);
    }
  }
  throw Object.assign(new Error(failures.join(', ') || 'no sources configured'), { failures });
}

/**
 * Returns { data, source, stale, failures, updated }. Never throws: with nothing usable,
 * data is {} and `failures` says why.
 */
export async function loadLowestBin(cfg, { sources } = {}) {
  try {
    const r = await cached('lowestbin_v2', TTL, async () => {
      const got = await fetchChain(cfg, sources);
      fs.mkdir(CACHE_DIR, { recursive: true })
        .then(() => fs.writeFile(LAST_GOOD, JSON.stringify(got)))
        .catch(() => { /* best effort */ });
      return got;
    });
    status = { source: r.source, items: Object.keys(r.data).length, updated: r.t, stale: Date.now() - r.t > TTL * 2, failures: r.failures };
    return { ...r, stale: status.stale, updated: r.t };
  } catch (e) {
    const failures = e.failures || [e.message];
    try {
      const saved = JSON.parse(await fs.readFile(LAST_GOOD, 'utf8'));
      status = { source: saved.source, items: Object.keys(saved.data).length, updated: saved.t, stale: true, failures };
      return { data: saved.data, source: saved.source, stale: true, failures, updated: saved.t };
    } catch {
      status = { source: null, items: 0, updated: null, stale: false, failures };
      return { data: {}, source: null, stale: false, failures, updated: null };
    }
  }
}

export function resetLowestBinState() { failedAt.clear(); status = { source: null, items: 0, updated: null, stale: false, failures: [] }; }
