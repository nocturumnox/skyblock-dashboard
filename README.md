# SkyBlock Planner

A Linux desktop app that reads your Hypixel SkyBlock profile and shows what to upgrade next, what it costs and where to get it, with live Bazaar and Auction House prices.

![Overview with SkyBlock level, coins, next steps and progress bars](docs/screenshots/overview.png)

- Runs on your computer. Your API key and Minecraft name are saved in `~/.config/skyblock-dashboard`, not in this folder.
- No `npm install`: the app has no Node dependencies.
- Complete in English and German. Switch at the bottom of the window or in Settings. Item, stat and place names stay as they are in the game.

All screenshots show the built-in demo profile. You can open it without an API key: `skyblock-planner --demo`.

## What it does

### Overview

Your SkyBlock level next to the highest level possible right now (626, checked December 2026), coins, skill average, Magical Power, Catacombs and attributes, with the change over the last week. Below that: the best next step in every area, and progress for skills, slayers, trees, dungeon classes and collections.

The switch **Today | Week** above the overview opens the weekly recap: XP, coins and Magical Power of the last finished week against the one before, the biggest jumps, your pace to a target level and a focus for the next week. **Save as picture** writes a PNG into your pictures folder. The app only records days on which you open it, so other days show as gaps.

### Skills

Every skill with its most important stats. Each stat shows what you have now and every upgrade that raises it (reforges, enchants, gemstones, attributes, pets, new gear), ranked by coins per point and cut off at your budget or at a target value. Click an upgrade for the steps. Dungeons and Magical Power are at the end of the same list.

![Mining Fortune upgrades ranked by coins per point](docs/screenshots/skills.png)

"Now" values do not include accessories and buffs. Type the value you see in game once and the app keeps the difference.

### Perks

Heart of the Mountain and Heart of the Forest: what to level now with your powder or whispers, what to save for, what to unlock with tokens, and the whole tree to click through.

![Heart of the Forest perks you can level now](docs/screenshots/perks.png)

### Shards

All attributes with the price per shard, how many you have, how many are left to the maximum and what that costs.

![Attribute list with price and shards left to the maximum](docs/screenshots/shards.png)

### Items

Every item by category with its price to buy, craft or get from an NPC, plus recipe, requirements, stats and drops.

![Hyperion with buy and craft price](docs/screenshots/items.png)

### Loadouts

Which pet and attributes fit leveling, farming, coins and more, what you already own and what the rest costs.

![Farming loadout with one missing attribute](docs/screenshots/loadouts.png)

### List

Everything you ticked, grouped by Bazaar, Auction House, crafting and NPC, with the total against your budget. Ticks, corrections and your budget are saved per profile.

![Shopping list grouped by where to buy](docs/screenshots/shopping-list.png)

### Price watcher

On the list, every item that has a single price gets a target price and a switch (10 items at most). A small background service checks the public Bazaar and Auction House prices, also while the planner is closed, and sends a desktop notification when a target is reached. It only notifies: you always buy in game yourself. It needs a notification service such as `dunst`, and `xclip` or `wl-clipboard` helps the "copy command" button. It runs as the systemd user service `skyblock-price-watcher`; check it with `journalctl --user -u skyblock-price-watcher`. Its settings are under "Watcher settings" on the list, its data in `~/.local/share/skyblock-dashboard/watch*.json`.

For pets the cheapest offer counts, whatever level it has. The price chart starts when you switch an item on.

### Keyboard

`1` to `7` switch areas, `/` searches, the arrow keys move through rows, `M` puts the selected row on the list, `R` reloads. In the window, Ctrl +/- zooms and Ctrl+Q quits.

## Install

You need Linux with:

- Node.js 20 or newer, `tar` and `curl`
- `python-gobject`, `gtk3` and `webkit2gtk-4.1` for the window

On Arch: `sudo pacman -S --needed python-gobject gtk3 webkit2gtk-4.1 nodejs`

```bash
git clone https://github.com/nocturumnox/skyblock-dashboard.git
cd skyblock-dashboard
./install-desktop.sh     # adds the skyblock-planner command and an app menu entry
skyblock-planner
```

Keep the folder where it is afterwards, the command points to it. The first start downloads the NotEnoughUpdates item data (about 30 seconds, refreshed daily).

Without the window, `npm run server` serves the app at http://127.0.0.1:7420.

## Set up your profile

1. Get a Hypixel API key at https://developer.hypixel.net/ (sign in, **Create App**, **Personal API Key**; a development key works too but expires after a few days). Or, without a Hypixel key, request a SkyCrypt API key at https://sky.shiiyu.moe/dashboard/developer and paste it in Settings; SkyCrypt only has players viewed on sky.shiiyu.moe recently.
   Development keys expire after 3 days. The app remembers when you pasted the key, shows a reminder a day before it
   expires (and a red notice once it has expired or Hypixel answers 403), with a button that opens
   https://developer.hypixel.net/dashboard in your browser. Make a new key there and paste it in Settings; the app never
   renews keys by itself. If Hypixel approves a personal key, set **Key type** to "does not expire".
2. Click the button at the top right, paste the key and type your Minecraft name.
3. Press **Save and load**.
4. In game, turn on every API setting (SkyBlock Menu → Settings → API Settings), or inventory, bank, museum and accessories stay hidden.

## Config and cache

| What | Where |
| --- | --- |
| Settings and API key | `~/.config/skyblock-dashboard/config.json` (mode 600) |
| Item repo, API cache, server log (`server.log`) | `~/.cache/skyblock-dashboard/` |
| Window data (shopping list) | `~/.local/share/skyblock-dashboard/webview/` |
| Progress history (one file per player and profile) | `~/.local/share/skyblock-dashboard/history/` |
| Env overrides | `HYPIXEL_API_KEY`, `SBD_PORT`, `SBD_NEU_DIR` (use a local NEU repo checkout), `SBD_DATA_DIR` (history folder) |

## Tests

```bash
npm test                                         # unit tests
SBD_NEU_DIR=~/.cache/skyblock-dashboard/neu-repo npm test   # plus full analysis tests against the item repo
```

## Languages

Texts are written in the code as ``$t`…` `` and translated in `public/lang/en.js` (German → English) and `public/lang/de.js` (English → German). `public/lang/game.js` translates the game's own perk and attribute descriptions. `npm test` fails when a text is missing in one language. New descriptions from a game update stay English until they are added.

## Editing the progression ladders

`src/data/ladders.json` lists each gear ladder in order (item IDs from the NEU repo). Add or reorder tiers there; requirements, stats, prices and recipes are filled in automatically.

## Older views

Settings → **Open older views** shows the first version of the app:

- **SkyBlock XP**: how much XP is left to the maximum level, the best next steps ranked by XP per coin, and where your XP comes from.
- **Gear progression**: rod, armor, equipment and tool ladders for fishing, mining, farming, foraging and combat. What you own, what's next, the cheapest route (Bazaar, Auction House, NPC, craft or forge) and whether you meet the requirements.
- **Accessories**: missing talismans ranked by coins per Magical Power (1 MP = 1 SkyBlock XP), upgrades in a chain, recombobulator targets, and accessories that are not in your bag.
- **Magical Power optimizer**: pick a goal (mana, damage, crit damage, tank). It ranks every Accessory Power for that goal at your MP, says which power stone unlocks the best one, and shows the stat each accessory on the buy list adds.
- **Pets**: Pet Score (3 SkyBlock XP each) and its Magic Find milestones, the cheapest missing pets per score point, pets closest to max level, and the best held item for each.
- **Garden & farming**: Garden level, crop milestones, plots, the visitors waiting now with what they cost you, and the Composter upgrades in buying order.
- **Heart of the Mountain**: tier progress and its SkyBlock XP, the perks to buy next with powder costs, and powder toward SkyBlock XP.
- **Bestiary**: milestone progress, the families closest to their next tier, and families with no kills yet.
- **Mayor & events**: the current mayor and minister, what their perks change for you, and which mayors are worth waiting for. Tips also show as a purple strip on the tabs they affect (can be turned off).
- **Progress history**: one snapshot a day of SkyBlock XP, coins, skill average, MP and Pet Score, with a chart of your pace and how long the maximum level would take.
- **Museum**: items you own but never donated, and the cheapest museum XP to buy.
- **Minions**: next uncrafted minion tiers ranked by coins per SkyBlock XP.
- **Slayer & dungeons**: bosses to the next slayer level with coin cost, Catacombs and class levels, floors you still need to clear.
- **Skills & collections**: levels, SkyBlock XP per skill, collections closest to their next tier.
- **Item lookup**: any item's crafting tree priced with the cheapest route for each ingredient, NPC shops and mob drops.
- **Shopping list**: tick items anywhere, copy the list as text.

## Data sources

[docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) lists every API and data file the app uses, and where the maximum level comes from. Keys are only sent to api.hypixel.net and, if you set a SkyCrypt key, to api.shiiyu.moe.

This app is not affiliated with or endorsed by Hypixel or SkyCrypt.
