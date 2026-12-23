// The texts of the desktop notifications, and showing them.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { $t, fmt, num } from '../../public/i18n.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, '..', '..', 'skyblock-planner.py');
const open = () => ['open', $t`Merkzettel öffnen`]; const quiet = () => ['snooze', $t`1 Stunde Ruhe`];

export function hitMessage(hits, gone = []) {
  const past = gone.map((g) => $t`${g.name}: war bei ${fmt(g.price)}, ist wieder teurer`);
  if (hits.length === 1) {
    const h = hits[0]; const less = h.wish - h.price;
    const lines = [less >= 1 ? $t`${fmt(less)} unter deinem Wunschpreis von ${fmt(h.wish)}.` : $t`Genau dein Wunschpreis von ${fmt(h.wish)}.`];
    if (h.q > 1) lines.push($t`Für ${num(h.q)} Stück zahlst du etwa ${fmt(h.price * h.q)}.`);
    if (h.ah) lines.push($t`Das Angebot kann schnell weg sein.`);
    return { title: $t`${h.name} für ${fmt(h.price)}`, lines: [...lines, ...past], command: h.cmd, actions: [['copy', $t`${h.cmd.split(' ')[0]} kopieren`], quiet(), open()] };
  }
  if (hits.length) return { title: $t`${hits.length} Wunschpreise erreicht`, lines: [...hits.map((h) => `${h.name}: ${fmt(h.price)}`), ...past], actions: [open(), quiet()] };
  return { title: gone.length === 1 ? $t`Ein Wunschpreis war kurz erreicht` : $t`${gone.length} Wunschpreise waren kurz erreicht`, lines: past, actions: [open()] };
}
const MARKET = { bazaar: () => 'Bazaar', ah: () => $t`Auktionshaus` };
export const staleMessage = (which) => ({ title: $t`Seit 1 Stunde keine neuen Preise`, lines: [$t`Betroffen: ${which.map((k) => MARKET[k]()).join(', ')}.`, $t`Der Wächter versucht es weiter. Bis dahin meldet er dort keine Treffer, damit du keinem alten Preis nachläufst.`], actions: [open()] });
export const testMessage = () => ({ title: $t`So meldet sich der Preis-Wächter`, lines: [$t`Das ist nur ein Test.`], actions: [open()] });

/** Shows it; `shown` settles once the desktop took it (or refused), `onAction` gets the pressed button later. */
export function notify(msg, { sound = false, onAction = () => {} } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn('python3', [path.join(HERE, 'notify.py')], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = ''; let err = '';
    p.stdout.on('data', (d) => {
      out += d; let i;
      while ((i = out.indexOf('\n')) >= 0) { const l = out.slice(0, i); out = out.slice(i + 1); if (l === 'shown') resolve(); else if (l === 'open') openPlanner(); else if (l) onAction(l); }
    });
    p.stderr.on('data', (d) => { err = (err + d).slice(-500); });
    p.on('error', reject); p.on('close', (c) => (c ? reject(new Error(err.trim() || `notify.py: ${c}`)) : resolve()));
    p.stdin.on('error', () => {}); p.stdin.end(JSON.stringify({ ...msg, sound }));
  });
}
export function openPlanner() {
  const p = spawn('python3', [APP, '--merkzettel'], { detached: true, stdio: 'ignore', env: { ...process.env, DISPLAY: process.env.DISPLAY || ':0' } });
  p.on('error', () => {}); p.unref();
}
