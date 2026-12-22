# SkyBlock Planner

A local Linux desktop app for Hypixel SkyBlock progression. It reads your profile from the Hypixel API. The app (in German) has three areas:

- **Übersicht**: everything at a glance: SkyBlock level, coins, skill average, Magical Power, Catacombs and attributes with the change over the last week, the best next step in every area, and a progress bar for each skill, slayer, tree, class and collection. Every tile opens its area.
- **Skills**: every skill, neediest first, with its most important stats. Each stat shows what you have now and every upgrade that raises it (reforges, enchants, gemstones, attributes, pets, new gear), ranked by coins per point with live prices and cut off at your budget or at a target value. Click an upgrade for the steps.
  Dungeons (floors, classes, runs needed) and Magical Power (accessories by coins per point, best power) sit at the end of the same list.
- **Perks**: Heart of the Mountain and Heart of the Forest. What to level right now with your powder or whispers, what to unlock with tokens, what to save for, and the whole tree to click through.
- **Shards**: all attributes with price per shard, how many you have, how many are left to the maximum and what that costs.
- **Items**: every item with its price to buy, craft or get from an NPC, by category, with recipe, requirements and drops.
- **Loadouts**: which pet and attributes fit leveling, farming, coins and so on, what you already own and what the rest costs.
- **Merkzettel**: what you ticked, grouped by Bazaar, Auction House and crafting.

"Now" values count gear, your best pet and attributes. Skill levels, perks and buffs are not in there: type the in-game value once and the app keeps the difference. Ticks, corrections and your budget are saved per profile. Stat values come from the NEU item repo; `src/data/skillplan.js` only lists which of them matter. Skill and loadout texts live there too.

The older screens are still there: Settings → "Alte Ansichten öffnen" (`public/classic.html`):

- **Path to 200**: how much SkyBlock XP you still need, how much per day for your deadline, and a ranked "today's plan" mixing free wins, cheap buys and the best grinds.
- **Gear progression**: rod, armor, equipment and tool ladders for fishing, mining, farming, foraging and combat. What you own, what's next, the cheapest route (Bazaar, Auction House, NPC, craft or forge) and whether you meet the requirements.
- **Accessories**: missing talismans ranked by coins per Magical Power (1 MP = 1 SkyBlock XP), upgrades in a chain, recombobulator targets, and accessories that are not in your bag.
- **Magical Power optimizer**: pick a goal (mana, damage, crit damage, tank). It ranks every Accessory Power for that goal at your MP, says which power stone unlocks the best one, and shows the stat each accessory on the buy list adds.
- **Pets**: Pet Score (3 SkyBlock XP each) and its Magic Find milestones, the cheapest missing pets per score point, pets closest to max level, and the best held item for each.
- **Garden & farming**: Garden level, crop milestones, plots, the visitors waiting now with what they cost you, and the Composter upgrades in buying order.
- **Heart of the Mountain**: tier progress and its SkyBlock XP, the perks to buy next with powder costs, and powder toward SkyBlock XP.
- **Bestiary**: milestone progress, the families closest to their next tier, and families with no kills yet.
- **Mayor & events**: the current mayor and minister, what their perks change for you, and which mayors are worth waiting for. Tips also show as a purple strip on the tabs they affect (can be turned off).
- **Progress history**: one snapshot a day of SkyBlock XP, coins, skill average, MP and Pet Score, with a chart of your pace against your level goal.
- **Museum**: items you own but never donated, and the cheapest museum XP to buy.
- **Minions**: next uncrafted minion tiers ranked by coins per SkyBlock XP.
- **Slayer & dungeons**: bosses to the next slayer level with coin cost, Catacombs and class levels, floors you still need to clear.
- **Skills & collections**: levels, SkyBlock XP per skill, collections closest to their next tier.
- **Item lookup**: any item's crafting tree priced with the cheapest route for each ingredient, NPC shops and mob drops.
- **Shopping list**: tick items anywhere, copy the list as text.

Everything runs on your computer. Your API keys never leave it except to talk to api.hypixel.net and, if you set a SkyCrypt key, api.shiiyu.moe.

## Requirements

- Node.js 20 or newer (`node --version`)
- `tar` and `curl` (standard on Linux)
- For the window (same stack as mbf): `python-gobject`, `gtk3`, `webkit2gtk-4.1`
  (Arch: `sudo pacman -S --needed python-gobject gtk3 webkit2gtk-4.1 nodejs`)

No `npm install` is needed: the app has zero Node dependencies.

## Run it

```bash
cd ~/Projects/skyblock-dashboard
./install-desktop.sh              # once: ~/.local/bin/skyblock-planner + rofi entry "SkyBlock Planner"
skyblock-planner                  # or open it from rofi (Alt+D)
```

The window is `skyblock-planner.py`, a GTK3 app like mbf. It starts the local server
(`node src/server.js`) in the background, shows the UI in a WebKit2GTK view and stops the server
when you close it. Wiki links open in your normal browser. A second call brings the open window
to the front. Keys: Ctrl+R reload, Ctrl +/- zoom, Ctrl+Q quit, F12 inspector.

- `skyblock-planner --demo` opens with the sample profile
- `skyblock-planner --snapshot out.png` renders once off screen and saves a PNG (test)
- `npm run server` runs only the server, at http://127.0.0.1:7420

First start downloads the NotEnoughUpdates item repo (about 30 s, cached in `~/.cache/skyblock-dashboard`, refreshed daily).

1. Get a Hypixel API key at https://developer.hypixel.net/ (sign in, **Create App**, **Personal API Key**; a development key works too but expires after a few days). Or, without a Hypixel key, request a SkyCrypt API key at https://sky.shiiyu.moe/dashboard/developer and paste it in Settings; SkyCrypt only has players viewed on sky.shiiyu.moe recently.
   Development keys expire after 3 days. The app remembers when you pasted the key, shows a reminder a day before it
   expires (and a red notice once it has expired or Hypixel answers 403), with a button that opens
   https://developer.hypixel.net/dashboard in your browser. Make a new key there and paste it in Settings; the app never
   renews keys by itself. If Hypixel approves a personal key, set **Key type** to "does not expire".
2. Click the button at the top right, paste the key and type your Minecraft name.
3. Press **Speichern und laden**.
4. In game, turn on every API setting (SkyBlock Menu → Settings → API Settings), or inventory, bank, museum and accessories stay hidden.

Click **Beispiel ansehen** (or use `demo` as the player name) to try it with sample data and no key.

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

## Editing the progression ladders

`src/data/ladders.json` lists each gear ladder in order (item IDs from the NEU repo). Add or reorder tiers there; requirements, stats, prices and recipes are filled in automatically.

See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) for every API and data file the app uses.
