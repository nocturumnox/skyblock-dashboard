import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wikiLink, FANDOM } from '../src/lib/wiki.js';

test('old official wiki links are rewritten to Fandom', () => {
  assert.equal(wikiLink(['https://hypixelskyblock.minecraft.wiki/w/Aspect_of_the_End']), FANDOM + 'Aspect_of_the_End');
  assert.equal(wikiLink(['https://wiki.hypixel.net/Hyperion']), FANDOM + 'Hyperion');
  assert.equal(wikiLink('https://hypixelskyblock.minecraft.wiki/w/SkyBlock_Levels/Tasks'), FANDOM + 'SkyBlock_Levels/Tasks');
});

test('a Fandom link in the list wins', () => {
  assert.equal(wikiLink(['https://wiki.hypixel.net/Wither_Relic', 'https://hypixel-skyblock.fandom.com/wiki/Wither_Relic']),
    'https://hypixel-skyblock.fandom.com/wiki/Wither_Relic');
});

test('no link falls back to a Fandom search by name', () => {
  assert.equal(wikiLink([], '§6[Lvl {LVL}] Golden Dragon'), FANDOM + 'Special:Search?search=Golden%20Dragon&go=Go');
  assert.equal(wikiLink(undefined, ''), null);
  assert.ok(!wikiLink(['https://example.com/x'], 'Foo').includes('example.com'));
});
