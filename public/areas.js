// Übersicht, Perks, Shards, Items, Dungeons, Magical Power. Each function returns HTML; app.js owns the state, the click
// handling and the Merkzettel. `data-ui="key=value"` sets one value of `ui` and redraws.
import { $t, $game, num, fmt, locale } from '/i18n.js';

const RAR = { COMMON: 'Common', UNCOMMON: 'Uncommon', RARE: 'Rare', EPIC: 'Epic', LEGENDARY: 'Legendary', MYTHIC: 'Mythic', DIVINE: 'Divine', SPECIAL: 'Special', 'VERY SPECIAL': 'Very Special' };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export const ui = { home: 'day', week: '', wkLine: 'sbXp', tree: 0, perk: null, shF: 'open', shR: '', shS: 'cMax', shQ: '', shard: null, shN: 80, itC: '', itF: 'buy', itS: 'name', itQ: '', item: null, itN: 80, goal: 'damage' };

export function makeAreas(h) {
  const { esc, card, TAG, extra, noted, chkU, state } = h;
  const D = () => state().data; const budget = () => state().budget;
  const bar = (p, dim = '') => `<div class="bar ${dim}"><i style="width:${Math.max(0, Math.min(100, 100 * p))}%"></i></div>`;
  const kv = (rows) => `<dl class="kvs">${rows.filter(Boolean).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
  const seg = (key, opts) => `<div class="seg two">${opts.map(([v, t]) => `<button type="button" id="u-${key}-${v}" data-ui="${key}=${v}" class="${String(ui[key]) === String(v) ? 'on' : ''}" aria-pressed="${String(ui[key]) === String(v)}">${t}</button>`).join('')}</div>`;
  const sel = (key, opts, label) => `<select id="u-${key}" data-uisel="${key}" aria-label="${label}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${ui[key] === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const field = (key, ph) => `<input class="fld wideq" type="search" id="u-${key}" data-uiq="${key}" value="${esc(ui[key])}" placeholder="${ph}" aria-label="${ph}" autocomplete="off">`;
  const statCard = (l, v, s) => `<div class="card stat"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  const more = (key, shown, total) => (total > shown ? `<div class="acts" style="padding-top:10px"><button type="button" class="btn ghost small" data-ui="${key}=${shown + 150}">${$t`Mehr zeigen (${num(total - shown)} weitere)`}</button></div>` : '');
  const cmdBtn = (t, label) => `<button type="button" class="cmd" data-copy="${esc(t)}">${esc(t)}<span>${$t`${label} kopieren`}</span></button>`;
  const markBtn = (u) => `<div class="acts"><button type="button" class="btn small" data-mk="${esc(u)}">${noted(u) ? $t`Vom Merkzettel nehmen` : $t`Auf den Merkzettel`}</button></div>`;

  // ---------- Merkzettel rows for things that are not skill upgrades ----------
  function shardRow(s) {
    if (s.unit == null || !s.left) return null;
    const buy = Math.max(s.buy, 0);
    return extra({ u: `shard-${s.key}`, id: `shard-${s.key}`, n: $t`${s.name} bis Stufe ${s.max}`, on: $t`Attribut`, a: 1, stat: null, g: 0, p: 0, c: Math.round(s.cMax), ah: false, w: buy ? { parts: [[s.pid, 1]], q: buy, unit: s.unit } : null, buy: `${num(buy)} ${s.shard} Shard`, cmd: `${s.shard} Shard`,
      t: $t`Du hast Stufe ${s.level}`, steps: [buy ? $t`${num(buy)} ${s.shard} Shards im Bazaar kaufen` : $t`Du hast schon alle Shards`, $t`In die Hunting Box legen (Rechtsklick mit dem Shard)`, $t`In der Hunting Box einlösen`] });
  }
  const WAY = { bazaar: 'bz', ah: 'ah', npc: 'npc' };
  function itemRow(id, name, unit, way, t = '') {
    return extra({ u: `item-${id}`, id: `item-${id}`, n: name, on: $t`Item`, stat: null, g: 0, p: 0, c: Math.round(unit), ah: way === 'ah', craft: way === 'cr', npc: way === 'npc', w: way === 'cr' || way === 'npc' ? null : { parts: [[id, 1]], q: 1, unit }, buy: `1 ${name}`, cmd: name, t,
      steps: [way === 'cr' ? $t`Zutaten kaufen und im Recipe Book craften` : way === 'npc' ? $t`Beim NPC kaufen` : $t`Im ${way === 'ah' ? $t`Auktionshaus` : 'Bazaar'} kaufen`, $t`Benutzen oder anziehen`] });
  }

  /** Fresh prices for what is already on the Merkzettel. */
  function refreshNoted() {
    for (const u of h.notedKeys()) {
      const s = u.startsWith('shard-') && D().shards.list.find((x) => `shard-${x.key}` === u); if (s) shardRow(s);
      const x = u.startsWith('item-') && state().items?.find((y) => `item-${y[0]}` === u); if (x && best(x)) itemRow(x[0], x[1], best(x), wayOf(x));
    }
  }

  // ---------- Übersicht ----------
  function since(days) {
    const H = D().history?.snapshots || []; const last = H.at(-1); if (H.length < 2) return null;
    const day = (x) => Date.parse(`${x.date}T12:00:00`) / 864e5; const old = [...H].reverse().find((x) => day(last) - day(x) >= days) || H[0];
    return { old, last, days: Math.round(day(last) - day(old)) };
  }
  const delta = (k, f = num) => { const s = since(7); if (!s || s.old[k] == null || s.last[k] == null) return ''; const d = s.last[k] - s.old[k]; return Math.abs(d) < 0.005 ? $t`unverändert seit ${s.days} Tagen` : `<span class="${d > 0 ? 'good' : 'bad'}">${d > 0 ? '+' : '−'}${f(Math.abs(d))}</span> ${$t`in ${s.days === 1 ? $t`1 Tag` : $t`${s.days} Tagen`}`}`; };

  function nextSteps() {
    const d = D(); const out = []; const add = (what, why, cost, go) => out.push({ what, why, cost, go });
    const f = h.week().currentFocus(); if (f) add(f.what, f.why, '', f.go);
    for (const [i, t] of d.trees.entries()) {
      const s = t.steps[0]; if (s) add(`${s.name} ${s.from} → ${s.to}`, `${t.short}, ${s.text}`, `${fmt(s.cost)} ${h.short(s.currency)}`, `perk:${i}:${s.key}`);
      if (t.tokens && t.unlock[0]) add($t`${t.unlock[0].name} freischalten`, $t`${t.short}, ${t.tokens === 1 ? $t`1 Token` : $t`${t.tokens} Tokens`} übrig`, $t`1 Token`, `perk:${i}:${t.unlock[0].key}`);
    }
    const bag = d.accessories.notInBag; if (bag.length) add($t`${bag.length === 1 ? bag[0].name : $t`${bag.length} Accessories`} in die Tasche legen`, $t`Hast du schon, zählt aber noch nicht zum Magical Power`, $t`gratis`, 'sk:mp');
    const S = h.neediest(); if (S?.step) add(S.step.n, `${S.skill.name}, +${num(S.step.g)} ${h.statName(S.step.stat)}`, fmt(S.step.c), `up:${S.step.id}`);
    const a = d.accessories.buyAll[0]; if (a) add(a.name, $t`Magical Power +${a.gain}`, fmt(a.unit), 'sk:mp');
    const fl = d.dungeons.floors.find((f) => !f.done && f.req <= d.dungeons.catacombs.level); if (fl) add($t`${fl.id === 'Entrance' ? $t`Dungeon-Eingang` : fl.id} zum ersten Mal schaffen`, $t`Dungeons, +${fl.xp} SkyBlock-XP`, $t`gratis`, 'sk:dung');
    const sh = d.shards.list.filter((s) => s.level && s.cNext != null && s.left).sort((x, y) => x.cNext - y.cNext)[0]; if (sh) add($t`${sh.name} auf Stufe ${sh.level + 1}`, $t`Shards, noch ${sh.toNext} ${sh.shard}`, fmt(sh.cNext), `sh:${sh.key}`);
    const m = d.museum?.ownedNotDonated?.[0]; if (m) add($t`${m.name} spenden`, $t`Museum, +${m.xp} SkyBlock-XP`, $t`gratis`, null);
    const sl = d.slayers.filter((s) => !s.maxed && s.xp > 0).sort((x, y) => (x.options.at(-1)?.bosses ?? 1e9) - (y.options.at(-1)?.bosses ?? 1e9))[0]; const o = sl?.options.at(-1);
    if (o) add($t`${sl.name} Level ${sl.level + 1}`, $t`Slayer, ${num(o.bosses)} Bosse auf Tier ${o.tier}`, o.coins ? fmt(o.coins) : '', null);
    return out;
  }
  function spark() {
    const H = (D().history?.snapshots || []).filter((x) => x.sbXp != null).slice(-30); if (H.length < 2) return `<p class="soft" style="margin:0">${$t`Ab morgen siehst du hier deinen Verlauf. Die App speichert jeden Tag, an dem du sie öffnest, einen Stand.`}</p>`;
    const lo = Math.min(...H.map((x) => x.sbXp)); const hi = Math.max(...H.map((x) => x.sbXp)); const t = H.map((x) => Date.parse(x.date)); const W = 400; const Y = 90;
    const pts = H.map((x, i) => `${((t[i] - t[0]) / Math.max(1, t.at(-1) - t[0]) * W).toFixed(1)},${(Y - 4 - ((x.sbXp - lo) / Math.max(1, hi - lo)) * (Y - 10)).toFixed(1)}`);
    const dt = (x) => new Date(x).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
    const pace = D().history.pace;
    return `<svg class="spark" viewBox="0 0 ${W} ${Y}" preserveAspectRatio="none" role="img" aria-label="${$t`SkyBlock-XP von ${num(lo)} bis ${num(hi)}`}"><polygon points="0,${Y} ${pts.join(' ')} ${W},${Y}" fill="#3ddc8422"/><polyline points="${pts.join(' ')}" fill="none" stroke="#3ddc84" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><div class="ends"><span>${$t`${dt(t[0])}: Level ${num(Math.floor(H[0].sbXp / 100))}`}</span><span>${$t`${dt(t.at(-1))}: Level ${num(Math.floor(H.at(-1).sbXp / 100))}`}</span></div>${pace ? `<p class="fine">${$t`Im Schnitt ${num(Math.round(pace))} SkyBlock-XP am Tag.`}</p>` : ''}`;
  }
  const line = (l, v, p, go, s = '') => `<${go ? `button type="button" data-hit="${go}"` : 'div'} class="ml"><b>${l}</b><span class="lvl">${v}</span>${bar(p)}${s ? `<small>${s}</small>` : ''}</${go ? 'button' : 'div'}>`;
  function overview() {
    if (ui.home === 'week') return h.week().page();
    const d = D(); const s = d.summary; const dg = d.dungeons; const sk = h.skills(); const avg = sk.reduce((a, x) => a + x.level, 0) / sk.length; const N = nextSteps(); const sh = d.shards;
    const cls = dg.classes; const cAvg = cls.length ? cls.reduce((a, c) => a + c.level, 0) / 5 : 0; const cat = Object.fromEntries(d.breakdown.categories.map((c) => [c.key, c]));
    const mus = (d.museum?.categories || []).filter((c) => c.key !== 'special'); const musAll = mus.reduce((a, c) => a + c.total, 0); const g = d.garden;
    return `<div class="dash" data-sc="m"><div class="tb wk-top">${h.week().tabs()}</div><div class="stats">
      ${statCard($t`SkyBlock-Level`, `${num(s.sbLevel)}<small> / ${num(d.plan.maxLevel)}</small>`, `${bar(s.sbXp / d.plan.maxXp)}${delta('sbXp', (v) => `${num(v)} XP`) || $t`${num(100 - (s.sbXp % 100))} XP bis ${s.sbLevel + 1}`}`)}
      ${statCard($t`Coins`, fmt((s.purse || 0) + (s.bank || 0)), delta('coins', fmt) || (s.bank == null ? $t`Bank nicht sichtbar` : $t`davon Bank ${fmt(s.bank)}`))}
      ${statCard($t`Skill-Schnitt`, num(Math.round(avg * 10) / 10), delta('skillAvg') || $t`${sk.filter((x) => x.level >= x.max).length} von ${sk.length} auf Maximum`)}
      ${statCard($t`Magical Power`, num(s.magicalPower), delta('mp') || $t`${d.accessories.ownedCount} Accessories`)}
      ${statCard($t`Catacombs`, num(dg.catacombs.level), delta('catacombs') || $t`Klassen-Schnitt ${num(Math.round(cAvg * 10) / 10)}`)}
      ${statCard($t`Attribut-Stufen`, sh.known ? num(sh.levels) : $t`unbekannt`, delta('shardLevels') || $t`von ${num(sh.maxLevels)}, ${sh.maxed} auf Maximum`)}</div>
    <div class="dcols"><div class="col">
      ${card($t`Als Nächstes`, `<div class="nexts">${N.map((x) => `<${x.go ? `button type="button" data-hit="${esc(x.go)}"` : 'div'} class="nx"><b>${esc(x.what)}</b><span class="hi">${x.cost}</span><small>${esc(x.why)}</small></${x.go ? 'button' : 'div'}>`).join('')}</div>`)}</div>
    <div class="col">${card($t`Skills`, `<div class="mls">${sk.map((x) => line(x.name, `${x.level} / ${x.max}`, (x.level + (x.level < x.max ? x.progress : 0)) / x.max, `sk:${x.id}`)).join('')}</div>`)}
      ${card($t`Slayer`, `<div class="mls">${d.slayers.map((x) => line(x.name.split(' ')[0], x.maxed ? $t`${x.level}, Maximum` : $t`Level ${x.level}`, x.maxed ? 1 : x.xp / Math.max(1, x.xp + x.xpToNext), null, x.maxed ? '' : $t`noch ${fmt(x.xpToNext)} XP`)).join('')}</div>`)}
      ${card($t`Verlauf`, spark())}</div>
    <div class="col">${card($t`Bäume und Dungeons`, `<div class="mls one">${d.trees.map((t, i) => line(t.name, `${t.tier} / ${t.maxTier}`, t.maxed ? 1 : t.progress, `tree:${i}`, t.maxed ? $t`${t.maxedPerks} von ${t.perks.length} Perks auf Maximum` : $t`noch ${fmt(t.xpToNext)} XP bis Tier ${t.tier + 1}`)).join('')}
        ${line($t`Catacombs`, `${dg.catacombs.level} / 50`, dg.catacombs.maxed ? 1 : dg.catacombs.progress, 'sk:dung', dg.catacombs.maxed ? '' : $t`noch ${fmt(dg.catacombs.xpToNext)} XP bis ${dg.catacombs.level + 1}`)}
        ${cls.map((c) => line(cap(c.name), `${c.level} / 50`, c.level / 50, 'sk:dung')).join('')}</div>`)}
      ${card($t`Sammeln`, `<div class="mls one">${line($t`Shards auf Maximum`, `${sh.maxed} / ${sh.total}`, sh.levels / sh.maxLevels, 'nav:shards', sh.known ? $t`alles auf Maximum kostet ${fmt(sh.cost)}` : $t`Attribute sind in den Daten nicht enthalten`)}
        ${g.available ? line($t`Garden`, `${g.level} / ${g.maxLevel}`, g.level / g.maxLevel, null, $t`${g.milestones} Crop-Milestones, ${g.uniqueVisitors} Besucher`) : ''}
        ${line($t`Pets`, `${d.pets.uniquePets} / ${d.pets.totalPets}`, d.pets.uniquePets / d.pets.totalPets, null, $t`Pet Score ${num(d.pets.score)}, ${d.pets.maxedPets} auf Maximum`)}
        ${line($t`Bestiary`, `${num(d.bestiary.tiers)} / ${num(d.bestiary.maxTiers)}`, d.bestiary.tiers / Math.max(1, d.bestiary.maxTiers), null)}
        ${d.museum?.apiOn ? line($t`Museum`, `${num(d.museum.donatedCount)} / ${num(musAll)}`, d.museum.donatedCount / Math.max(1, musAll), null) : ''}
        ${cat.minions ? line($t`Minions (XP)`, `${num(cat.minions.earned)} / ${num(cat.minions.max)}`, cat.minions.earned / cat.minions.max, null, $t`${d.minions.craftedCount} verschiedene gecraftet`) : ''}
        ${cat.collections ? line($t`Collections (XP)`, `${num(cat.collections.earned)} / ${num(cat.collections.max)}`, cat.collections.earned / cat.collections.max, null) : ''}
        ${cat.fairySouls ? line($t`Fairy Souls (XP)`, `${num(cat.fairySouls.earned)} / ${num(cat.fairySouls.max)}`, cat.fairySouls.earned / cat.fairySouls.max, null, $t`${s.fairySouls} gefunden`) : ''}</div>`)}</div></div></div>`;
  }

  // ---------- Perks ----------
  function perks() {
    const T = D().trees; const t = T[ui.tree] || T[0]; if (!t.perks.some((p) => p.key === ui.perk)) ui.perk = (t.steps[0] || t.unlock[0] || t.perks[0])?.key;
    const P = t.perks.find((p) => p.key === ui.perk); const step = t.steps.find((s) => s.key === ui.perk); const cur = (c) => h.currency(c);
    const minX = Math.min(...t.perks.map((p) => p.x)); const maxT = Math.max(...t.perks.map((p) => p.tier)); const nextSet = new Set(t.steps.map((s) => s.key));
    const left = T.map((x, i) => `<button type="button" id="tr-${i}" data-ui="tree=${i}" ${x === t ? 'aria-current="true"' : ''}><b>${x.name}</b><span class="lvl">${x.tier} / ${x.maxTier}</span>${bar(x.maxed ? 1 : x.progress)}<small>${x.maxed ? $t`Höchste Stufe erreicht` : $t`Noch ${fmt(x.xpToNext)} XP bis Tier ${x.tier + 1}`}</small></button>`).join('');
    const row = (k, n, lv, cost, c, txt, extraTxt = '') => `<tr class="${ui.perk === k ? 'sel' : ''}" data-ui="perk=${k}"><td><button type="button" class="item-link" data-ui="perk=${k}">${esc(n)}</button><div class="sub">${esc(txt)}</div></td><td class="n">${lv}</td><td class="n hi">${cost}<div class="sub">${c}</div></td><td class="n hm">${extraTxt}</td></tr>`;
    const gain = (s) => s.stats.filter(([, v]) => v).map(([k, v]) => `<span class="good">+${num(v)}</span> ${h.statName(k)}`).join('<br>');
    return `<div class="cols"><div class="col" data-sc="l"><div class="card slist"><div class="card-head"><h2>${$t`Bäume`}</h2></div>${left}</div>
      ${card($t`Dein Vorrat`, kv([...t.money.filter((m) => m.total || m.have).map((m) => [m.name, fmt(m.have)]), t.tokens != null && [$t`Freie Tokens`, num(t.tokens)], [$t`Perks auf Maximum`, `${t.maxedPerks} / ${t.perks.length}`]]) + `${t.money.some((m) => m.total) ? '' : `<p class="fine">${$t`Dein Vorrat fehlt in den Daten. Die Kosten siehst du trotzdem.`}</p>`}`)}
      ${card($t`Zu Tier ${Math.min(t.maxTier, t.tier + 1)}`, `<p class="soft" style="margin:0">${t.maxed ? $t`Mehr Tiers gibt es nicht.` : $t`${esc(t.how)} Tier ${t.tier + 1} gibt ${t.nextSbXp ? $t`${t.nextSbXp} SkyBlock-XP und ` : ''}neue Tokens.`}</p>`)}</div>
    <div class="col" id="det" data-sc="m">
      ${card($t`Das Beste, was du jetzt leveln kannst`, t.steps.length ? `<table class="t"><thead><tr><th>${$t`Perk`}</th><th class="n">${$t`Level`}</th><th class="n">${$t`Kosten`}</th><th class="n hm">${$t`Bringt`}</th></tr></thead><tbody>${t.steps.map((s) => row(s.key, s.name, `${s.from} → ${s.to}`, fmt(s.cost), cur(s.currency), s.text, gain(s))).join('')}</tbody></table><p class="fine">${$t`Das reicht alles zusammen mit deinem Vorrat. Wichtige Perks stehen oben.`}</p>` : `<p class="soft" style="margin:0">${$t`Mit deinem jetzigen Vorrat geht gerade kein Level.`}</p>`)}
      ${t.saving.length ? card($t`Darauf sparen`, `<table class="t"><tbody>${t.saving.map((s) => row(s.key, s.name, `${s.from} → ${s.to}`, fmt(s.cost), cur(s.currency), $t`Dir fehlen noch ${fmt(s.missing)}`)).join('')}</tbody></table>`) : ''}
      ${t.unlock.length ? card(t.tokens ? $t`Freischalten, du hast ${t.tokens === 1 ? $t`1 Token` : $t`${t.tokens} Tokens`}` : $t`Als Nächstes freischalten`, `<table class="t"><tbody>${t.unlock.map((p) => row(p.key, p.name, $t`Tier ${p.tier}`, '1', $t`Token`, p.text)).join('')}</tbody></table>`) : ''}
      ${card($t`Der ganze Baum`, `<div class="tree">${Array.from({ length: maxT }, (_, i) => maxT - i).map((tier) => `<div class="tlab ${tier > t.tier ? 'far' : ''}">${tier}</div>${Array.from({ length: 7 }, (_, x) => { const p = t.perks.find((q) => q.tier === tier && q.x === x + minX); return p ? `<button type="button" data-ui="perk=${p.key}" class="pk ${p.level >= p.max ? 'max' : p.level ? 'on' : p.open ? 'open' : 'lock'} ${nextSet.has(p.key) ? 'nxt' : ''} ${p.key === ui.perk ? 'cur' : ''}" title="${esc(p.name)}"><b>${esc(p.name)}</b><span>${p.max > 1 ? `${p.level} / ${p.max}` : p.level ? $t`aktiv` : p.open ? $t`offen` : $t`gesperrt`}</span></button>` : '<i></i>'; }).join('')}`).join('')}</div><p class="fine">${$t`Grün: auf Maximum. Blau: in Arbeit. Grüner Rand: jetzt leveln.`}</p>`)}</div>
    <div class="col side3" data-sc="r"><div class="card det">${P ? `<h2 class="big">${esc(P.name)}</h2><p>${$t`${t.short} Tier ${P.tier}${P.off ? $t`, gerade ausgeschaltet` : ''}`}</p>${kv([[$t`Level`, `${P.level} / ${P.max}`], P.next != null && [$t`Nächstes Level`, `${fmt(P.next)} ${cur(P.currency)}`], P.level > 0 && P.level < P.max && P.toMax != null && [$t`Bis Maximum`, `${fmt(P.toMax)} ${cur(P.currency)}`]])}
      ${P.now ? `<h3>${$t`Jetzt`}</h3><p>${esc(P.now)}</p>` : `<h3>${$t`Auf Level 1`}</h3><p>${esc(P.text)}</p>`}${step ? `<h3>${$t`Mit deinem Vorrat auf Level ${step.to}`}</h3><p class="good">${esc(step.text)}</p>` : ''}${P.atMax && P.level < P.max ? `<h3>${$t`Auf Level ${P.max}`}</h3><p>${esc(P.atMax)}</p>` : ''}
      ${!P.level ? `<p class="fine">${!P.open ? $t`Erst ab Tier ${P.tier}, du bist auf ${t.tier}.` : P.reachable ? $t`Kostet 1 Token zum Freischalten.` : $t`Schalte zuerst einen Perk direkt daneben frei.`}</p>` : P.level < P.max && P.next == null && P.max > 1 ? `<p class="fine">${$t`Die Kosten für diesen Perk sind in keiner Quelle bekannt.`}</p>` : ''}<div style="height:12px"></div>${cmdBtn(t.id === 'hotm' ? '/hotm' : '/hotf', $t`Befehl`)}` : ''}</div></div></div>`;
  }

  // ---------- Shards ----------
  const SH = { cMax: [$t`Günstigste bis Maximum`, (a, b) => (a.cMax ?? 1e15) - (b.cMax ?? 1e15)], cNext: [$t`Günstigste nächste Stufe`, (a, b) => (a.cNext ?? 1e15) - (b.cNext ?? 1e15)], left: [$t`Wenigste Shards übrig`, (a, b) => (a.left || 1e9) - (b.left || 1e9)], unit: [$t`Preis pro Shard`, (a, b) => (a.unit ?? 1e15) - (b.unit ?? 1e15)], level: [$t`Höchste Stufe`, (a, b) => b.level - a.level || a.left - b.left], name: [$t`Name`, (a, b) => a.name.localeCompare(b.name)] };
  function shards() {
    const R = D().shards; const q = ui.shQ.trim().toLowerCase(); const F = { open: (s) => s.left > 0, started: (s) => s.left > 0 && s.level > 0, none: (s) => !s.level, max: (s) => !s.left, all: () => true };
    const L = R.list.filter((s) => F[ui.shF](s) && (!ui.shR || s.rarity === ui.shR) && (!q || `${s.name} ${s.shard} ${s.text} ${s.family} ${s.code}`.toLowerCase().includes(q))).sort(SH[ui.shS][1]);
    if (!R.list.some((s) => s.key === ui.shard)) ui.shard = L[0]?.key; const s = R.list.find((x) => x.key === ui.shard); const r = s && shardRow(s);
    let used = 0; const steps = s ? s.steps.map((n, i) => { used += n; const need = Math.max(0, used - s.have); return `<tr class="${i < s.level ? 'done' : ''}"><td>${i + 1}</td><td class="n">${n}</td><td class="n hi">${i < s.level ? $t`hast du` : need ? num(need) : $t`bereit`}</td><td class="n">${i < s.level || s.unit == null ? '' : fmt(Math.max(0, need - s.box) * s.unit)}</td></tr>`; }).join('') : '';
    return `<div class="cols"><div class="col" data-sc="l"><div class="card"><h2>${$t`Alle Attribute`}</h2>${kv([[$t`Auf Maximum`, `${R.maxed} / ${R.total}`], [$t`Stufen`, `${num(R.levels)} / ${num(R.maxLevels)}`], [$t`Shards zu kaufen`, num(R.left)], [$t`Kosten bis Maximum`, fmt(R.cost)]])}${bar(R.levels / R.maxLevels)}</div>
      <div class="card fl"><h2>${$t`Filtern`}</h2><label>${$t`Zeigen${sel('shF', [['open', $t`Noch nicht fertig`], ['started', $t`Angefangen`], ['none', $t`Noch gar nicht`], ['max', $t`Auf Maximum`], ['all', $t`Alle`]], $t`Status`)}`}</label><label>${$t`Seltenheit${sel('shR', [['', $t`Alle`], ...['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'].map((x) => [x, RAR[x]])], $t`Seltenheit`)}`}</label><label>${$t`Sortieren${sel('shS', Object.entries(SH).map(([k, v]) => [k, v[0]]), $t`Sortieren`)}`}</label></div></div>
    <div class="col" id="det" data-sc="m"><div class="card"><div class="tb">${field('shQ', $t`Attribut, Shard oder Wirkung suchen`)}<span class="muted">${$t`${num(L.length)} Attribute`}</span></div>${R.known ? '' : `<p class="fine" style="margin:0 0 8px">${$t`Deine Attribute sind in den Daten nicht enthalten, deshalb zählt alles ab Stufe 0.`}</p>`}
      <table class="t"><thead><tr><th>${$t`Attribut`}</th><th class="n">${$t`Stufe`}</th><th class="n hm">${$t`Pro Shard`}</th><th class="n">${$t`Bis Maximum`}</th><th class="n">${$t`Kosten`}</th><th class="c">${$t`Merken`}</th></tr></thead><tbody>${L.slice(0, ui.shN).map((x) => { const y = shardRow(x); return `<tr class="${x.key === ui.shard ? 'sel' : ''}" data-ui="shard=${x.key}"><td><button type="button" class="item-link r-${x.rarity}" data-ui="shard=${x.key}">${esc(x.name)}</button><div class="sub">${esc(x.shard)}${x.text ? `. ${esc(x.text)}` : ''}</div></td><td class="n">${x.level} / ${x.max}</td><td class="n hm">${x.unit == null ? `<span class="muted">${$t`kein Angebot`}</span>` : fmt(x.unit)}</td><td class="n">${x.left ? `${$t`noch ${num(x.left)}`}<div class="sub">${num(x.have)} / ${num(x.total)}</div>` : `<span class="tag ok">${$t`fertig`}</span>`}</td><td class="n hi">${x.cMax == null ? '' : fmt(x.cMax)}</td><td class="c chk">${y ? chkU(y) : ''}</td></tr>`; }).join('')}</tbody></table>${L.length ? '' : `<div class="empty">${$t`Nichts gefunden.`}</div>`}${more('shN', ui.shN, L.length)}</div></div>
    <div class="col side3" data-sc="r"><div class="card det">${s ? `<h2 class="big">${esc(s.name)}</h2><p>${esc(s.text)}</p>${kv([[$t`Shard`, `<span class="r-${s.rarity}">${esc(s.shard)}</span>`], [$t`Seltenheit`, RAR[s.rarity]], [$t`Stufe`, `${s.level} / ${s.max}`], [$t`Eingelöst`, `${num(s.have)} / ${num(s.total)}`], s.box > 0 && [$t`In der Hunting Box`, num(s.box)], s.left > 0 && [$t`Fehlen bis Maximum`, `<b class="hi">${num(s.left)}</b>`], [$t`Sofort kaufen`, s.unit == null ? $t`kein Angebot` : fmt(s.unit)], s.order && [$t`Mit Kauforder`, $t`ab ${fmt(s.order)}`], s.cNext != null && [$t`Nächste Stufe`, fmt(s.cNext)], s.cMax != null && [$t`Bis Maximum`, `<b class="hi">${fmt(s.cMax)}</b>`], s.order && s.left > 0 && [$t`Bis Maximum mit Order`, fmt(s.buy * s.order)]])}${cmdBtn(`/bz ${s.shard} Shard`, $t`Befehl`)}${r ? markBtn(r.u) : ''}` : `<div class="empty">${$t`Klick auf ein Attribut.`}</div>`}</div>
      ${s ? card($t`Stufen`, `<table class="t"><thead><tr><th>${$t`Stufe`}</th><th class="n">${$t`Shards`}</th><th class="n">${$t`Fehlen`}</th><th class="n">${$t`Kosten`}</th></tr></thead><tbody>${steps}</tbody></table><p class="fine">${$t`Fehlende Shards und Kosten gelten jeweils von heute bis zu dieser Stufe.`}</p>`) : ''}</div></div>`;
  }

  // ---------- Items ----------
  const CATS = [$t`Waffen`, $t`Rüstung`, $t`Ausrüstung`, $t`Werkzeuge`, $t`Accessories`, $t`Pets`, $t`Pet-Items`, $t`Enchants`, $t`Reforge-Steine`, $t`Gemstones`, $t`Shards`, $t`Minions`, $t`Runen`, $t`Kosmetik`, $t`Sonstiges`];
  const wayOf = (x) => (best(x) === x[6] && x[6] !== x[4] ? x[7] : x[5]);
  const best = (x) => (x[4] && x[6] ? Math.min(x[4], x[6]) : x[4] || x[6] || 0);
  function items() {
    const all = state().items; if (!all) return `<div class="card center"><h2 class="big">${state().itemsError ? $t`Die Items konnten nicht geladen werden` : $t`Lade alle Items …`}</h2><p style="margin:0">${esc(state().itemsError || $t`Das dauert nur einen Moment.`)}</p></div>`;
    const q = ui.itQ.trim().toLowerCase().split(/\s+/).filter(Boolean); const F = { buy: (x) => best(x), own: (x) => x[8], miss: (x) => !x[8] && best(x), craft: (x) => x[4] && x[6] && x[7] === 'cr' && x[6] < x[4] * 0.95, all: () => true }[ui.itF];
    const base = all.filter((x) => F(x) && q.every((w) => x[1].toLowerCase().includes(w) || x[0].toLowerCase().includes(w))); const cnt = {}; for (const x of base) cnt[x[3]] = (cnt[x[3]] || 0) + 1;
    const S = { name: (a, b) => a[1].localeCompare(b[1]), up: (a, b) => (best(a) || 1e15) - (best(b) || 1e15), down: (a, b) => best(b) - best(a), save: (a, b) => (b[4] && b[6] ? b[4] - b[6] : -1e15) - (a[4] && a[6] ? a[4] - a[6] : -1e15) }[ui.itS];
    const L = base.filter((x) => !ui.itC || x[3] === ui.itC).sort(S); const I = state().info;
    const det = () => {
      const x = all.find((y) => y[0] === ui.item); if (!x) return `<div class="empty">${$t`Klick auf ein Item, dann siehst du, wo du es am günstigsten bekommst.`}</div>`;
      const i = I?.id === x[0] ? I : null; const b = best(x); const r = b ? itemRow(x[0], x[1], b, wayOf(x)) : null; const parts = i?.craft?.parts || [];
      return `<h2 class="big r-${x[2].replace(' ', '-')}">${esc(x[1])}</h2><p>${esc([RAR[x[2]], x[3]].filter(Boolean).join(', '))}${x[8] ? $t`. Hast du schon` : ''}</p>${kv([x[4] && [TAG[x[5]], `<b class="hi">${fmt(x[4])}</b>`], i?.buy?.buyOrder && [$t`Mit Kauforder`, $t`ab ${fmt(i.buy.buyOrder)}`], x[6] && [TAG[x[7]], `<b class="hi">${fmt(x[6])}</b>`], x[4] && x[6] && x[6] < x[4] && [$t`Du sparst`, `<span class="good">${fmt(x[4] - x[6])}</span>`], i?.npc && ['NPC', esc(`${i.npc.npc}${i.npc.island ? `, ${h.place(i.npc.island)}` : ''}`)]])}
      ${b ? '' : `<p>${$t`Kein Angebot und kein Rezept mit Preisen.`}</p>`}${i && parts.length ? `<h3>${$t`Rezept`}</h3><table class="t"><tbody>${parts.map((p) => `<tr><td>${num(p.count)}× ${esc(p.name)}</td><td class="n">${p.unit == null ? '' : fmt(p.unit * p.count)}</td></tr>`).join('')}</tbody></table>` : ''}
      ${i?.requirements?.filter((r) => !/^level 0$/i.test(r)).length ? `<h3>${$t`Du brauchst`}</h3><p>${i.requirements.map((r) => esc($game(r))).join('<br>')}</p>` : ''}${i && Object.keys(i.stats).length ? `<h3>${$t`Stats`}</h3>${kv(Object.entries(i.stats).map(([k, v]) => [esc(k), num(v)]))}` : ''}${i?.drops?.length ? `<h3>${$t`Droppt von`}</h3><p>${i.drops.map((d) => esc(`${d.mob} (${d.chance})`)).join('<br>')}</p>` : ''}
      <div style="height:12px"></div>${x[5] === 'bz' ? cmdBtn(`/bz ${x[1].replace(/ \(.*/, '')}`, $t`Befehl`) : cmdBtn(x[1], $t`Name`)}${r ? markBtn(r.u) : ''}${i?.wiki ? `<p style="margin-top:12px"><a href="${esc(i.wiki)}" target="_blank" rel="noopener">${$t`Im Wiki öffnen`}</a></p>` : ''}`;
    };
    return `<div class="cols"><div class="card slist" data-sc="l"><div class="card-head"><h2>${$t`Kategorien`}</h2></div>${[['', $t`Alle Items`, base.length], ...CATS.map((c) => [c, c, cnt[c] || 0])].map(([k, n, c]) => `<button type="button" id="ic-${k}" data-ui="itC=${k}" ${ui.itC === k ? 'aria-current="true"' : ''}><b>${n}</b><span class="lvl">${num(c)}</span></button>`).join('')}</div>
    <div class="col" id="det" data-sc="m"><div class="card"><div class="tb">${field('itQ', $t`Item suchen`)}${sel('itF', [['buy', $t`Mit Preis`], ['miss', $t`Hast du nicht`], ['own', $t`Hast du`], ['craft', $t`Craften ist günstiger`], ['all', $t`Wirklich alle`]], $t`Filter`)}${sel('itS', [['name', $t`Name`], ['up', $t`Günstigste zuerst`], ['down', $t`Teuerste zuerst`], ['save', $t`Größte Ersparnis beim Craften`]], $t`Sortieren`)}</div>
      <table class="t"><thead><tr><th>${$t`Item`}</th><th class="hm">${$t`Kategorie`}</th><th class="n">${$t`Kaufen`}</th><th class="n">${$t`Craften oder NPC`}</th></tr></thead><tbody>${L.slice(0, ui.itN).map((x) => `<tr class="${x[0] === ui.item ? 'sel' : ''}" data-ui="item=${esc(x[0])}"><td><button type="button" class="item-link r-${x[2].replace(' ', '-')}" data-ui="item=${esc(x[0])}">${esc(x[1])}</button>${x[8] ? ` <span class="tag ok">${$t`hast du`}</span>` : ''}<div class="sub">${RAR[x[2]] || ''}</div></td><td class="hm muted">${x[3]}</td><td class="n ${x[4] && (!x[6] || x[4] <= x[6]) ? 'hi' : 'muted'}">${x[4] ? fmt(x[4]) : ''}</td><td class="n ${x[6] && (!x[4] || x[6] < x[4]) ? 'hi' : 'muted'}">${x[6] ? fmt(x[6]) : ''}</td></tr>`).join('')}</tbody></table>${L.length ? '' : `<div class="empty">${$t`Nichts gefunden.`}</div>`}${more('itN', ui.itN, L.length)}</div></div>
    <div class="col side3" data-sc="r"><div class="card det">${det()}</div></div></div>`;
  }

  // ---------- Dungeons and Magical Power, shown inside the Skills list ----------
  function dungeons() {
    const d = D().dungeons; const c = d.catacombs; const st = state(); const goal = Math.min(50, Math.max(c.level + 1, st.ziel.dung || c.level + 1)); const per = st.rate.dung || d.avgXp || 5000;
    const need = Math.max(0, d.xpTable.slice(0, goal).reduce((a, b) => a + b, 0) - c.xp); const low = [...d.classes].sort((a, b) => a.level - b.level)[0]; const N = [];
    for (const f of d.floors.filter((x) => !x.done && x.req <= c.level).slice(0, 3)) N.push([$t`${f.id === 'Entrance' ? $t`Den Eingang` : $t`Floor ${f.id}`} zum ersten Mal schaffen`, $t`+${f.xp} SkyBlock-XP einmalig`]);
    const lock = d.floors.find((x) => !x.done && x.req > c.level); if (lock) N.push([$t`Catacombs ${lock.req} erreichen`, $t`schaltet ${lock.id} frei`]);
    const top = [...d.floors].reverse().find((f) => f.base && f.done && f.req <= c.level); if (top && !c.maxed) N.push([$t`${top.id} laufen, bis Catacombs ${c.level + 1}`, $t`höchstens ${num(Math.ceil(c.xpToNext / top.base))} Runs, mindestens ${num(top.base)} XP pro Run`]);
    if (low && low.level < 50) N.push([$t`${cap(low.name)} spielen`, $t`deine niedrigste Klasse, jedes Klassen-Level gibt ${d.classSbXp} SkyBlock-XP`]);
    if (!c.maxed) N.push([$t`Fünf Runs am Tag machen`, $t`die ersten fünf geben 40 % mehr Catacombs-XP`]);
    const fl = (f) => `<tr><td class="hi">${f.id === 'Entrance' ? $t`Eingang` : f.id}</td><td class="n">${num(f.runs)}</td><td class="n hm">${f.base ? num(f.base) : ''}</td><td class="n">${f.req || ''}</td><td class="n">${f.done ? `<span class="tag ok">${$t`geschafft`}</span>` : f.req > c.level ? `<span class="tag lock">${$t`gesperrt`}</span>` : `<span class="tag buy">${$t`offen, +${f.xp}`}</span>`}</td></tr>`;
    return { mid: `<div class="card dh"><div><h2 class="big">${$t`Catacombs ${c.level}`}</h2><p>${c.maxed ? $t`Level 50 erreicht.` : $t`Noch ${fmt(c.xpToNext)} XP bis Level ${c.level + 1}. Das gibt ${c.sbXpNext} SkyBlock-XP.`}</p>${bar(c.maxed ? 1 : c.progress)}</div></div>
      <div class="stats">${statCard($t`Runs geschafft`, num(d.runs), d.avgXp ? $t`im Schnitt ${fmt(d.avgXp)} XP pro Run` : $t`noch keine`)}${statCard($t`Klassen-Schnitt`, num(Math.round(d.classes.reduce((a, x) => a + x.level, 0) / 5 * 10) / 10), $t`aus fünf Klassen`)}${statCard($t`Erste Siege offen`, num(d.missingFirstClears.length), $t`noch ${num(d.missingFirstClears.reduce((a, f) => a + f.xp, 0))} SkyBlock-XP`)}</div>
      ${card($t`Als Nächstes`, `<div class="nexts">${N.map(([a, b]) => `<div class="nx"><b>${a}</b><small>${b}</small></div>`).join('')}</div>`)}
      ${card($t`Floors`, `<table class="t"><thead><tr><th>${$t`Floor`}</th><th class="n">${$t`Runs`}</th><th class="n hm">${$t`Grund-XP`}</th><th class="n">${$t`Ab Catacombs`}</th><th class="n">${$t`Status`}</th></tr></thead><tbody>${d.floors.map(fl).join('')}</tbody></table>`)}`,
    side: `${card($t`Klassen`, `<div class="mls one">${d.classes.length ? d.classes.map((x) => line(cap(x.name) + (x.selected ? $t` (aktiv)` : ''), `${x.level} / 50`, x.level / 50, null, x.level >= 50 ? '' : $t`noch ${fmt(x.xpToNext)} XP`)).join('') : `<p class="soft" style="margin:0">${$t`Noch keine Klasse gespielt.`}</p>`}</div>`)}
      ${c.maxed ? '' : card($t`Wie viele Runs noch?`, `<div class="calc"><label>${$t`Ziel-Level`}<input class="fld" id="zi" type="number" min="${c.level + 1}" max="50" value="${goal}"></label><label>${$t`XP pro Run`}<input class="fld" id="ra" inputmode="decimal" value="${fmt(per)}"></label><p class="o">${$t`Noch <b>${fmt(need)}</b> XP bis Catacombs ${goal}, das sind <b>${num(Math.ceil(need / per))}</b> Runs.`}</p></div>`)}` };
  }
  function mp() {
    const d = D(); const m = d.magicalPower; const A = d.accessories; const G = m.goals[ui.goal]; const GN = { damage: $t`Schaden`, crit: $t`Crit Damage`, mana: $t`Mana`, tank: $t`Tank` };
    let left = budget(); let gain = 0; const buy = []; const rest = []; for (const a of A.buyAll) { if (a.unit <= left) { left -= a.unit; gain += a.gain; buy.push(a); } else rest.push(a); }
    const way = (x) => WAY[x.method] || 'cr'; const row = (a, far) => { const r = itemRow(a.id, a.name, a.unit, way(a), $t`Magical Power +${a.gain}`); return `<tr class="${far ? 'far' : ''}"><td><button type="button" class="item-link r-${a.rarity}" data-hit="it:${esc(a.id)}">${esc(a.name)}</button>${a.replaces.length ? `<div class="sub">${$t`Ersetzt ${esc(a.replaces.join(', '))}`}</div>` : ''}</td><td class="hm">${TAG[way(a)]}</td><td class="n good">+${a.gain}</td><td class="n hi">${fmt(a.unit)}</td><td class="n muted hm">${fmt(a.coinsPerMp)}</td><td class="c chk">${chkU(r)}</td></tr>`; };
    const rec = A.recombs.filter((r) => r.unit).slice(0, 6); const B = G.bestOwned; const pw = G.best;
    return { mid: `<div class="card dh"><div><h2 class="big">${$t`Magical Power ${num(m.magicalPower)}`}</h2><p>${$t`Jeder Punkt gibt 1 SkyBlock-XP und macht deine Accessory Power stärker.`}</p></div></div>
      <div class="stats">${statCard($t`Mit deinem Budget`, `+${num(gain)}`, $t`${buy.length} Accessories, es bleiben ${fmt(left)}`)}${statCard($t`Noch möglich`, `+${num(A.potentialMp)}`, $t`${A.buyAll.length} fehlende Accessories`)}${statCard($t`Aktive Power`, esc(cap(m.selectedPower || $t`keine`)), $t`${num(m.tuningPoints)} Tuning-Punkte`)}</div>
      ${A.notInBag.length ? card($t`Gratis: in die Tasche legen`, `<p class="soft" style="margin:0">${$t`Hast du schon, liegt aber nicht in der Accessory Bag: <b class="hi">${esc(A.notInBag.map((x) => x.name).join(', '))}</b>`}</p>`) : ''}
      ${card($t`Accessories kaufen`, `<table class="t"><thead><tr><th>${$t`Accessory`}</th><th class="hm">${$t`Wo`}</th><th class="n">${$t`MP`}</th><th class="n">${$t`Preis`}</th><th class="n hm">${$t`Coins je MP`}</th><th class="c">${$t`Merken`}</th></tr></thead><tbody>${buy.slice(0, 60).map((a) => row(a)).join('')}<tr class="cut"><td colspan="6">${buy.length ? $t`Bis hier reicht dein Budget: +${num(gain)} Magical Power` : A.buyAll.length ? $t`Dafür reicht dein Budget noch nicht` : $t`Du hast alles, was es zu kaufen gibt`}</td></tr>${rest.slice(0, 40).map((a) => row(a, 1)).join('')}</tbody></table>`)}`,
    side: `${card($t`Beste Power`, `${seg('goal', Object.entries(GN))}${kv([[$t`Deine`, G.current ? `${esc(G.current.name)}, ${num(G.current.now)}` : $t`keine`], B && [$t`Beste, die du hast`, `${esc(B.name)}, ${num(B.now)}`], [$t`Beste überhaupt`, `${esc(pw.name)}, ${num(pw.now)}`], pw.needsCombat && [$t`Braucht`, $t`Combat ${pw.combat}`], !pw.have && pw.stone && [$t`Dafür brauchst du`, `${esc(pw.stone.name)}${pw.stone.unit ? `, ${fmt(pw.stone.unit)}` : ''}`]])}<p class="fine">${$t`Zahl: ${esc(G.stat)} bei deinem Magical Power.`}</p>`)}
      ${rec.length ? card($t`Recombobulator`, `<table class="t"><tbody>${rec.map((r) => `<tr><td class="r-${r.rarity}">${esc(r.name)}</td><td class="n good">+${r.gain}</td><td class="n">${$t`${fmt(r.coinsPerMp)} je MP`}</td></tr>`).join('')}</tbody></table>`) : ''}` };
  }
  return { refreshNoted, overview, perks, shards, items, dungeons, mp };
}
