// Level math from NEU leveling tables (per-level XP increments).
export function levelFromXp(xp, perLevel, cap = perLevel.length) {
  let level = 0; let rest = xp || 0;
  const max = Math.min(cap, perLevel.length);
  while (level < max && rest >= perLevel[level]) { rest -= perLevel[level]; level++; }
  const next = level < max ? perLevel[level] : null;
  return { level, progress: next ? rest / next : 1, xpToNext: next ? next - rest : 0, maxed: level >= max, cap: max, xp: xp || 0 };
}

export function xpForLevel(target, perLevel) {
  let s = 0; for (let i = 0; i < target && i < perLevel.length; i++) s += perLevel[i]; return s;
}

/** Slayer tables in NEU are cumulative thresholds. */
export function slayerLevel(xp, thresholds) {
  let level = 0; while (level < thresholds.length && xp >= thresholds[level]) level++;
  const next = thresholds[level];
  return { level, xp, xpToNext: next != null ? next - xp : 0, maxed: next == null };
}
