// SkyBlock XP rules from the Fandom wiki (hypixel-skyblock.fandom.com/wiki/SkyBlock_Levels/Tasks, checked Dec 21 2026).
export const XP_PER_LEVEL = 100; // 100 XP = 1 level
// Most SkyBlock XP anyone can have right now. The wiki gives no current number, so this is the level where the top of the
// leaderboard is tied (skykings.net/player-leaderboard: 626.92, checked Dec 22 2026). It rises when Hypixel adds XP tasks.
export const MAX_SB_XP = 62_692;
export const MAX_SB_LEVEL = Math.floor(MAX_SB_XP / XP_PER_LEVEL);

export const skillLevelXp = (lvl) => (lvl <= 10 ? 5 : lvl <= 25 ? 10 : lvl <= 50 ? 20 : 30);
export const SB_SKILLS = ['FARMING', 'MINING', 'COMBAT', 'FORAGING', 'FISHING', 'ENCHANTING', 'ALCHEMY', 'TAMING', 'CARPENTRY', 'HUNTING'];

export const catacombsLevelXp = (lvl) => (lvl < 40 ? 20 : 40);
export const classLevelXp = 4;
export const fairySoulXpPer5 = 10;
export const collectionTierXp = 4;
export const travelScrollXp = 15;
export const petScoreXp = 3;
export const mpXp = 1;
// Minion: unique tier crafts I..XII
export const minionTierXp = [0, 1, 1, 1, 1, 1, 1, 2, 3, 4, 6, 12, 24];
// Slayer level-ups 1..9 (per boss)
export const slayerLevelXp = [0, 15, 25, 35, 50, 70, 100, 125, 150, 150];
// Dungeon first completions
export const floorXp = { 0: 20, 1: 20, 2: 20, 3: 20, 4: 20, 5: 30, 6: 30, 7: 30 };
export const masterFloorXp = 50;
export const bankUpgrades = [['Gold', 20], ['Deluxe', 25], ['Super Deluxe', 30], ['Premier', 35], ['Luxurious', 40], ['Palatial', 50]];

// Category caps as listed on the Fandom Tasks page. Fairy souls are recomputed from NEU's soul count when it is higher,
// and a cap never shows below what the player already earned (caps grow when content is added).
export const CATEGORY_MAX = {
  skills: 8120, museum: 3522, fairySouls: 530, accessories: 2007, petScore: 1518, collections: 3024, minions: 2963,
  bank: 200, travel: 300, catacombs: 1220, classes: 1000, floors: 540, slayer: 3825, essenceShops: 1451,
};
