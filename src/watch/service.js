// Starting and stopping the watcher: a systemd user service, or a plain background process where there is no systemd.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CACHE_DIR } from '../config.js';
import { loadState, isActive } from './store.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, 'watcher.js');
export const UNIT = 'skyblock-price-watcher.service';
const UNIT_FILE = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'systemd', 'user', UNIT);

/** Changes when the watcher's code changes, so an updated planner restarts it. */
export const codeStamp = () => fs.readdirSync(HERE).filter((f) => /\.(js|py)$/.test(f)).map((f) => Math.round(fs.statSync(path.join(HERE, f)).mtimeMs)).join('-');

/** Process id of the running watcher, or null. Looks at the process itself, a saved number alone could be anybody's. */
export function watcherPid() {
  const { pid } = loadState(); if (!pid) return null;
  try { process.kill(pid, 0); } catch { return null; }
  try { return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('watcher.js') ? pid : null; } catch { return pid; }
}

const ctl = (...a) => new Promise((res, rej) => { execFile('systemctl', ['--user', ...a], { timeout: 15_000 }, (e, out, err) => (e ? rej(new Error(String(err || e.message).trim())) : res(out.trim()))); });
let systemd = null;
async function hasSystemd() {
  if (process.env.SBD_NO_SYSTEMD) return false;
  systemd ??= await ctl('show-environment').then(() => true, () => false);
  return systemd;
}
const q = (s) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/%/g, '%%').replace(/\$/g, '$$$$')}"`;
export const unitText = (node = process.execPath) => `# Written by SkyBlock Planner. Switch it in the planner: Merkzettel, Einstellungen des Wächters.
[Unit]
Description=SkyBlock Planner Preis-Wächter

[Service]
ExecStart=${q(node)} ${q(SCRIPT)}
Restart=on-failure
RestartSec=60
KillMode=process
Nice=10

[Install]
WantedBy=default.target
`;

async function stopPlain() { const pid = watcherPid(); if (pid) { try { process.kill(pid, 'SIGTERM'); } catch { /* gone */ } for (let i = 0; i < 30 && watcherPid(); i++) await new Promise((r) => { setTimeout(r, 100); }); } }

let queue = Promise.resolve();
/** Makes the watcher match the settings: running while there is something to watch, started at login or not. */
export const sync = (watch) => { queue = queue.catch(() => {}).then(() => doSync(watch)); return queue; };
async function doSync(watch) {
  const active = isActive(watch); const old = watcherPid() && loadState().code !== codeStamp();
  if (await hasSystemd()) {
    const known = fs.existsSync(UNIT_FILE);
    if (!active && !known) return;
    const text = unitText();
    if (!known || fs.readFileSync(UNIT_FILE, 'utf8') !== text) { fs.mkdirSync(path.dirname(UNIT_FILE), { recursive: true }); fs.writeFileSync(UNIT_FILE, text); await ctl('daemon-reload'); }
    const enabled = await ctl('is-enabled', UNIT).then((x) => x === 'enabled', () => false);
    const want = watch.settings.autostart && Object.values(watch.items).some((x) => x.on);
    if (want !== enabled) await ctl(want ? 'enable' : 'disable', UNIT);
    const env = ['DISPLAY', 'XAUTHORITY', 'WAYLAND_DISPLAY'].filter((k) => process.env[k]);
    if (env.length) await ctl('import-environment', ...env).catch(() => {});
    if (active) await ctl(old ? 'restart' : 'start', UNIT); else await ctl('stop', UNIT);
    return;
  }
  if (!active || old) await stopPlain();
  if (active && !watcherPid()) {
    fs.mkdirSync(CACHE_DIR, { recursive: true }); const log = fs.openSync(path.join(CACHE_DIR, 'watcher.log'), 'a');
    spawn(process.execPath, [SCRIPT], { detached: true, stdio: ['ignore', log, log] }).unref(); fs.closeSync(log);
  }
}
export const serviceInfo = async () => ({ running: Boolean(watcherPid()), systemd: await hasSystemd() });
