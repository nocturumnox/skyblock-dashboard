// Wiki links go to the Fandom wiki (hypixel-skyblock.fandom.com), the maintained one.
// The official wiki (hypixelskyblock.minecraft.wiki, earlier wiki.hypixel.net) was shut down in 2026,
// but NEU item "info" data still points there, so those links are rewritten to the same Fandom page.
export const FANDOM = 'https://hypixel-skyblock.fandom.com/wiki/';

const OLD_WIKIS = [
  /^https?:\/\/hypixelskyblock\.minecraft\.wiki\/w\/(.+)$/i,
  /^https?:\/\/hypixelskyblock\.minecraft\.wiki\/wiki\/(.+)$/i,
  /^https?:\/\/wiki\.hypixel\.net\/(?:w\/|wiki\/)?(.+)$/i,
];

export function fandomPage(title) {
  return FANDOM + encodeURI(String(title).trim().replace(/ /g, '_')).replace(/\?/g, '%3F');
}

// Fandom search that jumps straight to the page when the title matches exactly.
export function fandomSearch(name) {
  return FANDOM + 'Special:Search?search=' + encodeURIComponent(String(name).trim()) + '&go=Go';
}

// urls: NEU item "info" list (may hold several links); name: item display name, used when no link is given.
export function wikiLink(urls, name) {
  const list = (Array.isArray(urls) ? urls : [urls]).filter((u) => typeof u === 'string' && /^https?:/i.test(u));
  const fandom = list.find((u) => /^https?:\/\/hypixel-skyblock\.fandom\.com\//i.test(u));
  if (fandom) return fandom.replace(/^http:/i, 'https:');
  for (const u of list) {
    for (const re of OLD_WIKIS) {
      const m = u.match(re);
      if (m && m[1]) return FANDOM + m[1];
    }
  }
  const clean = String(name ?? '').replace(/§./g, '').replace(/^\[Lvl[^\]]*\]\s*/i, '').trim();
  return clean ? fandomSearch(clean) : null;
}
