import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { weekNumber, mondayOf, bounds, weeksOf, weekReport, line } from '../public/week.js';
import { saveWeekImage, picturesDir } from '../src/pictures.js';

const snap = (date, sbXp, x = {}) => ({ date, sbXp, coins: 1e6, mp: 100, hotmTier: 7, ...x });
const S = [snap('2026-12-06', 13702), snap('2026-12-13', 13914, { catacombs: 26, skills: { farm: 23, mine: 30 } }), snap('2026-12-14', 13952), snap('2026-12-15', 13976), snap('2026-12-17', 14041), snap('2026-12-20', 14236, { mp: 126, catacombs: 27, skills: { farm: 24, mine: 30 } }), snap('2026-12-22', 14300)];
const skills = [{ id: 'farm', name: 'Farming', max: 60 }, { id: 'mine', name: 'Mining', max: 60 }];

test('ISO weeks, also around New Year', () => {
  assert.equal(weekNumber('2026-12-20'), 51); assert.equal(weekNumber('2026-12-31'), 53); assert.equal(weekNumber('2027-01-03'), 53); assert.equal(weekNumber('2027-01-04'), 1);
  assert.equal(mondayOf('2026-12-20'), '2026-12-14'); assert.equal(mondayOf('2026-12-21'), '2026-12-21');
});

test('a finished week against the one before', () => {
  assert.deepEqual(weeksOf(S, '2026-12-23'), ['2026-12-07', '2026-12-14']);
  const r = weekReport(S, '2026-12-14', { today: '2026-12-23', skills });
  assert.equal(r.kw, 51); assert.equal(r.rows[0].g, 322); assert.equal(r.rows[0].p, 212); assert.equal(r.pct, 52); assert.equal(r.pace, 46);
  assert.equal(r.goal, '2027-04-25'); assert.equal(r.sooner, 68); assert.equal(r.lv0, 139); assert.equal(r.lv, 142);
  assert.deepEqual(r.jumps.slice(0, 2).map((j) => j.n).sort(), ['Catacombs', 'Farming']);
  assert.equal(r.focus[0].n, 'Heart of the Mountain'); assert.equal(r.focus[0].still, 2);
  assert.ok(r.focus.some((f) => f.n === 'Mining') && !r.focus.some((f) => f.n === 'Farming'));
});

test('missing days keep the total and leave a gap in the line', () => {
  const p = line(bounds(S, '2026-12-14'), 'sbXp');
  assert.deepEqual(p.map((x) => x.day), [-1, 0, 1, 3, 6]); assert.equal(p.at(-1).v, 322); assert.equal(p[0].x, 0);
});

test('a new user sees the running week, old snapshots without single skills are fine', () => {
  const N = [snap('2026-12-21', 100), snap('2026-12-23', 150)];
  assert.deepEqual(weeksOf(N, '2026-12-23'), ['2026-12-21']); assert.deepEqual(weeksOf(N.slice(1), '2026-12-23'), []);
  const r = weekReport(N, '2026-12-21', { today: '2026-12-23', skills });
  assert.equal(r.running, true); assert.equal(r.pace, 25); assert.equal(r.pct, null); assert.equal(r.sooner, null);
});

test('no progress and a reached goal give no date', () => {
  assert.equal(weekReport([snap('2026-12-13', 500), snap('2026-12-20', 500)], '2026-12-14').goal, null);
  assert.equal(weekReport([snap('2026-12-13', 20000), snap('2026-12-20', 20100)], '2026-12-14').left, 0);
});

test('a base from long ago is not counted into the week', () => {
  assert.equal(bounds([snap('2026-11-01', 1), snap('2026-12-20', 500)], '2026-12-14'), null);
});

test('the picture is saved under a fixed name, other data is refused', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbd-pic-')); const png = Buffer.from('89504e470d0a1a0a00', 'hex').toString('base64');
  const { file } = saveWeekImage({ year: 2026, week: 51, png }, dir); assert.equal(path.basename(file), 'skyblock-week-2026-51.png'); assert.ok(fs.existsSync(file.replace(/^~/, os.homedir())));
  assert.throws(() => saveWeekImage({ year: 2026, week: '../x', png }, dir)); assert.throws(() => saveWeekImage({ year: 2026, week: 1, png: 'aGFsbG8=' }, dir));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'sbd-home-')); fs.mkdirSync(path.join(home, '.config')); fs.writeFileSync(path.join(home, '.config', 'user-dirs.dirs'), 'XDG_PICTURES_DIR="$HOME/Fotos"\n');
  assert.equal(picturesDir({}, home), path.join(home, 'Fotos'));
});
