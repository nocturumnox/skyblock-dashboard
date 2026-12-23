// Saves the picture of the weekly recap into the user's pictures folder (the WebKit window has no download dialog).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { $t, getLang } from '../public/i18n.js';

export function picturesDir(env = process.env, home = os.homedir()) {
  if (env.SBD_PICTURES_DIR) return env.SBD_PICTURES_DIR;
  try {
    const txt = fs.readFileSync(path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'user-dirs.dirs'), 'utf8');
    const dir = /^XDG_PICTURES_DIR="(.+)"$/m.exec(txt)?.[1].replace(/^\$HOME/, home);
    if (dir && path.isAbsolute(dir)) return dir;
  } catch { /* no xdg-user-dirs */ }
  return ['Bilder', 'Pictures'].map((d) => path.join(home, d)).find((d) => fs.existsSync(d)) || path.join(home, 'Pictures');
}

const bad = (msg) => Object.assign(new Error(msg), { status: 400 });

/** body: { year, week, png (base64) }. The file name is made here, never taken from the request. */
export function saveWeekImage({ year, week, png } = {}, dir = picturesDir()) {
  if (!Number.isInteger(year) || year < 2019 || year > 2100 || !Number.isInteger(week) || week < 1 || week > 53) throw bad($t`Unknown week`);
  const buf = Buffer.from(String(png || ''), 'base64');
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw bad($t`Not a PNG picture`);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `skyblock-${getLang() === 'de' ? 'woche' : 'week'}-${year}-${String(week).padStart(2, '0')}.png`);
  fs.writeFileSync(file, buf);
  return { file: file.startsWith(os.homedir() + path.sep) ? `~${file.slice(os.homedir().length)}` : file };
}
