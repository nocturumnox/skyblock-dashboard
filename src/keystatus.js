// Hypixel development keys expire (3 days by default, sometimes sooner). The app never renews a key itself:
// it only remembers when the key was saved and reminds you to make a new one on the developer dashboard.
export const HYPIXEL_DASHBOARD = 'https://developer.hypixel.net/dashboard';
const HOUR = 3_600_000;

// state: none | env | unknown | ok | soon | expired | rejected | permanent
export function keyStatus(cfg, now = Date.now()) {
  const base = { dashboardUrl: HYPIXEL_DASHBOARD, ttlHours: Number(cfg.apiKeyTtlHours) || 0, warnHours: Number(cfg.apiKeyWarnHours) || 24 };
  if (!cfg.apiKey) return { ...base, state: 'none' };
  if (cfg.apiKeyRejectedAt) return { ...base, state: 'rejected', rejectedAt: cfg.apiKeyRejectedAt, savedAt: cfg.apiKeySavedAt || null };
  if (cfg.apiKeyFromEnv) return { ...base, state: 'env' };
  if (!base.ttlHours) return { ...base, state: 'permanent', savedAt: cfg.apiKeySavedAt || null };
  const saved = Date.parse(cfg.apiKeySavedAt || '');
  if (!Number.isFinite(saved)) return { ...base, state: 'unknown' };
  const expires = saved + base.ttlHours * HOUR;
  const hoursLeft = (expires - now) / HOUR;
  const state = hoursLeft <= 0 ? 'expired' : hoursLeft <= base.warnHours ? 'soon' : 'ok';
  return { ...base, state, savedAt: new Date(saved).toISOString(), expiresAt: new Date(expires).toISOString(), hoursLeft: Math.round(hoursLeft * 10) / 10 };
}
