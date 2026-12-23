// Local server: JSON API + static UI. Zero npm dependencies (Node >= 20).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { $t, getLang, setLang } from '../public/i18n.js';
import { loadConfig, saveConfig, publicConfig, setKeyRejected } from './config.js';
import { ensureNeuRepo, loadNeu, NEU_DIR } from './sources/neu.js';
import { loadPrices, buildPriceBook } from './sources/prices.js';
import { lowestBinStatus, resetLowestBinState } from './sources/lowestbin.js';
import { demoProfiles, demoMuseum, demoGarden, demoElection, demoHistory, demoBazaar, DEMO_LOWEST_BIN, DEMO_UUID } from './demo/demo-data.js';
import { getProfiles, getCollectionsResource, getMuseum, getGarden, getElection } from './sources/hypixel.js';
import { saveWeekImage } from './pictures.js';
import { saveSnapshot, snapshotOf, historyReport } from './history.js';
import { pickProfile, summarizeMember, ownedIds } from './analysis/profile.js';
import { resolvePlayer } from './sources/mojang.js';
import { analyze } from './analysis/index.js';
import { itemList } from './analysis/items.js';
import { makeCoster, obtainInfo } from './analysis/obtain.js';
import { invalidate } from './cache.js';
import { getScStats, getScCombined, getScInventory, pruneSkycryptCache } from './sources/skycrypt.js';
import { fromSkycrypt } from './analysis/skycrypt-adapter.js';
import { watchRoutes, startWatcher } from './watch/api.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PUBLIC = path.join(ROOT, 'public');
let cfg = loadConfig(); setLang(cfg.lang);
let lastOwned = new Set();
let neu = null; let neuError = null; let neuLoading = null;

async function getNeu(force = false) {
  if (neu && !force) return neu;
  if (neuLoading) return neuLoading;
  neuLoading = (async () => {
    try {
      await ensureNeuRepo(cfg, { force });
      neu = await loadNeu(NEU_DIR);
      neuError = null;
      console.log(`[neu] ${neu.items.size} items loaded from ${NEU_DIR}`);
      return neu;
    } catch (e) { neuError = e.message; throw e; } finally { neuLoading = null; }
  })();
  return neuLoading;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };

function send(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBody(req, max = 1e5) {
  let s = ''; for await (const c of req) { s += c; if (s.length > max) throw new Error('Body too large'); }
  return s ? JSON.parse(s) : {};
}

function rememberOwned(profilesResp, uuid, wanted, n) {
  try {
    const { profile, member } = pickProfile(profilesResp, uuid, wanted);
    lastOwned = ownedIds(summarizeMember({ profile, member, uuid, name: '', neu: n }));
  } catch { lastOwned = new Set(); }
}

async function getPrices(demo) {
  const live = await loadPrices(cfg);
  if (!demo || live.stats.bazaar || live.stats.lowestBin) return live;
  return buildPriceBook({ bazaar: demoBazaar(), lowestBin: DEMO_LOWEST_BIN, itemsResource: null,
    warnings: [$t`live prices unreachable, showing offline sample prices`] });
}

// Hypixel first when a key is set; SkyCrypt (cached data, its own key) when there is no Hypixel key or it fails.
async function loadProfileData(uuid, wanted, n) {
  let hypixelError = null;
  if (cfg.apiKey) {
    try {
      const profilesResp = await getProfiles(uuid, cfg.apiKey);
      const profileId = pickProfile(profilesResp, uuid, wanted).profile.profile_id;
      const [museumResp, gardenResp] = await Promise.all([
        getMuseum(profileId, cfg.apiKey).catch((e) => { console.warn('[museum]', e.message); return null; }),
        getGarden(profileId, cfg.apiKey).catch((e) => { console.warn('[garden]', e.message); return null; }),
      ]);
      if (cfg.apiKeyRejectedAt) cfg = setKeyRejected(false);
      return { profilesResp, museumResp, gardenResp, source: 'hypixel' };
    } catch (e) {
      if (e.status === 403 && !cfg.apiKeyRejectedAt) cfg = setKeyRejected(true);
      if (!cfg.skycryptKey) throw e;
      hypixelError = e.message;
      console.warn('[hypixel] falling back to SkyCrypt:', e.message);
    }
  }
  if (!cfg.skycryptKey) throw Object.assign(new Error($t`No API key set. Add a Hypixel or SkyCrypt API key in Settings.`), { status: 401 });
  let stats = await getScStats(cfg, uuid);
  if (wanted && stats.profile_cute_name?.toLowerCase() !== wanted.toLowerCase()) {
    const p = (stats.profiles || []).find((x) => x.cute_name?.toLowerCase() === wanted.toLowerCase());
    if (p) stats = await getScStats(cfg, uuid, p.profile_id);
  }
  const [combined, inventory] = await Promise.all([
    getScCombined(cfg, uuid, stats.profile_id),
    getScInventory(cfg, uuid, stats.profile_id).catch((e) => { console.warn('[skycrypt inventory]', e.message); return null; }),
  ]);
  const { profilesResp, museumResp } = fromSkycrypt({ stats, combined, inventory, uuid, neu: n });
  return { profilesResp, museumResp, source: 'skycrypt', note: hypixelError ? $t`Hypixel key failed (${hypixelError}), showing SkyCrypt data.` : null };
}

const routes = {
  'GET /api/status': async () => ({ config: publicConfig(cfg), neu: neu ? { items: neu.items.size } : null, neuError, neuLoading: Boolean(neuLoading), lowestBin: lowestBinStatus() }),
  'POST /api/config': async (req) => { cfg = saveConfig(await readBody(req)); setLang(cfg.lang); return publicConfig(cfg); },
  'POST /api/week-image': async (req) => {
    // JSON only: another website open in a browser cannot send that here without asking first
    if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw Object.assign(new Error($t`JSON expected`), { status: 415 });
    return saveWeekImage(await readBody(req, 8e6));
  },
  'POST /api/refresh': async () => { invalidate(''); resetLowestBinState(); await getNeu(true); return { ok: true, items: neu.items.size }; },
  'GET /api/player': async (req, url) => {
    const q = url.searchParams.get('name') || cfg.username;
    const wanted = url.searchParams.get('profile') || cfg.profile;
    if (String(q).toLowerCase() === 'demo') {
      const [n, prices, collectionsResource, electionResp] = await Promise.all([getNeu(), getPrices(true), getCollectionsResource().catch(() => null), getElection().catch(() => demoElection())]);
      const out = analyze({ profilesResp: demoProfiles(), museumResp: demoMuseum(), gardenResp: demoGarden(), electionResp, uuid: DEMO_UUID, name: 'Demo', wantedProfile: '', neu: n, prices, collectionsResource, cfg });
      out.summary.demo = true;
      out.history = historyReport(demoHistory(snapshotOf(out))); // sample history, never saved
      rememberOwned(demoProfiles(), DEMO_UUID, '', n);
      return out;
    }
    const { uuid, name } = await resolvePlayer(q);
    const [n, prices, collectionsResource, electionResp] = await Promise.all([getNeu(), loadPrices(cfg), getCollectionsResource().catch(() => null), getElection().catch((e) => { console.warn('[election]', e.message); return null; })]);
    const { profilesResp, museumResp, gardenResp = null, source, note } = await loadProfileData(uuid, wanted, n);
    const out = analyze({ profilesResp, museumResp, gardenResp, electionResp, uuid, name, wantedProfile: wanted, neu: n, prices, collectionsResource, cfg });
    try { out.history = historyReport(saveSnapshot(uuid, out.summary.profileId, snapshotOf(out))); } catch (e) { console.warn('[history]', e.message); out.history = historyReport([]); }
    out.summary.source = source;
    if (note) out.summary.sourceNote = note;
    rememberOwned(profilesResp, uuid, wanted, n);
    return out;
  },
  'GET /api/items': async (req, url) => {
    const [n, prices] = await Promise.all([getNeu(), getPrices(url.searchParams.get('demo') === '1')]);
    return itemList({ neu: n, prices, coster: makeCoster(n, prices), owned: lastOwned });
  },
  'GET /api/item': async (req, url) => {
    const [n, prices] = await Promise.all([getNeu(), getPrices(url.searchParams.get('demo') === '1')]);
    const id = (url.searchParams.get('id') || '').toUpperCase();
    if (!n.item(id) && !prices.buy(id)) throw Object.assign(new Error($t`Unknown item ${id}`), { status: 404 });
    return obtainInfo(id, n, prices, makeCoster(n, prices, lastOwned), { owned: lastOwned });
  },
  'GET /api/search': async (req, url) => {
    const n = await getNeu();
    const q = (url.searchParams.get('q') || '').toLowerCase().trim();
    if (q.length < 2) return [];
    const res = [];
    for (const it of n.items.values()) {
      if (it.name.toLowerCase().includes(q) || it.id.toLowerCase().includes(q)) res.push({ id: it.id, name: it.name, rarity: it.rarity, type: it.type });
      if (res.length >= 25) break;
    }
    return res;
  },
};

Object.assign(routes, watchRoutes({ getNeu, getPrices, readBody }));

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const key = `${req.method} ${url.pathname}`;
  if (routes[key]) {
    // Other websites in your browser must not change anything here.
    const from = req.headers.origin;
    if (req.method !== 'GET' && from && from !== `http://${req.headers.host}`) { send(res, 403, { error: 'Not allowed from another site' }); return; }
    try { send(res, 200, await routes[key](req, url)); } catch (e) {
      console.error(`[api] ${key}:`, e.message);
      send(res, e.status && e.status >= 400 && e.status < 600 ? e.status : 500, { error: e.message });
    }
    return;
  }
  let p = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!p.startsWith(PUBLIC)) { res.writeHead(403); res.end(); return; }
  fs.readFile(p, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    // The page must know its language before the first script runs.
    res.end(p.endsWith('.html') ? String(data).replace(/<html lang="\w+">/, `<html lang="${getLang()}">`) : data);
  });
});

const args = process.argv.slice(2);
if (args.includes('--refresh-neu')) {
  await getNeu(true);
  if (args.includes('--exit')) process.exit(0);
}
server.listen(cfg.port, '127.0.0.1', () => {
  console.log(`SkyBlock Dashboard on http://127.0.0.1:${cfg.port}`);
  getNeu().catch((e) => console.error('[neu] initial load failed:', e.message));
  pruneSkycryptCache().catch(() => {});
  startWatcher();
});
