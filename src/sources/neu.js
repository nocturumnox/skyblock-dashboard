// NotEnoughUpdates item repo (github.com/NotEnoughUpdates/NotEnoughUpdates-REPO):
// every SkyBlock item with lore, crafting/forge recipes, NPC shops, mob drops, wiki links
// (rewritten to the Fandom wiki by src/lib/wiki.js),
// plus constants (skill XP tables, accessory upgrade chains, minion tiers, museum, pets).
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { CACHE_DIR } from '../config.js';
import { wikiLink } from '../lib/wiki.js';

export const NEU_DIR = process.env.SBD_NEU_DIR || path.join(CACHE_DIR, 'neu-repo');

export const stripColor = (s) => String(s ?? '').replace(/§./g, '');
const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'DIVINE', 'SPECIAL', 'VERY SPECIAL', 'ULTIMATE', 'ADMIN'];

async function download(cfg) {
  const tmp = NEU_DIR + '.tmp';
  await fsp.rm(tmp, { recursive: true, force: true });
  await fsp.mkdir(tmp, { recursive: true });
  const res = await fetch(cfg.neuRepoTarball, { headers: { 'User-Agent': 'skyblock-dashboard/0.1' } });
  if (!res.ok) throw new Error(`NEU repo download failed: HTTP ${res.status}`);
  const tar = spawn('tar', ['-xz', '--strip-components=1', '-C', tmp], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  tar.stderr.on('data', (d) => { err += d; });
  const done = new Promise((ok, bad) => tar.on('close', (c) => (c === 0 ? ok() : bad(new Error('tar: ' + err)))));
  await pipeline(Readable.fromWeb(res.body), tar.stdin);
  await done;
  await fsp.rm(NEU_DIR, { recursive: true, force: true });
  await fsp.rename(tmp, NEU_DIR);
  await fsp.writeFile(path.join(NEU_DIR, '.downloaded'), new Date().toISOString());
}

export async function ensureNeuRepo(cfg, { force = false } = {}) {
  if (process.env.SBD_NEU_DIR) return { dir: NEU_DIR, fresh: false };
  let age = Infinity;
  try { age = Date.now() - fs.statSync(path.join(NEU_DIR, '.downloaded')).mtimeMs; } catch { /* none */ }
  if (force || age > cfg.neuRefreshHours * 3600_000) {
    try { await download(cfg); return { dir: NEU_DIR, fresh: true }; } catch (e) {
      if (age === Infinity) throw e;
      console.warn('[neu] refresh failed, using cached copy:', e.message);
    }
  }
  return { dir: NEU_DIR, fresh: false };
}

function parseIdCount(s) {
  if (!s) return null;
  const str = String(s);
  const i = str.lastIndexOf(':');
  if (i <= 0) return { id: str, count: 1 };
  const n = Number(str.slice(i + 1));
  return Number.isFinite(n) ? { id: str.slice(0, i), count: n } : { id: str, count: 1 };
}

function gridToInputs(grid) {
  const acc = new Map();
  for (const k of ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3']) {
    const p = parseIdCount(grid[k]);
    if (p && p.id) acc.set(p.id, (acc.get(p.id) || 0) + p.count);
  }
  return [...acc].map(([id, count]) => ({ id, count }));
}

function parseRarityType(lore) {
  const lines = lore.map(stripColor).map((s) => s.trim()).filter(Boolean);
  const last = lines[lines.length - 1] || '';
  // e.g. "LEGENDARY FISHING ROD", "a SPECIAL a" (obfuscated), "RARE ACCESSORY"
  const clean = last.replace(/^a /, '').replace(/ a$/, '').trim();
  for (const r of [...RARITIES].sort((a, b) => b.length - a.length)) {
    if (clean.startsWith(r)) return { rarity: r, type: clean.slice(r.length).trim() };
  }
  return { rarity: null, type: clean };
}

function parseStats(lore) {
  const stats = {};
  for (const raw of lore) {
    const m = stripColor(raw).match(/^([A-Za-z' ]+): ([+-]?[\d,.]+)(%?)/);
    if (m && !/Gemstones|Damage Dealt|Cooldown|Mana Cost/.test(m[1])) stats[m[1].trim()] = Number(m[2].replace(/,/g, ''));
  }
  return stats;
}

function parseRequirements(lore) {
  const reqs = [];
  for (const raw of lore) {
    const s = stripColor(raw).replace(/^[❣☠✖]\s*/, '');
    const m = s.match(/^Requires (.+?)\.?$/);
    if (m) reqs.push(m[1]);
  }
  return reqs;
}

export async function loadNeu(dir = NEU_DIR) {
  const itemsDir = path.join(dir, 'items');
  const files = await fsp.readdir(itemsDir);
  const items = new Map();
  const npcSells = new Map(); // itemId -> [{npc, npcName, island, cost:[{id,count}]}]
  const drops = new Map();    // itemId -> [{mobId, mob, chance, extra}]
  const raw = await Promise.all(files.filter((f) => f.endsWith('.json')).map(async (f) => {
    try { return JSON.parse(await fsp.readFile(path.join(itemsDir, f), 'utf8')); } catch { return null; }
  }));
  for (const d of raw) {
    if (!d?.internalname) continue;
    const lore = d.lore || [];
    const { rarity, type } = parseRarityType(lore);
    const recipes = [];
    if (d.recipe) recipes.push({ type: 'crafting', inputs: gridToInputs(d.recipe), count: Number(d.recipe.count) || 1 });
    for (const r of d.recipes || []) {
      if (r.type === 'crafting' || (!r.type && r.A1 !== undefined)) {
        const out = r.overrideOutputId || d.internalname;
        if (out === d.internalname) recipes.push({ type: 'crafting', inputs: gridToInputs(r), count: Number(r.count) || 1 });
      } else if (r.type === 'forge') {
        recipes.push({ type: 'forge', inputs: (r.inputs || []).map(parseIdCount).filter(Boolean), count: Number(r.count) || 1, duration: r.duration || 0 });
      } else if (r.type === 'npc_shop') {
        const res = parseIdCount(r.result);
        if (!res) continue;
        const list = npcSells.get(res.id) || [];
        list.push({ npc: d.internalname, npcName: stripColor(d.displayname), island: d.island || null, count: res.count,
          cost: (r.cost || []).map(parseIdCount).filter(Boolean) });
        npcSells.set(res.id, list);
      } else if (r.type === 'trade') {
        const res = parseIdCount(r.result); const cost = parseIdCount(r.cost);
        if (res && cost) recipes.push({ type: 'trade', inputs: [cost], count: res.count || 1 });
      } else if (r.type === 'drops') {
        for (const dr of r.drops || []) {
          const p = parseIdCount(dr.id);
          if (!p) continue;
          const list = drops.get(p.id) || [];
          list.push({ mobId: d.internalname, mob: stripColor(r.name || d.displayname), chance: dr.chance || '?',
            extra: (r.extra || []).map(stripColor) });
          drops.set(p.id, list);
        }
      }
    }
    items.set(d.internalname, {
      id: d.internalname,
      name: stripColor(d.displayname),
      rarity,
      type,
      lore: lore.map(stripColor),
      stats: parseStats(lore),
      requirements: parseRequirements(lore),
      crafttext: stripColor(d.crafttext || ''),
      wiki: wikiLink(d.info, stripColor(d.displayname)),
      island: d.island || null,
      recipes,
    });
  }
  const constants = {};
  for (const name of ['leveling', 'misc', 'museum', 'pets', 'parents', 'fairy_souls', 'essencecosts', 'bestiary', 'garden', 'hotmlayout', 'hotflayout', 'attribute_shards', 'petnums', 'reforges', 'reforgestones', 'gemstones', 'gemstonecosts']) {
    try { constants[name] = JSON.parse(await fsp.readFile(path.join(dir, 'constants', name + '.json'), 'utf8')); } catch { constants[name] = {}; }
  }
  return {
    items, npcSells, drops, constants,
    item: (id) => items.get(id) || null,
    name: (id) => items.get(id)?.name || prettyId(id),
  };
}

export function prettyId(id) {
  return String(id).split(/[_;]/).map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(' ');
}
