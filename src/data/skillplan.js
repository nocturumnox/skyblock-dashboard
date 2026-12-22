// What the Skills and Loadouts views track. Numbers (pet, attribute, reforge, gem and enchant values) come from the
// NEU repo at run time; this file only says which of them matter for which stat. Texts are German like the UI.

/** Stat key → name as written on items. */
export const STATS = {
  FF: 'Farming Fortune', FW: 'Farming Wisdom', SW: 'Sweep', FO: 'Foraging Fortune', OW: 'Foraging Wisdom',
  MF: 'Mining Fortune', MS: 'Mining Speed', SP: 'Mining Spread', MW: 'Mining Wisdom',
  SC: 'Sea Creature Chance', FS: 'Fishing Speed', FI: 'Fishing Wisdom',
  CD: 'Crit Damage', ST: 'Strength', MG: 'Magic Find', CW: 'Combat Wisdom', HF: 'Hunting Fortune', HW: 'Hunting Wisdom',
  EW: 'Enchanting Wisdom', TW: 'Taming Wisdom', AW: 'Alchemy Wisdom',
};

/** `set`: stats that decide which owned pieces count as "your gear" for the skill. `tool`: item types of the tool slot. */
export const SKILLS = [
  { id: 'farm', key: 'FARMING', name: 'Farming', max: 60, stats: ['FF', 'FW'], set: ['FF'], tool: ['FARMING TOOL', 'HOE'], noNewTool: true, // tools level up by use
    tip: 'Rabbit aktivieren und im Garden farmen. Über Level 50 hinaus brauchst du Gold bei Jacob und kaufst die Level bei Anita.' },
  { id: 'mine', key: 'MINING', name: 'Mining', max: 60, stats: ['MF', 'MS', 'SP', 'MW'], set: ['MF', 'MS'], tool: ['PICKAXE', 'DRILL', 'GAUNTLET'],
    tip: 'Titanium gibt 100 XP pro Block, Gemstones 70, Mithril 45. Silverfish ist dafür das richtige Pet.' },
  { id: 'wood', key: 'FORAGING', name: 'Foraging', max: 54, stats: ['SW', 'FO', 'OW'], set: ['SW', 'FO'], tool: ['AXE'],
    tip: 'Mangrove gibt 20 XP pro Log, Fig 15, alle Bäume im Park nur 6. Leveln also auf Galatea.' },
  { id: 'comb', key: 'COMBAT', name: 'Combat', max: 60, stats: ['CD', 'ST', 'MG', 'CW'], set: ['ST', 'CD'], tool: ['SWORD', 'LONGSWORD', 'BOW'], noNewGear: true,
    tip: 'XP kommt von Mobs und Bestiary-Meilensteinen. Mobs auf deiner eigenen Insel geben keine.' },
  { id: 'fish', key: 'FISHING', name: 'Fishing', max: 50, stats: ['SC', 'FS', 'FI'], set: ['SC', 'FS'], tool: ['FISHING ROD'],
    tip: 'XP gibt es fürs Angeln und fürs Töten der Sea Creatures. Mehr Sea Creature Chance hilft also doppelt.' },
  { id: 'hunt', key: 'HUNTING', name: 'Hunting', max: 50, stats: ['HF', 'HW'], set: ['HF'], tool: [], tip: 'Ein Legendary Shard gibt 1.000 XP, ein Epic 500, ein Common 75.' },
  { id: 'tame', key: 'TAMING', name: 'Taming', max: 60, stats: ['TW'], set: [], tool: [], tip: 'Nimm immer ein Pet, das zum Skill passt. Sonst bekommst du weniger Taming-XP.' },
  { id: 'ench', key: 'ENCHANTING', name: 'Enchanting', max: 60, stats: ['EW'], set: [], tool: [], tip: 'Der Experimentation Table bringt mit Abstand viel XP. Guardian vorher aktivieren.' },
  { id: 'alch', key: 'ALCHEMY', name: 'Alchemy', max: 50, stats: ['AW'], set: [], tool: [], tip: 'Tränke brauen und aus dem Brewing Stand nehmen. Enchanted Melon gibt laut Wiki die meiste XP pro Coin.' },
  { id: 'carp', key: 'CARPENTRY', name: 'Carpentry', max: 50, stats: [], set: [], tool: [], tip: 'Craften gibt XP. Sapphire Power Scrolls bringen laut Wiki gut XP und lassen sich wieder verkaufen.' },
];

/** Attributes that only work in some situations but still belong on the list. NEU ability key → [stat, German note]. */
export const CONDITIONAL_ATTRIBUTES = {
  solar_power: ['FF', 'Wirkt nur am Tag'], lunar_power: ['FF', 'Wirkt nur nachts'],
  diurnal_animal: ['SW', 'Wirkt nur am Tag'], nocturnal_animal: ['SW', 'Wirkt nur nachts'],
  strong_legs: ['SW', 'Nur bei Nahkampf-Schlägen'], strong_arms: ['SW', 'Nur bei Axtwürfen'],
  fig_sharpening: ['SW', 'Nur an Fig-Bäumen'], mangrove_sharpening: ['SW', 'Nur an Mangroven'],
  lake_fishing: ['FS', 'Nur auf Fishing-Inseln'], cave_fishing: ['FS', 'Nur auf Mining-Inseln'], forest_fishing: ['FS', 'Nur auf Foraging-Inseln'],
};
/** Only one of each group works at a time, so their gains never add up. */
export const ATTRIBUTE_GROUPS = { solar_power: 'zeit-FF', lunar_power: 'zeit-FF', diurnal_animal: 'zeit-SW', nocturnal_animal: 'zeit-SW',
  fig_sharpening: 'baum', mangrove_sharpening: 'baum', strong_legs: 'schlag', strong_arms: 'schlag',
  lake_fishing: 'ort', cave_fishing: 'ort', forest_fishing: 'ort' };

/**
 * Pets per stat: { TYPE: { STAT: [sources, note] } }. A source is a statNums key, an otherNums index,
 * or [index, 'hotm'] for "per Heart of the Mountain level".
 */
export const PETS = {
  MOOSHROOM_COW: { FF: [['FARMING_FORTUNE'], 'Dazu mehr durch Strength'] },
  ELEPHANT: { FF: [[2]] }, CHICKEN: { FF: [['FARMING_FORTUNE']] }, RABBIT: { FW: [[1]] },
  BAL: { MF: [['MINING_FORTUNE']] }, SCATHA: { MF: [['MINING_FORTUNE']], MS: [['MINING_SPEED']] },
  SILVERFISH: { MF: [['MINING_FORTUNE']], MS: [[2]], MW: [[1]] },
  MITHRIL_GOLEM: { MF: [['MINING_FORTUNE']], MS: [[0], 'Nur auf Mithril'] }, MOLE: { MS: [['MINING_SPEED']] },
  GOBLIN: { MS: [[0], 'Nur auf Erze'] }, SNAIL: { SP: [[2], 'Nur auf Blöcke'] }, ARMADILLO: { SP: [[1], 'Nur auf Hard Stone'] },
  OCELOT: { OW: [[0]] }, MONKEY: { FO: [[0]] }, SLOTH: { SW: [['SWEEP']], FO: [['FORAGING_FORTUNE']] }, FROG: { SW: [['SWEEP']] },
  AMMONITE: { SC: [['SEA_CREATURE_CHANCE', [0, 'hotm']], 'Steigt mit deinem HotM-Level'] },
  MEGALODON: { SC: [['SEA_CREATURE_CHANCE']], FS: [['FISHING_SPEED']] }, FLYING_FISH: { FS: [[0]] },
  DOLPHIN: { FS: [['FISHING_SPEED']], SC: [['SEA_CREATURE_CHANCE']] }, SEAL: { FS: [['FISHING_SPEED']], SC: [['SEA_CREATURE_CHANCE']] },
  SPINOSAURUS: { FS: [['FISHING_SPEED']], SC: [['SEA_CREATURE_CHANCE']] }, BABY_YETI: { FS: [['FISHING_SPEED']], SC: [['SEA_CREATURE_CHANCE']] },
  SQUID: { FI: [[3]] }, WOLF: { CW: [[2]], CD: [['CRIT_DAMAGE']] }, ENDERMAN: { CD: [['CRIT_DAMAGE']] },
  TIGER: { CD: [['CRIT_DAMAGE']], ST: [['STRENGTH']] }, ENDER_DRAGON: { CD: [['CRIT_DAMAGE']], ST: [['STRENGTH']] }, LION: { ST: [['STRENGTH']] },
  GUARDIAN: { EW: [[1]] }, OWL: { TW: [[1], 'Wirkt auch, wenn ein anderes Pet aktiv ist'] }, WITCH: { AW: [['ALCHEMY_WISDOM']] },
};

/** Enchants with a flat value per piece. slot: tool | armor | equipment. */
export const ENCHANTS = [
  { id: 'HARVESTING', skill: 'farm', stat: 'FF', slot: 'tool' }, { id: 'PESTERMINATOR', skill: 'farm', stat: 'FF', slot: 'armor' },
  { id: 'GREEN_THUMB', skill: 'farm', stat: 'FF', slot: 'equipment', perVisitor: true },
  { id: 'FORTUNE', skill: 'mine', stat: 'MF', slot: 'tool' }, { id: 'FOREST_PLEDGE', skill: 'wood', stat: 'FO', slot: 'armor' },
  { id: 'ULTIMATE_FIRST_IMPRESSION', skill: 'wood', stat: 'SW', slot: 'tool', ultimate: true, note: 'Nur bei Nahkampf-Schlägen' },
  { id: 'ANGLER', skill: 'fish', stat: 'SC', slot: 'tool' }, { id: 'PISCARY', skill: 'fish', stat: 'FS', slot: 'tool' },
  { id: 'DIVINE_GIFT', skill: 'comb', stat: 'MG', slot: 'tool' },
];

/** Extra Farming Fortune for wearing a full set (tiered bonus, not in the item stats). From skyblock-upgrade-advisor (MIT). */
export const FULL_SET_BONUS = { MELON: 30, CROPIE: 45, SQUASH: 60, FERMENTO: 75, HELIANTHUS: 75 };

/** Loadouts: skill id → purpose → pets (best value first) with text, and attribute keys. */
export const LOADOUTS = {
  farm: {
    Leveln: { pets: [['RABBIT', 'Farming Wisdom. Das beste Pet, wenn es nur um XP geht.']], attrs: ['garden_wisdom'] },
    'Ernte und Coins': { pets: [['MOOSHROOM_COW', 'Farming Fortune und mehr durch Strength. Mit Green Bandana noch besser.'], ['ELEPHANT', 'Mehr Farming Fortune. Lohnt sich erst, wenn alles Günstigere gekauft ist.']], attrs: ['solar_power', 'fortunate_farmer', 'lunar_power'] },
    Pests: { pets: [['HEDGEHOG', 'Farming Fortune und Overbloom auf Pests, dazu mehr Schaden gegen sie.'], ['SLUG', 'Mehr Bonus Pest Chance. Zum Spawnen, danach auf Hedgehog wechseln.']], attrs: [] },
  },
  mine: {
    Leveln: { pets: [['SILVERFISH', 'Mining Wisdom und Mining Speed.']], attrs: ['cavern_wisdom'] },
    Gemstones: { pets: [['BAL', 'Mining Fortune. Die günstige Wahl.'], ['SCATHA', 'Mehr Mining Fortune, dazu Gemstone Fortune für Drills. Das Endziel.']], attrs: ['fortunate_miner', 'rotten_pickaxe'] },
    'Mithril und Powder': { pets: [['MITHRIL_GOLEM', 'Mining Speed auf Mithril und mehr Mithril Powder.']], attrs: ['rotten_pickaxe', 'fortunate_miner'] },
    'Blöcke und Erze': { pets: [['SNAIL', 'Mining Spread beim Abbau von Blöcken.'], ['GOBLIN', 'Für Erze: Ore Fortune und Mining Speed.']], attrs: ['fortunate_miner'] },
  },
  wood: {
    Leveln: { pets: [['OCELOT', 'Foraging Wisdom. Der beste Einstieg.']], attrs: ['foraging_wisdom'] },
    'Holz und Coins': { pets: [['SLOTH', 'Sweep und Foraging Fortune, bei Axtwürfen deutlich mehr.'], ['MONKEY', 'Foraging Fortune und etwas Sweep, das Sweep aber nur im Park.']], attrs: ['strong_legs', 'animal_expertise'] },
  },
  fish: {
    Leveln: { pets: [['SQUID', 'Fishing Wisdom.']], attrs: ['sea_wisdom'] },
    'Sea Creatures': { pets: [['AMMONITE', 'Sea Creature Chance, mehr mit jedem HotM-Level. Sehr günstig.'], ['MEGALODON', 'Sea Creature Chance, Fishing Speed und Magic Find auf Haie.']], attrs: ['creature_fisher'] },
    Tempo: { pets: [['FLYING_FISH', 'Das meiste Fishing Speed.'], ['DOLPHIN', 'Mehr Fishing Speed, wenn andere neben dir angeln. Die Sparversion.']], attrs: ['fishing_speed', 'lake_fishing'] },
  },
  comb: {
    Leveln: { pets: [['WOLF', 'Combat Wisdom.']], attrs: ['veteran'] },
    Schaden: { pets: [['ENDERMAN', 'Crit Damage und stark gegen Ender-Mobs.'], ['TIGER', 'Crit Damage und Ferocity. Stark gegen einzelne Gegner.']], attrs: ['light_elemental', 'wind_elemental'] },
    Coins: { pets: [['HOUND', 'Extra Coins pro getötetem Monster.']], attrs: ['magic_find'] },
  },
};
