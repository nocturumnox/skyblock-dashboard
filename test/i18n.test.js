// Both languages complete: every text in the code has a translation, and the placeholders match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import EN from '../public/lang/en.js';
import DE from '../public/lang/de.js';
import { $t, setLang, fmt, parseCoins, parseNum, sameText } from '../public/i18n.js';
import { gameText } from '../public/lang/game.js';

const ROOT = new URL('..', import.meta.url).pathname;
const GERMAN = ['public/app.js', 'public/areas.js', 'public/week.js', 'public/watch.js', 'src/analysis/skillplan.js', 'src/watch/api.js', 'src/watch/messages.js', 'src/watch/store.js']; // written in German, the rest in English
// Names the game uses, or words that are the same in both languages.
const SAME = new Set(fs.readFileSync(path.join(ROOT, 'test/fixtures/same-text.txt'), 'utf8').split('\n').filter(Boolean));

/** All $t`…` texts of a file, with nested templates. */
export function texts(src) {
  const out = [];
  const read = (i) => { // i: after the opening backtick
    let key = ''; let n = 0;
    for (; src[i] !== '`'; i++) {
      if (src[i] === '\\') { i++; key += src[i] === 'n' ? '\n' : src[i]; continue; }
      if (src[i] === '$' && src[i + 1] === '{') { key += `{${n++}}`; i = skip(i + 2); continue; }
      key += src[i];
    }
    return [key, i];
  };
  const skip = (i) => { // to the } that closes ${
    for (let depth = 0; ; i++) {
      const c = src[i];
      if (c === '`') { const tagged = src.slice(i - 2, i) === '$t'; const [key, end] = read(i + 1); if (tagged) out.push(key); i = end; } else if (c === "'" || c === '"') { i++; while (src[i] !== c) i += src[i] === '\\' ? 2 : 1; } else if (c === '{') depth++;
      else if (c === '}') { if (!depth) return i; depth--; }
    }
  };
  for (let i = 0; (i = src.indexOf('$t`', i)) >= 0;) { const [key, end] = read(i + 3); out.push(key); i = end + 1; }
  return out.map((k) => k.trim());
}

test('every text has both languages', () => {
  const missing = [];
  const files = ['public', 'src', 'src/analysis', 'src/sources', 'src/watch'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`)).filter((f) => f !== 'public/i18n.js');
  for (const f of files) for (const k of texts(fs.readFileSync(path.join(ROOT, f), 'utf8'))) if (!((GERMAN.includes(f) ? EN : DE)[k] || SAME.has(k))) missing.push(`${f}: ${k}`);
  assert.deepEqual([...new Set(missing)], []);
});

test('texts in the data files have both languages', async () => {
  const { SKILLS, CONDITIONAL_ATTRIBUTES, PETS, ENCHANTS, LOADOUTS } = await import('../src/data/skillplan.js');
  const { HOW } = await import('../src/data/trees.js');
  const de = [...SKILLS.map((s) => s.tip), ...Object.values(CONDITIONAL_ATTRIBUTES).map((x) => x[1]), ...Object.values(PETS).flatMap((p) => Object.values(p).map((x) => x[1])), ...ENCHANTS.map((e) => e.note), ...Object.values(HOW),
    ...Object.values(LOADOUTS).flatMap((l) => Object.entries(l).flatMap(([k, d]) => [k, ...d.pets.map((p) => p[1])]))].filter(Boolean);
  const ladders = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/ladders.json'), 'utf8'));
  const en = Object.values(ladders).flatMap((a) => [a.title, a.options?.title, ...a.ladders.flatMap((l) => [l.title, ...l.tiers.map((t) => t.note)])]).filter(Boolean);
  assert.deepEqual([...new Set([...de.filter((k) => !EN[k]), ...en.filter((k) => !DE[k])])].filter((k) => !SAME.has(k)), []);
});

test('names in the weekly recap have both languages', async () => {
  const { VALUES } = await import('../public/week.js');
  assert.deepEqual(VALUES.map((v) => v.n).filter((k) => !EN[k] && !SAME.has(k)), []);
});

test('placeholders are the same in both languages', () => {
  const ph = (s) => (s.match(/\{\d\}/g) || []).sort().join();
  for (const d of [EN, DE]) for (const [k, v] of Object.entries(d)) assert.equal(ph(v), ph(k), k);
});

test('numbers and lookups follow the language', () => {
  setLang('de');
  assert.equal(fmt(79_400_000), '79,4 Mio'); assert.equal(parseCoins('79,4 Mio'), 79_400_000); assert.equal(parseCoins('1.500'), 1500); assert.equal(parseNum('1.616,5'), 1616.5);
  assert.equal($t`in ${3} days`, 'in 3 Tagen');
  setLang('en');
  assert.equal(fmt(79_400_000), '79.4M'); assert.equal(parseCoins('79.4M'), 79_400_000); assert.equal(parseCoins('1,500'), 1500); assert.equal(parseNum('1,616.5'), 1616.5);
  assert.equal($t` Dein Level-Limit ist gerade ${50}.`, ' Your level cap is 50 right now.');
  assert.ok(sameText('Craft', 'Craften') && sameText('Craften', 'Craft') && !sameText('Craft', 'Kaufen'));
});

test("the game's descriptions in German", () => {
  assert.equal(gameText('Grants +2.5 Mining Fortune.'), 'Gibt +2,5 Mining Fortune.');
  assert.equal(gameText('Grants +3 Fishing Speed while on Mining Islands.'), 'Gibt auf Mining-Inseln +3 Fishing Speed.');
  assert.equal(gameText('Something new from an update.'), 'Something new from an update.');
});
