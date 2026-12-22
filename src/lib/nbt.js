// Minimal NBT reader for Hypixel inventory blobs (base64 → gzip → big-endian NBT).
import zlib from 'node:zlib';

export function parseNbt(buf) {
  let o = 0;
  const u8 = () => buf.readUInt8(o++);
  const i16 = () => { const v = buf.readInt16BE(o); o += 2; return v; };
  const u16 = () => { const v = buf.readUInt16BE(o); o += 2; return v; };
  const i32 = () => { const v = buf.readInt32BE(o); o += 4; return v; };
  const i64 = () => { const v = buf.readBigInt64BE(o); o += 8; return Number(v); };
  const f32 = () => { const v = buf.readFloatBE(o); o += 4; return v; };
  const f64 = () => { const v = buf.readDoubleBE(o); o += 8; return v; };
  const str = () => { const n = u16(); const s = buf.toString('utf8', o, o + n); o += n; return s; };
  function payload(t) {
    switch (t) {
      case 1: return buf.readInt8(o++);
      case 2: return i16();
      case 3: return i32();
      case 4: return i64();
      case 5: return f32();
      case 6: return f64();
      case 7: { const n = i32(); const v = buf.subarray(o, o + n); o += n; return v; }
      case 8: return str();
      case 9: { const et = u8(); const n = i32(); const a = []; for (let i = 0; i < n; i++) a.push(payload(et)); return a; }
      case 10: {
        const obj = {};
        for (;;) { const ct = u8(); if (ct === 0) break; const name = str(); obj[name] = payload(ct); }
        return obj;
      }
      case 11: { const n = i32(); const a = []; for (let i = 0; i < n; i++) a.push(i32()); return a; }
      case 12: { const n = i32(); const a = []; for (let i = 0; i < n; i++) a.push(i64()); return a; }
      default: throw new Error(`Unknown NBT tag ${t} at ${o}`);
    }
  }
  const t = u8();
  if (t !== 10) throw new Error('NBT root is not a compound');
  str();
  return payload(10);
}

/** Decode a Hypixel inventory "data" string into simplified items. */
export function decodeInventory(b64) {
  if (!b64) return [];
  let buf = Buffer.from(b64, 'base64');
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
  const root = parseNbt(buf);
  // Farming and hunting toolkit slots hold one bare ExtraAttributes compound instead of an inventory list.
  const list = root.i || (root.id ? [{ Count: 1, tag: { ExtraAttributes: root } }] : []);
  return list.map(simplifyItem).filter(Boolean);
}

export function simplifyItem(it) {
  if (!it || !it.tag) return null;
  const ea = it.tag.ExtraAttributes || {};
  if (!ea.id) return null;
  let id = ea.id;
  if (id === 'PET' && ea.petInfo) {
    try { const p = JSON.parse(ea.petInfo); id = `${p.type};${tierIndex(p.tier)}`; } catch { /* keep */ }
  }
  return {
    id,
    count: it.Count || 1,
    name: (it.tag.display?.Name || '').replace(/§./g, ''),
    recomb: Boolean(ea.rarity_upgrades),
    stars: ea.upgrade_level || ea.dungeon_item_level || 0,
    enchants: ea.enchantments || {},
    reforge: ea.modifier || null,
    gems: gemSlots(ea.gems),
    gemsUnlocked: ea.gems?.unlocked_slots || [],
    dummies: ea.farming_for_dummies_count || 0,
    drillEngine: ea.drill_part_engine ? String(ea.drill_part_engine).toUpperCase() : null,
    boosters: ea.boosters ? JSON.stringify(ea.boosters).toLowerCase() : '',
    lore: (it.tag.display?.Lore || []).map((s) => s.replace(/§./g, '')),
  };
}

// { PERIDOT_0: 'FINE' } from both old (string) and new ({ quality }) formats.
function gemSlots(gems) {
  const out = {};
  for (const [slot, v] of Object.entries(gems || {})) {
    if (slot === 'unlocked_slots' || slot.endsWith('_gem')) continue;
    const q = typeof v === 'string' ? v : v?.quality;
    if (q) out[slot] = q;
  }
  return out;
}

const TIERS = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
export const tierIndex = (t) => Math.max(0, TIERS.indexOf(t));
