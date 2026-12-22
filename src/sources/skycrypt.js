// SkyCrypt API (https://api.shiiyu.moe, docs at its root) as a profile source when no Hypixel key works.
// Needs a SkyCrypt API key (request it at sky.shiiyu.moe/dashboard/developer), sent in the x-api-key header.
// Rules from their API Policy (sky.shiiyu.moe/api-policy), which this file follows:
//  - only cached players: if nobody viewed the player on sky.shiiyu.moe lately you get 404 NOT_CACHED;
//  - look up a player only when asked, cache each response for at least 5 minutes, keep data at most 30 days;
//  - show "Data from SkyCrypt" with a link wherever the data is shown, and say we are not affiliated.
// The data comes in SkyCrypt's processed format; analysis/skycrypt-adapter.js turns it into Hypixel's shape.
import { $t } from '../../public/i18n.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getJson, HttpError } from './http.js';
import { cached } from '../cache.js';
import { CACHE_DIR } from '../config.js';

export const SKYCRYPT_DEFAULT_URL = 'https://api.shiiyu.moe/api';
const TTL = 5 * 60_000;

async function sc(cfg, p) {
  if (!cfg.skycryptKey) throw new HttpError($t`No SkyCrypt API key set. Add one in Settings.`, 401, 'skycrypt');
  const base = (cfg.skycryptUrl || SKYCRYPT_DEFAULT_URL).replace(/\/+$/, '');
  try {
    return await getJson(base + p, { headers: { 'x-api-key': cfg.skycryptKey }, timeoutMs: 30000 });
  } catch (e) {
    const msg = String(e.message || '');
    if (e.code === 'NOT_CACHED' || (e.status === 404 && /cached/i.test(msg))) {
      e.message = $t`SkyCrypt has no cached data for this player yet. Open your profile once on sky.shiiyu.moe, then load again.`;
    } else if (e.status === 401) {
      e.message = $t`SkyCrypt rejected the API key (${msg}). Check it in Settings.`;
    } else if (e.status === 429) {
      e.message = $t`SkyCrypt rate limit reached for this key. Wait a few minutes.`;
    }
    throw e;
  }
}

/** Selected profile (or profileId) stats: profile list, skills XP, SkyBlock XP, purse, bank, fairy souls. */
export const getScStats = (cfg, uuid, profileId = '') =>
  cached(`sc_stats_${uuid}_${profileId || 'sel'}`, TTL, () => sc(cfg, `/stats/${uuid}${profileId ? '/' + profileId : ''}`));
/** Gear, accessories, pets, dungeons, slayers, collections, minions, HOTM. */
export const getScCombined = (cfg, uuid, profileId) =>
  cached(`sc_combined_${uuid}_${profileId}`, TTL, () => sc(cfg, `/combined/${uuid}/${profileId}`));
/** Inventory tabs (inventory, ender chest, backpacks, bags, vault, museum). */
export const getScInventory = (cfg, uuid, profileId) =>
  cached(`sc_inventory_${uuid}_${profileId}`, TTL, () => sc(cfg, `/inventory/${uuid}/${profileId}`));

/** Their policy: keep SkyCrypt data at most 30 days. Drop older cache files. */
export async function pruneSkycryptCache(maxAgeMs = 30 * 24 * 3600_000) {
  const dir = path.join(CACHE_DIR, 'http');
  let files = [];
  try { files = await fs.readdir(dir); } catch { return 0; }
  let n = 0;
  for (const f of files.filter((x) => x.startsWith('sc_'))) {
    try {
      const st = await fs.stat(path.join(dir, f));
      if (Date.now() - st.mtimeMs > maxAgeMs) { await fs.unlink(path.join(dir, f)); n++; }
    } catch { /* gone */ }
  }
  return n;
}
