// Name → UUID. Mojang first, then minecraftservices, then playerdb.co as fallback.
import { $t } from '../../public/i18n.js';
import { getJson } from './http.js';
import { cached } from '../cache.js';

const UUID_RE = /^[0-9a-f]{32}$/i;

export async function resolvePlayer(input) {
  const q = String(input || '').trim().replace(/-/g, '');
  if (!q) throw new Error($t`Enter a Minecraft name or UUID`);
  if (UUID_RE.test(q)) return { uuid: q.toLowerCase(), name: input };
  if (!/^[A-Za-z0-9_]{1,16}$/.test(q)) throw new Error($t`Not a valid Minecraft name`);
  return cached(`uuid_${q.toLowerCase()}`, 24 * 3600_000, async () => {
    const tries = [
      async () => getJson(`https://api.mojang.com/users/profiles/minecraft/${q}`),
      async () => getJson(`https://api.minecraftservices.com/minecraft/profile/lookup/name/${q}`),
      async () => (await getJson(`https://playerdb.co/api/player/minecraft/${q}`)).data.player,
    ];
    let last;
    for (const t of tries) {
      try {
        const r = await t();
        const id = (r.id || r.raw_id || '').replace(/-/g, '');
        if (UUID_RE.test(id)) return { uuid: id.toLowerCase(), name: r.name || r.username || q };
      } catch (e) { last = e; }
    }
    throw new Error($t`Could not resolve "${q}" to a UUID (${last?.message || $t`not found`})`);
  });
}
