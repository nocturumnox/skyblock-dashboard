// Tiny memory + disk JSON cache with TTL, so restarts don't hammer the APIs.
import fs from 'node:fs/promises';
import path from 'node:path';
import { CACHE_DIR } from './config.js';

const mem = new Map();
const inflight = new Map();

function file(key) {
  return path.join(CACHE_DIR, 'http', key.replace(/[^a-zA-Z0-9_.-]/g, '_') + '.json');
}

export async function cached(key, ttlMs, fn, { disk = true } = {}) {
  const now = Date.now();
  const m = mem.get(key);
  if (m && now - m.t < ttlMs) return m.v;
  if (disk && !m) {
    try {
      const raw = JSON.parse(await fs.readFile(file(key), 'utf8'));
      if (now - raw.t < ttlMs) { mem.set(key, raw); return raw.v; }
    } catch { /* miss */ }
  }
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    try {
      const v = await fn();
      const entry = { t: Date.now(), v };
      mem.set(key, entry);
      if (disk) {
        await fs.mkdir(path.dirname(file(key)), { recursive: true });
        await fs.writeFile(file(key), JSON.stringify(entry));
      }
      return v;
    } catch (e) {
      // Serve stale data rather than nothing when an API is down.
      const stale = mem.get(key);
      if (stale) { stale.stale = true; return stale.v; }
      throw e;
    } finally { inflight.delete(key); }
  })();
  inflight.set(key, p);
  return p;
}

export function invalidate(prefix) {
  for (const k of mem.keys()) if (k.startsWith(prefix)) mem.delete(k);
}
