// Two languages, never mixed. Texts are written once in the code, as $t`Noch ${n} XP`, and looked up here with {0}, {1} …
// for the values. The planner is written in German (lang/en.js has the English), the older screens and the analysis in
// English (lang/de.js has the German). lang/game.js translates the game's own descriptions, which only exist in English.
// Used by the browser and by the server, which sets the language from the config.
import EN from './lang/en.js';
import DE from './lang/de.js';
import { gameText } from './lang/game.js';

export const LANGS = { de: 'Deutsch', en: 'English' };
let lang = typeof document === 'undefined' ? 'en' : document.documentElement.lang === 'de' ? 'de' : 'en';
export const getLang = () => lang;
export const setLang = (l) => { lang = l === 'de' ? 'de' : 'en'; };
export const locale = () => (lang === 'de' ? 'de-DE' : 'en-US');

/** $t`text ${value}` or $t('text'). Outer spaces stay as they are. Unknown texts come back unchanged. */
export function $t(s, ...v) {
  const key = typeof s === 'string' ? s : s.reduce((a, x, i) => a + (i ? `{${i - 1}}` : '') + x, '');
  const [, pre, k, post] = /^(\s*)([\s\S]*?)(\s*)$/.exec(key);
  const out = pre + ((lang === 'de' ? DE : EN)[k] ?? k) + post;
  return typeof s === 'string' ? out : out.replace(/\{(\d)\}/g, (m, i) => v[i] ?? '');
}
/** Descriptions, requirements and perks that come from the game in English. */
export const $game = (s) => (lang === 'de' && s ? gameText(String(s)) : s);
/** Same text, whatever language it was saved in. */
export const sameText = (a, b) => a === b || (a != null && DE[a] === b) || (b != null && DE[b] === a);
/** Lower case inside a sentence; German nouns keep their capital. */
export const inText = (s) => (lang === 'de' ? s : String(s).toLowerCase());

export const num = (n) => Number(n).toLocaleString(locale(), { maximumFractionDigits: Math.abs(n) < 100 ? 2 : 0 });
export function fmt(n) {
  const a = Math.abs(n); const [b, m, k] = lang === 'de' ? [' Mrd', ' Mio', ' Tsd'] : ['B', 'M', 'k'];
  const f = (x, u) => `${x.toLocaleString(locale(), { maximumFractionDigits: Math.abs(x) < 10 ? 2 : Math.abs(x) < 100 ? 1 : 0 })}${u}`;
  return a >= 999.5e6 ? f(n / 1e9, b) : a >= 999_500 ? f(n / 1e6, m) : a >= 1000 ? f(n / 1e3, k) : num(Math.round(n));
}
/** "1,5" (German) or "1.5" (English) → 1.5 */
export const parseNum = (s) => parseFloat(lang === 'de' ? String(s).replace(/\./g, '').replace(',', '.') : String(s).replace(/,/g, ''));
/** "79,4 Mio", "79.4M", "500k" → coins */
export function parseCoins(s) {
  const m = /([\d.,]+)\s*(mrd|b|mio|m|k|tsd)?/i.exec(String(s).trim());
  if (!m) return 0;
  const u = (m[2] || '').toLowerCase();
  const n = u ? (/^\d+[.,]\d{1,2}$/.test(m[1]) ? parseFloat(m[1].replace(',', '.')) : parseNum(m[1])) : parseNum(m[1]);
  return n * ({ mrd: 1e9, b: 1e9, mio: 1e6, m: 1e6, k: 1e3, tsd: 1e3 }[u] || 1) || 0;
}

/** Texts that are written directly in the HTML files. */
export function translatePage(root = document.body) {
  document.title = $t(document.title);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) if (w.currentNode.parentElement.tagName !== 'SCRIPT' && w.currentNode.data.trim()) w.currentNode.data = $t(w.currentNode.data);
  for (const a of ['aria-label', 'placeholder', 'title']) for (const e of root.querySelectorAll(`[${a}]`)) e.setAttribute(a, $t(e.getAttribute(a)));
}
export async function switchLang(l) {
  await fetch('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang: l }) });
  location.reload();
}
