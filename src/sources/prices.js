// Prices: Bazaar (Hypixel), AH lowest BIN (see lowestbin.js for the feeds and fallbacks), NPC sell (Hypixel items resource).
import { $t } from '../../public/i18n.js';
import { getBazaar, getItemsResource } from './hypixel.js';
import { loadLowestBin } from './lowestbin.js';

const ago = (t) => { const m = Math.round((Date.now() - t) / 60_000); return m < 90 ? $t`${m} min ago` : $t`${Math.round(m / 60)} h ago`; };

export async function loadPrices(cfg) {
  const warnings = [];
  const [bz, bin, items] = await Promise.all([
    getBazaar().catch((e) => { warnings.push($t`Bazaar: ${e.message}`); return null; }),
    loadLowestBin(cfg).then((r) => {
      // Only complain when it changes what you see: no live AH prices at all.
      if (!r.source) warnings.push($t`AH prices unavailable (${r.failures.join(', ')}). Items only sold on the AH show no price.`);
      else if (r.stale) warnings.push($t`AH prices are from ${ago(r.updated)} (live feeds down: ${r.failures.join(', ')})`);
      return r.data;
    }),
    getItemsResource().catch((e) => { warnings.push($t`Items resource: ${e.message}`); return null; }),
  ]);
  return buildPriceBook({ bazaar: bz, lowestBin: bin, itemsResource: items, warnings });
}

export function buildPriceBook({ bazaar, lowestBin, itemsResource, warnings = [] }) {
  const bz = new Map();
  for (const [id, p] of Object.entries(bazaar?.products || {})) {
    const q = p.quick_status || {};
    // buy_summary = sell offers (what you pay to insta-buy); sell_summary = buy orders (what you get insta-selling).
    const instaBuy = p.buy_summary?.[0]?.pricePerUnit ?? q.buyPrice ?? 0;
    const instaSell = p.sell_summary?.[0]?.pricePerUnit ?? q.sellPrice ?? 0;
    if (!instaBuy && !instaSell) continue;
    bz.set(id, { instaBuy, instaSell, buyWeek: q.buyMovingWeek || 0, sellWeek: q.sellMovingWeek || 0 });
  }
  const bin = new Map(Object.entries(lowestBin || {}).filter(([, v]) => typeof v === 'number'));
  const npc = new Map();
  const tradeable = new Map();
  for (const it of itemsResource?.items || []) {
    if (it.npc_sell_price) npc.set(it.id, it.npc_sell_price);
    tradeable.set(it.id, it);
  }
  return {
    warnings,
    updated: Date.now(),
    bazaar: (id) => bz.get(id) || null,
    lowestBin: (id) => bin.get(id) ?? null,
    npcSell: (id) => npc.get(id) ?? null,
    hypixelItem: (id) => tradeable.get(id) || null,
    /** Cheapest way to simply BUY one unit right now. */
    buy(id) {
      const b = bz.get(id);
      if (b && b.instaBuy) return { source: 'bazaar', unit: b.instaBuy, orderUnit: b.instaSell || null };
      const l = bin.get(id);
      if (l != null) return { source: 'ah', unit: l };
      return null;
    },
    stats: { bazaar: bz.size, lowestBin: bin.size, npc: npc.size },
  };
}
