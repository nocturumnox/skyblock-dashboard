import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { keyStatus, HYPIXEL_DASHBOARD } from '../src/keystatus.js';

const H = 3_600_000;
const saved = Date.parse('2026-12-21T12:00:00Z');
const cfg = (extra = {}) => ({ apiKey: 'abcd-1234', apiKeySavedAt: new Date(saved).toISOString(), apiKeyTtlHours: 72, apiKeyWarnHours: 24, ...extra });

test('development key: ok, then reminder a day before, then expired', () => {
  assert.equal(keyStatus(cfg(), saved + 1 * H).state, 'ok');
  const soon = keyStatus(cfg(), saved + 50 * H);
  assert.equal(soon.state, 'soon');
  assert.equal(soon.hoursLeft, 22);
  assert.equal(soon.expiresAt, '2026-12-24T12:00:00.000Z');
  assert.equal(soon.dashboardUrl, HYPIXEL_DASHBOARD);
  assert.equal(keyStatus(cfg(), saved + 73 * H).state, 'expired');
});

test('403, missing date, env key, permanent key', () => {
  assert.equal(keyStatus(cfg({ apiKeyRejectedAt: '2026-12-22T00:00:00Z' }), saved + H).state, 'rejected');
  assert.equal(keyStatus(cfg({ apiKeySavedAt: null })).state, 'unknown');
  assert.equal(keyStatus(cfg({ apiKeyFromEnv: true })).state, 'env');
  assert.equal(keyStatus(cfg({ apiKeyTtlHours: 0 }), saved + 1000 * H).state, 'permanent');
  assert.equal(keyStatus({ apiKey: '' }).state, 'none');
});

test('saving a new key records the time and clears a 403; saving other settings keeps it', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbd-cfg-'));
  process.env.SBD_CONFIG_DIR = dir;
  delete process.env.HYPIXEL_API_KEY;
  const { saveConfig, setKeyRejected, publicConfig } = await import('../src/config.js?keytest');
  let c = saveConfig({ apiKey: 'key-one' }, new Date(saved));
  assert.equal(c.apiKeySavedAt, '2026-12-21T12:00:00.000Z');
  c = setKeyRejected(true);
  assert.equal(publicConfig(c).keyStatus.state, 'rejected');
  c = saveConfig({ username: 'Neo' }, new Date(saved + 5 * H));
  assert.equal(c.apiKeySavedAt, '2026-12-21T12:00:00.000Z');
  assert.ok(c.apiKeyRejectedAt);
  c = saveConfig({ apiKey: 'key-two' }, new Date(saved + 6 * H));
  assert.equal(c.apiKeySavedAt, '2026-12-21T18:00:00.000Z');
  assert.equal(c.apiKeyRejectedAt, null);
  assert.equal(publicConfig(c).apiKey, undefined);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')).apiKey, 'key-two');
  fs.rmSync(dir, { recursive: true, force: true });
});
