// The planner's side of the Preis-Wächter: GET /api/watch, POST /api/watch, POST /api/watch/test.
import { loadWatch, saveWatch, loadState, change, keyOf, priceOf, isActive, DEFAULT_SETTINGS } from './store.js';
import { sync, serviceInfo } from './service.js';
import { notify, testMessage } from './messages.js';
import { $t } from '../../public/i18n.js';

/** The Items list names shards and enchants by their item id, the Bazaar has its own ids for them. */
function priceId(id, neu, prices) {
  if (prices.buy(id)) return id;
  const shard = (neu.constants.attribute_shards?.attributes || []).find((a) => a.internalName === id)?.bazaarName;
  const [base, lv] = String(id).split(';');
  return [shard, lv && `ENCHANTMENT_${base}_${lv}`].find((x) => x && prices.buy(x)) || id;
}

// The sample profile has its own list in memory: nothing is saved, nothing runs in the background.
let demo = { paused: false, settings: { ...DEFAULT_SETTINGS }, items: {} };
function demoHistory(key, price, now) {
  let x = [...key].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); const rnd = () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 2 ** 32; };
  const h = []; let v = 1; for (let i = 0; i <= 84; i++) { h.unshift([now - i * 7_200_000, price * v, price * v]); v = Math.min(1.25, Math.max(0.85, v * (1 + (rnd() - 0.48) * 0.035))); }
  return h;
}

let serviceError = null;
const settle = (w) => sync(w).then(() => { serviceError = null; }, (e) => { serviceError = e.message; console.error('[watch] service:', e.message); });
export const startWatcher = () => settle(loadWatch());

export function watchRoutes({ getNeu, getPrices, readBody }) {
  const view = (w, s, extra) => ({ paused: w.paused, settings: w.settings, now: Date.now(), lastCheck: s.lastCheck || null, lastOk: s.lastOk || null, down: s.down || {}, snoozeUntil: s.snoozeUntil || null, notifyError: s.notifyError || null,
    items: Object.fromEntries(Object.entries(w.items).map(([k, x]) => { const st = s.items[k] || {}; return [k, { ...x, price: st.price ?? null, at: st.at || null, h: st.h || [] }]; })), ...extra });
  async function demoView() {
    const now = Date.now(); const prices = await getPrices(true); const items = {};
    for (const [k, x] of Object.entries(demo.items)) { const price = priceOf(x, prices, demo.settings.bazaar); items[k] = { price, at: now, h: price ? demoHistory(k, price, now) : [] }; }
    return view(demo, { items, lastCheck: now, lastOk: now }, { demo: true, running: isActive(demo) });
  }
  const realView = async () => view(loadWatch(), loadState(), { ...(await serviceInfo()), serviceError });
  return {
    'GET /api/watch': (req, url) => (url.searchParams.get('demo') === '1' ? demoView() : realView()),
    'POST /api/watch': async (req, url) => {
      const body = await readBody(req); const isDemo = url.searchParams.get('demo') === '1'; let key = null;
      if (body.set) {
        const old = (isDemo ? demo : loadWatch()).items;
        if (Array.isArray(body.set.parts) && !old[body.set.key]) { const [n, p] = await Promise.all([getNeu(), getPrices(isDemo)]); body.set.parts = body.set.parts.map((x) => (Array.isArray(x) ? [priceId(x[0], n, p), x[1]] : x)); }
        else if (old[body.set.key]) body.set.parts = old[body.set.key].parts;
      }
      if (isDemo) { demo = change(demo, body); if (body.set) key = keyOf(body.set.parts); return { ...(await demoView()), key }; }
      const w = change(loadWatch(), body); saveWatch(w); if (body.set) key = keyOf(body.set.parts);
      await settle(w);
      return { ...(await realView()), key };
    },
    'POST /api/watch/test': async (req, url) => {
      const s = url.searchParams.get('demo') === '1' ? demo.settings : loadWatch().settings;
      try { await notify(testMessage(), { sound: s.sound }); } catch (e) { throw Object.assign(new Error($t`Dein Desktop hat die Meldung nicht angenommen (${e.message}). Läuft ein Dienst für Meldungen, zum Beispiel dunst?`), { status: 502 }); }
      return { ok: true };
    },
  };
}
