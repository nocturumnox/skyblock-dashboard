# Data sources

| Source | Used for | Key needed | Refresh |
| --- | --- | --- | --- |
| [Hypixel API v2](https://api.hypixel.net/) `/v2/skyblock/profiles?uuid=` | Your profiles: skills, slayers, dungeons, collections, minions, pets, inventories (base64 gzip NBT), bank, purse, SkyBlock XP | Yes, `API-Key` header | 2 min |
| Hypixel `/v2/skyblock/museum?profile=` | Donated museum items | Yes | 10 min |
| [SkyCrypt API](https://api.shiiyu.moe/) `/api/stats`, `/api/combined`, `/api/inventory` | Same profile data, processed by SkyCrypt, used when no Hypixel key works. Items have no ids, so they are matched to NEU by name (`src/analysis/skycrypt-adapter.js`). Only players SkyCrypt already cached (`NOT_CACHED` otherwise). Rules: [API Policy](https://sky.shiiyu.moe/api-policy): on demand only, credit SkyCrypt, keep data at most 30 days | Yes, SkyCrypt key in `x-api-key` | 5 min |
| Hypixel `/v2/skyblock/garden?profile=` | Garden level, crop milestones, plots, visitors, Composter upgrades | Yes | 10 min |
| Hypixel `/v2/resources/skyblock/election` | Current mayor, minister and election | No | 30 min |
| Hypixel `/v2/skyblock/bazaar` | Insta-buy / insta-sell prices, weekly volume | No | 1 min |
| Hypixel `/v2/resources/skyblock/items` | NPC sell prices, item metadata | No | 6 h |
| Hypixel `/v2/resources/skyblock/collections` | Collection tiers and requirements | No | 6 h |
| [moulberry.codes/lowestbin.json](https://moulberry.codes/lowestbin.json) | Auction House lowest BIN per item (NotEnoughUpdates' public feed) | No | 5 min |
| [lb.tricked.pro/lowestbins](https://lb.tricked.pro/lowestbins) | Fallback lowest BIN feed, used when moulberry is down (keys mapped to NEU ids) | No | 5 min |
| Hypixel `/v2/skyblock/auctions` | Last-resort lowest BIN, computed locally from every BIN auction page | No | 5 min |
| [NotEnoughUpdates-REPO](https://github.com/NotEnoughUpdates/NotEnoughUpdates-REPO) | Every item's lore, stats, requirements, crafting and forge recipes, NPC shops, mob drops, wiki links (rewritten to the Fandom wiki, see below); constants for skill XP tables, accessory upgrade chains, minion tiers, museum XP, fairy soul count, pet levels, Garden tables (levels, crop milestones, plot and Composter costs), Bestiary families and kill brackets, HotM perk layout and costs | No | 24 h |
| Mojang `api.mojang.com/users/profiles/minecraft/<name>` (fallbacks: minecraftservices.com, playerdb.co) | Name → UUID | No | 24 h |
| Fandom wiki: [Accessory Powers](https://hypixel-skyblock.fandom.com/wiki/Accessory_Powers), [Power Stones](https://hypixel-skyblock.fandom.com/wiki/Power_Stones), [Magical Power](https://hypixel-skyblock.fandom.com/wiki/Magical_Power) | Power base stats and unique bonuses (`src/data/powers.json`, copied Dec 21 2026) and the multiplier 29.97 × ln(0.0019 × MP + 1)^1.2 | — | manual |
| [Hypixel SkyBlock Fandom wiki: SkyBlock Levels/Tasks](https://hypixel-skyblock.fandom.com/wiki/SkyBlock_Levels/Tasks) and [SkyBlock Levels](https://hypixel-skyblock.fandom.com/wiki/SkyBlock_Levels) | SkyBlock XP rules, encoded in `src/data/sbxp.js`. Other sources are fine to cross-check, but the Fandom wiki is the maintained one and wins when it has newer numbers | — | manual |

Rate limit: a personal key allows 300 requests per 5 minutes. One player load uses 3 keyed requests (profiles, museum, garden). Through SkyCrypt a load uses 3 requests (stats, combined, inventory), reused for 5 minutes.

## Wiki links

Item wiki links point to the Fandom wiki (hypixel-skyblock.fandom.com). The official wiki (hypixelskyblock.minecraft.wiki, before that wiki.hypixel.net) was shut down in 2026, but NEU item data still links there, so `src/lib/wiki.js` rewrites those links to the same Fandom page. Items without a link get a Fandom search for their name.

## SkyBlock XP rules used (checked against Fandom, Dec 21 2026)

- 100 XP per level. Highest level possible right now: 626 (62,692 XP). The Fandom page gives no current maximum, only the old cap of 500, so this is where the top of the [SkyKings leaderboard](https://skykings.net/player-leaderboard) is tied (626.92, Dec 22 2026). When Hypixel adds XP tasks, update `MAX_SB_XP` in `src/data/sbxp.js`.
- Skill level-ups: +5 (1-10), +10 (11-25), +20 (26-50), +30 (51-60).
- Magical Power: +1 XP per MP. Collections: +4 per milestone. Fairy Souls: +10 per 5.
- Minion tiers: +1 (I-VI), +2 (VII), +3 (VIII), +4 (IX), +6 (X), +12 (XI), +24 (XII).
- Catacombs: +20 per level 1-39, +40 per level 40-50. Class levels: +4 each. Floor first clears: +20 (Entrance-F4), +30 (F5-F7), +50 per Master floor.
- Slayer levels 1-9 per boss: +15, +25, +35, +50, +70, +100, +125, +150, +150.
- Pet score: +3 per point (estimated from the highest rarity of each pet type).
- Bank upgrades: +20, +25, +30, +35, +40, +50. Travel scrolls: +15 each.
- Category caps follow the Fandom Tasks page (skills 8,120, museum 3,522, fairy souls 530, Magical Power 2,007, pet score 1,518, collections 3,024, minions 2,963, travel 300, essence shops 1,451, slayer 3,825). The Fandom Tasks page was last edited April 2026, so a cap can be behind the game: the fairy soul cap uses NEU's soul count when that is higher, and no cap is shown below what you already earned.

## Not covered yet

Essence shop perks, Heart of the Forest, Crimson Isle reputation, Kuudra, Rift and event tasks. Garden data needs a Hypixel key (SkyCrypt does not provide it). HotM perk names come from NEU's layout and are matched to the API's `mining_core.nodes` keys by name; not yet checked against a real profile. They show as "Other tasks" on the SkyBlock XP page.

Lowest BIN sources are tried in that order (`lowestBinUrl`, then `lowestBinFallbacks`, then the computed one if `computeLowestBin` is true, all in config.json). A source that fails is skipped for 10 minutes. If all fail, the last good copy saved in `~/.cache/skyblock-dashboard/lowestbin-lastgood.json` is used and the app says how old it is. Settings shows which source is live.
