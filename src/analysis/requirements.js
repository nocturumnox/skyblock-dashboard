// Check NEU "Requires ..." lines against the player's summary.
export function checkRequirement(text, s) {
  let m = text.match(/^(\w+) Skill (\d+)/i);
  if (m) {
    const sk = s.skills[m[1].toUpperCase()];
    const have = sk?.level ?? 0;
    return { text, met: have >= Number(m[2]), have, need: Number(m[2]) };
  }
  m = text.match(/Heart of the Mountain Tier (\d+)/i);
  if (m) return { text, met: s.hotm.level >= Number(m[1]), have: s.hotm.level, need: Number(m[1]) };
  m = text.match(/^(\w+) Slayer (\d+)/i);
  if (m) {
    const map = { revenant: 'zombie', zombie: 'zombie', tarantula: 'spider', spider: 'spider', wolf: 'wolf', sven: 'wolf', enderman: 'enderman', voidgloom: 'enderman', blaze: 'blaze', inferno: 'blaze', vampire: 'vampire' };
    const key = map[m[1].toLowerCase()];
    const have = s.slayers[key]?.level ?? 0;
    return { text, met: have >= Number(m[2]), have, need: Number(m[2]) };
  }
  m = text.match(/Catacombs (?:Skill |Level )?(\d+)/i);
  if (m) return { text, met: s.dungeons.catacombs.level >= Number(m[1]), have: s.dungeons.catacombs.level, need: Number(m[1]) };
  return { text, met: null };
}
