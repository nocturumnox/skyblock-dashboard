// Turn a raw Hypixel v2 profiles response into a flat, typed member summary.
import { $t } from '../../public/i18n.js';
import { decodeInventory } from '../lib/nbt.js';
import { levelFromXp, slayerLevel } from '../lib/levels.js';

const SKILLS = ['FARMING', 'MINING', 'COMBAT', 'FORAGING', 'FISHING', 'ENCHANTING', 'ALCHEMY', 'TAMING', 'CARPENTRY', 'HUNTING', 'RUNECRAFTING', 'SOCIAL'];

export function pickProfile(resp, uuid, wanted) {
  const profiles = resp?.profiles || [];
  if (!profiles.length) throw new Error($t`No SkyBlock profiles found for this player (or API access is off).`);
  const p = (wanted && profiles.find((x) => x.cute_name?.toLowerCase() === wanted.toLowerCase()))
    || profiles.find((x) => x.selected) || profiles[0];
  const member = p.members?.[uuid];
  if (!member) throw new Error($t`Player is not a member of the selected profile.`);
  return { profile: p, member, list: profiles.map((x) => ({ id: x.profile_id, name: x.cute_name, mode: x.game_mode || 'normal', selected: !!x.selected })) };
}

function safeDecode(b64) { try { return decodeInventory(b64); } catch { return []; } }

export function collectItems(member) {
  if (member.__items) return member.__items; // already simplified (SkyCrypt source)
  const inv = member.inventory || {};
  const groups = {
    inventory: inv.inv_contents?.data,
    armor: inv.inv_armor?.data,
    equipment: inv.equipment_contents?.data,
    wardrobe: inv.wardrobe_contents?.data,
    enderchest: inv.ender_chest_contents?.data,
    vault: inv.personal_vault_contents?.data,
    accessories: inv.bag_contents?.talisman_bag?.data,
    fishing_bag: inv.bag_contents?.fishing_bag?.data,
    quiver: inv.bag_contents?.quiver?.data,
  };
  const out = {};
  for (const [k, v] of Object.entries(groups)) out[k] = safeDecode(v);
  // Newer storage: armor/equipment loadouts (they replaced the wardrobe) and the farming and hunting toolkits.
  const blobs = (node) => (!node || typeof node !== 'object' ? [] : typeof node.data === 'string' ? safeDecode(node.data) : Object.values(node).flatMap(blobs));
  out.loadouts = blobs(member.loadout);
  out.toolkits = [...blobs(member.garden_player_data?.farming_toolkit), ...blobs(member.foraging?.hunting_toolkit)];
  out.backpacks = Object.values(inv.backpack_contents || {}).flatMap((b) => safeDecode(b?.data));
  return out;
}

export function summarizeMember({ profile, member, uuid, name, neu }) {
  const lv = neu.constants.leveling || {};
  const caps = { ...(lv.leveling_caps || {}) };
  // Farming cap +1 per Anita "farming_level_cap" perk; taming cap rises with pets sacrificed.
  const farmPerk = member.jacobs_contest?.perks?.farming_level_cap || 0;
  caps.farming = (caps.farming || 50) + farmPerk;
  caps.foraging = (caps.foraging || 50) + (member.player_data?.experience?.SKILL_FORAGING_extra_level_cap || 0);
  const sacrificed = member.pets_data?.pet_care?.pet_types_sacrificed?.length || 0;
  caps.taming = Math.max(caps.taming || 50, 50 + sacrificed);

  const exp = member.player_data?.experience || {};
  const skills = {};
  for (const s of SKILLS) {
    const xp = exp[`SKILL_${s}`];
    if (xp == null && s !== 'HUNTING') { skills[s] = null; continue; }
    const key = s.toLowerCase();
    const table = s === 'RUNECRAFTING' ? lv.runecrafting_xp : s === 'SOCIAL' ? lv.social : lv.leveling_xp;
    skills[s] = levelFromXp(xp || 0, table || [], caps[key] || 50);
  }

  const slayers = {};
  for (const [k, v] of Object.entries(member.slayer?.slayer_bosses || {})) {
    const t = lv.slayer_xp?.[k];
    if (t) slayers[k] = { ...slayerLevel(v.xp || 0, t), kills: Object.entries(v).filter(([kk]) => kk.startsWith('boss_kills_tier_')).reduce((a, [, n]) => a + n, 0) };
  }

  const dun = member.dungeons || {};
  const cata = levelFromXp(dun.dungeon_types?.catacombs?.experience || 0, lv.catacombs || [], 50);
  const classes = {};
  for (const [c, v] of Object.entries(dun.player_classes || {})) classes[c] = levelFromXp(v.experience || 0, lv.catacombs || [], 50);
  const floors = {};
  for (const [k, v] of Object.entries(dun.dungeon_types?.catacombs?.tier_completions || {})) if (k !== 'total') floors[k] = v;
  const mmFloors = {};
  for (const [k, v] of Object.entries(dun.dungeon_types?.master_catacombs?.tier_completions || {})) if (k !== 'total') mmFloors[k] = v;

  // HotM moved from mining_core to skill_tree; old profiles and SkyCrypt still use mining_core.
  const hotmXp = member.skill_tree?.experience?.mining ?? member.mining_core?.experience ?? 0;
  const hotm = levelFromXp(hotmXp, lv.HOTM || [], 10);
  const items = collectItems(member);
  const pets = (member.pets_data?.pets || []).map((p) => ({ type: p.type, tier: p.tier, exp: p.exp || 0, active: !!p.active, heldItem: p.heldItem || null }));

  return {
    uuid, name,
    profileId: profile.profile_id,
    profileName: profile.cute_name,
    gameMode: profile.game_mode || 'normal',
    sbXp: member.leveling?.experience || 0,
    sbLevel: Math.floor((member.leveling?.experience || 0) / 100),
    completedTasks: member.leveling?.completed_tasks || [],
    purse: member.currencies?.coin_purse || 0,
    bank: profile.banking?.balance ?? null,
    fairySouls: member.fairy_soul?.total_collected || 0,
    magicalPower: member.accessory_bag_storage?.highest_magical_power || 0,
    selectedPower: member.accessory_bag_storage?.selected_power || null,
    skills, caps, slayers,
    dungeons: { catacombs: cata, classes, floors, mmFloors, selectedClass: dun.selected_dungeon_class || null },
    hotm,
    collections: member.collection || {},
    unlockedCollTiers: member.player_data?.unlocked_coll_tiers || [],
    farmingPerk: member.jacobs_contest?.perks?.double_drops || 0,
    craftedMinions: member.player_data?.crafted_generators || [],
    pets,
    items,
    trophyFish: member.trophy_fish || {},
    bestiary: member.bestiary || {},
    miningCore: { ...(member.mining_core || {}), experience: hotmXp, nodes: member.skill_tree?.nodes?.mining ?? member.mining_core?.nodes ?? {},
      tokens_spent: member.skill_tree?.tokens_spent?.mountain ?? member.mining_core?.tokens_spent ?? 0 },
    forestTree: { experience: member.skill_tree?.experience?.foraging ?? null, nodes: member.skill_tree?.nodes?.foraging || {}, whispers: member.foraging_core?.whispers || {},
      tokens_spent: Object.entries(member.skill_tree?.tokens_spent || {}).filter(([k]) => k.startsWith('forest')).reduce((a, [, v]) => a + v, 0) },
    attributeStacks: member.attributes?.stacks || null,
    shardsOwned: member.shards?.owned || [],
    accessoryBag: member.accessory_bag_storage || {},
    gardenPlayer: member.garden_player_data || {},
    apiFlags: {
      inventory: Boolean(member.inventory?.inv_contents),
      skills: Object.keys(exp).length > 0,
      collections: Boolean(member.collection),
      bank: profile.banking != null,
    },
  };
}

/** Every item id the player owns anywhere we can see (inventory, wardrobe, chests, bags, pets). */
export function ownedIds(summary) {
  const s = new Set();
  for (const list of Object.values(summary.items)) for (const it of list) s.add(it.id);
  return s;
}
