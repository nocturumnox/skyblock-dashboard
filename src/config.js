// Config lives in ~/.config/skyblock-dashboard/config.json (XDG). Env vars win.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { keyStatus } from './keystatus.js';

const home = os.homedir();
export const CONFIG_DIR = process.env.SBD_CONFIG_DIR
  || path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), 'skyblock-dashboard');
export const CACHE_DIR = process.env.SBD_CACHE_DIR
  || path.join(process.env.XDG_CACHE_HOME || path.join(home, '.cache'), 'skyblock-dashboard');
export const DATA_DIR = process.env.SBD_DATA_DIR
  || path.join(process.env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'skyblock-dashboard');
export const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

const DEFAULTS = {
  apiKey: '',            // Hypixel API key (developer.hypixel.net); tried first when set
  apiKeySavedAt: null,   // when the Hypixel key was pasted in Settings (for the expiry reminder)
  apiKeyRejectedAt: null, // set when Hypixel answers 403 for this key, cleared by a new key or a working call
  apiKeyTtlHours: 72,    // development keys last 3 days; 0 = key does not expire (approved personal key)
  apiKeyWarnHours: 24,   // show the reminder this long before expiry
  skycryptKey: '',       // SkyCrypt API key (sky.shiiyu.moe/dashboard/developer); used when no Hypixel key works
  skycryptUrl: 'https://api.shiiyu.moe/api',
  username: '',          // default Minecraft name to load
  lang: '',              // 'de' or 'en'; empty = German on a German system, otherwise English
  profile: '',           // profile cute name (e.g. "Apple"); empty = selected profile
  port: 7420,
  mpBudget: 0,           // coins to spend on Magical Power; 0 = purse + bank
  commissionsPerDay: 15, // for the Heart of the Mountain time estimate
  lowestBinUrl: 'https://moulberry.codes/lowestbin.json',          // tried first
  lowestBinFallbacks: ['https://lb.tricked.pro/lowestbins'],       // tried next, in order
  computeLowestBin: true,  // last resort: build lowest BIN from Hypixel's keyless auction pages
  neuRepoTarball: 'https://codeload.github.com/NotEnoughUpdates/NotEnoughUpdates-REPO/tar.gz/refs/heads/master',
  neuRefreshHours: 24,
};

export function loadConfig() {
  let file = {};
  try { file = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch { /* first run */ }
  const cfg = { ...DEFAULTS, ...file };
  delete cfg.targetLevel; delete cfg.targetDays; // goal settings from older versions
  if (!['de', 'en'].includes(cfg.lang)) cfg.lang = /^de/i.test(process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || '') ? 'de' : 'en';
  if (process.env.HYPIXEL_API_KEY) { cfg.apiKey = process.env.HYPIXEL_API_KEY; cfg.apiKeyFromEnv = true; }
  if (process.env.SKYCRYPT_API_KEY) cfg.skycryptKey = process.env.SKYCRYPT_API_KEY;
  if (process.env.SBD_PORT) cfg.port = Number(process.env.SBD_PORT);
  return cfg;
}

function writeConfig(update) {
  const cur = { ...DEFAULTS };
  try { Object.assign(cur, JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'))); } catch { /* none */ }
  update(cur);
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cur, null, 2), { mode: 0o600 });
  return loadConfig();
}

export function saveConfig(patch, now = new Date()) {
  return writeConfig((cur) => {
    if (patch.apiKey && patch.apiKey !== cur.apiKey) { cur.apiKeySavedAt = now.toISOString(); cur.apiKeyRejectedAt = null; }
    const allowed = ['apiKey', 'skycryptKey', 'username', 'lang', 'profile', 'lowestBinUrl', 'apiKeyTtlHours', 'mpBudget', 'commissionsPerDay'];
    for (const k of allowed) if (k in patch) cur[k] = patch[k];
  });
}

// Remember (or forget) that Hypixel refused the saved key, so the app can say so on the next start too.
export function setKeyRejected(rejected, now = new Date()) {
  return writeConfig((cur) => { cur.apiKeyRejectedAt = rejected ? now.toISOString() : null; });
}

export function publicConfig(cfg) {
  const { apiKey, skycryptKey, ...rest } = cfg;
  return { ...rest, keyStatus: keyStatus(cfg), hasApiKey: Boolean(apiKey), apiKeyHint: apiKey ? `…${apiKey.slice(-4)}` : '',
    hasSkycryptKey: Boolean(skycryptKey), skycryptKeyHint: skycryptKey ? `…${skycryptKey.slice(-4)}` : '',
    canLoadPlayers: Boolean(apiKey || skycryptKey) };
}
