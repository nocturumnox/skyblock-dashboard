// SkyBlock Planner UI. Vanilla JS, talks to the local server's /api.
import { $t, $game, fmt as fmtCoins, locale, inText, sameText, getLang, LANGS, switchLang, translatePage } from '/i18n.js';

translatePage();
const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
const state = { data: null, tab: (location.hash || '#plan').slice(1), gearArea: null, status: null };

// ---------- formatting helpers ----------
const fmt = (n) => (n == null || Number.isNaN(n) ? '—' : fmtCoins(n));
const num = (n) => (n == null ? '—' : Math.round(n).toLocaleString(locale()));
const dec = (n, d) => Number(n).toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const title = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1).toLowerCase();
const rar = (r) => (r ? `r-${String(r).split(' ')[0]}` : '');
const pct = (x) => `${Math.round(Math.min(1, Math.max(0, x || 0)) * 100)}%`;
const bar = (p, dim) => `<div class="bar${dim ? ' dim' : ''}"><i style="width:${pct(p)}"></i></div>`;
const METHOD = { bazaar: 'Bazaar', ah: $t`Auction House`, npc: 'NPC', craft: $t`Craft`, forge: $t`Forge`, trade: $t`NPC trade`, farm: $t`Farm / drop`, either: $t`Buy or craft`, buy: $t`Buy`, unknown: $t`No data`, grind: $t`Grind`, explore: $t`Explore`, free: $t`Free`, mixed: $t`Mixed`, coins: $t`Coins`, owned: $t`Owned` };
/** The saved route can be in the other language. */
const routeOf = (x) => Object.keys(METHOD).find((k) => sameText(METHOD[k], x.route));
const TAGCLASS = { owned: 'ok', bazaar: 'buy', ah: 'buy', buy: 'buy', free: 'ok', craft: 'craft', forge: 'craft', npc: 'npc', trade: 'npc', farm: 'farm' };
const tag = (m, text) => `<span class="tag ${TAGCLASS[m] || (['ok', 'lock', 'npc', 'craft', 'buy', 'farm'].includes(m) ? m : '')}">${esc(text || METHOD[m] || m)}</span>`;
const itemLink = (id, name, rarity) => `<button type="button" class="item-link ${rar(rarity)}" data-item="${esc(id)}">${esc(name || id)}</button>`;
const stat = (l, v, s, extra = '') => `<div class="card stat"><div class="l">${esc(l)}</div><div class="v">${v}</div><div class="s">${esc(s || '')}</div>${extra}</div>`;
const card = (h, body, style = 'flex:1 1 420px', head = '') => `<div class="card" style="${style}"><div class="card-head"><h2>${esc(h)}</h2>${head}</div>${body}</div>`;
const reqTag = (r) => (r.met === false ? tag('lock', $t`${$game(r.text)} · you: ${r.have}`) : r.met ? tag('ok', `${$game(r.text)} ✓`) : tag('', $game(r.text)));
const empty = (t) => `<div class="empty">${esc(t)}</div>`;

async function api(path, opts) {
  const r = await fetch(path, opts);
  const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}
function showError(msg, soft = false) { const e = $('#error'); e.textContent = msg || ''; e.className = soft ? 'notice' : 'error'; e.classList.toggle('hidden', !msg); }

// ---------- Hypixel dev key expiry reminder ----------
// The app only reminds; making the new key happens on Hypixel's dashboard (opens in the normal browser).
const when = (iso) => new Date(iso).toLocaleString(locale(), { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const timeLeft = (h) => (h >= 36 ? $t`${Math.round(h / 24)} days` : h >= 1.5 ? $t`${Math.round(h)} hours` : $t`${Math.max(1, Math.round(h * 60))} minutes`);
function keyNoticeHtml(k) {
  const dash = `<a class="btn" href="${esc(k.dashboardUrl)}" target="_blank" rel="noopener">${$t`Open Hypixel dashboard`}</a>`;
  const paste = state.tab === 'settings' ? '' : `<a class="btn ghost" href="#settings">${$t`Paste new key`}</a>`;
  if (k.state === 'rejected') return { cls: 'bad', html: `<div class="msg">${$t`<b>Hypixel rejected your API key (403).</b> It has most likely expired. Make a new development key on the Hypixel dashboard and paste it in Settings.`}</div>${dash}${paste}` };
  if (k.state === 'expired') return { cls: 'bad', html: `<div class="msg">${$t`<b>Your Hypixel key has probably expired</b> (saved ${esc(when(k.savedAt))}, development keys last ${k.ttlHours / 24 === 3 ? $t`3 days` : $t`${k.ttlHours} hours`}). Make a new one and paste it in Settings.`}</div>${dash}${paste}` };
  if (k.state === 'soon') return { cls: '', hide: true, html: `<div class="msg">${$t`<b>Your Hypixel key expires in about ${esc(timeLeft(k.hoursLeft))}</b> (around ${esc(when(k.expiresAt))}). Make a new development key before then and paste it in Settings.`}</div>${dash}${paste}<button type="button" class="linkbtn" id="keyHide">${$t`Remind me later`}</button>` };
  return null;
}
function renderKeyNotice() {
  const el = $('#keyNotice');
  const k = state.status?.config?.keyStatus;
  const n = k && keyNoticeHtml(k);
  const hiddenFor = localStorage.getItem('keyNoticeHidden');
  if (!n || (n.hide && hiddenFor && hiddenFor === k.savedAt)) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.className = `keynotice ${n.cls}`;
  el.innerHTML = n.html;
  const h = $('#keyHide', el);
  if (h) h.addEventListener('click', () => { localStorage.setItem('keyNoticeHidden', k.savedAt); renderKeyNotice(); });
}
async function refreshStatus() {
  const st = await api('/api/status').catch(() => null);
  if (st) state.status = st;
  renderKeyNotice();
  return st;
}

// ---------- shopping list (kept in localStorage) ----------
const list = {
  get: () => { try { return JSON.parse(localStorage.getItem('shoppingList') || '[]'); } catch { return []; } },
  set(v) { localStorage.setItem('shoppingList', JSON.stringify(v)); updateCount(); },
  has: (id) => list.get().some((x) => x.id === id),
  toggle(entry) { const l = list.get(); const i = l.findIndex((x) => x.id === entry.id); if (i >= 0) l.splice(i, 1); else l.push(entry); list.set(l); },
};
function updateCount() { const n = list.get().length; const c = $('#listCount'); c.textContent = n; c.classList.toggle('hidden', !n); }
const listBox = (id, name, route, price, why = '') => `<input type="checkbox" data-list='${esc(JSON.stringify({ id, name, route, price, why, lang: getLang() }))}' aria-label="${$t`Add ${esc(name)} to shopping list`}" ${list.has(id) ? 'checked' : ''}>`;

// ---------- events ----------
window.addEventListener('hashchange', () => { state.tab = (location.hash || '#plan').slice(1); renderKeyNotice(); render(); });
document.addEventListener('click', (e) => {
  const it = e.target.closest('[data-item]'); if (it) { openItem(it.dataset.item); return; }
  const g = e.target.closest('[data-area]'); if (g) { state.gearArea = g.dataset.area; render(); return; }
  const mg = e.target.closest('[data-mpgoal]'); if (mg) { localStorage.setItem('mpGoal', mg.dataset.mpgoal); render(); return; }
  const hm = e.target.closest('[data-metric]'); if (hm) { localStorage.setItem('histMetric', hm.dataset.metric); render(); }
});
document.addEventListener('change', (e) => {
  if (e.target.matches('[data-list]')) { list.toggle(JSON.parse(e.target.dataset.list)); if (state.tab === 'list') render(); }
});
$('#lookup').addEventListener('submit', (e) => { e.preventDefault(); load($('#name').value.trim(), $('#profile').value); });
$('#profile').addEventListener('change', () => { if (state.data) load($('#name').value.trim(), $('#profile').value); });

async function load(name, profile = '') {
  if (!name) return;
  showError('');
  view.innerHTML = `<div class="card muted">${$t`Loading ${esc(name)}… The first run downloads the item database, about 30 seconds.`}</div>`;
  try {
    const q = new URLSearchParams({ name }); if (profile) q.set('profile', profile);
    state.data = await api('/api/player?' + q);
    $('#profile').innerHTML = state.data.profiles.map((p) => `<option value="${esc(p.name)}" ${p.name === state.data.summary.profileName ? 'selected' : ''}>${esc(p.name)}${p.mode !== 'normal' ? ` (${esc(p.mode)})` : ''}</option>`).join('');
    localStorage.setItem('lastName', name);
    if (state.data.priceWarnings?.length) showError($t`Price data: ` + state.data.priceWarnings.join(' · '), true);
    render();
  } catch (err) { showError(err.message); render(); }
  if (name.toLowerCase() !== 'demo') refreshStatus();
}

// ---------- header + routing ----------
const PAGES = {
  plan: [$t`SkyBlock XP`, $t`How far you are from the maximum level, and what gives the most XP next.`],
  gear: [$t`Gear progression`, $t`What you have, what comes next, and the cheapest way to get it.`],
  accessories: [$t`Talisman collector`, $t`Every Magical Power point is one SkyBlock XP. Cheapest first, one per upgrade chain.`],
  mp: [$t`Magical Power optimizer`, $t`Pick a goal. The planner picks your power and the cheapest Magical Power to buy next.`],
  pets: [$t`Pets`, $t`Missing pets, Pet Score, which pets to level and the best held item for each.`],
  garden: [$t`Garden & farming`, $t`Garden level, visitors, crop milestones and the next Composter upgrades.`],
  hotm: [$t`Heart of the Mountain`, $t`Which perks to pick next, how far the next tier is, and the powder that counts toward SkyBlock XP.`],
  bestiary: [$t`Bestiary`, $t`The quickest Bestiary tiers to finish. Every family tier is 1 SkyBlock XP.`],
  mayor: [$t`Mayor & events`, $t`What the current mayor and minister make better for you, and which mayors to wait for.`],
  history: [$t`Progress history`, $t`One snapshot a day, so you can see SkyBlock XP, coins and skills move over time.`],
  museum: [$t`Museum`, $t`Donate what you own for free XP, then buy the cheapest museum XP.`],
  minions: [$t`Minions`, $t`Each new minion tier you craft is SkyBlock XP. Cheapest coins per XP first.`],
  combat: [$t`Slayer & dungeons`, $t`Bosses and runs to the next level, and floors you still need to clear.`],
  skills: [$t`Skills & collections`, $t`Skill levels and the collections closest to their next tier.`],
  item: [$t`Item lookup`, $t`Where to get anything, and whether to buy or craft it.`],
  list: [$t`Shopping list`, $t`Everything you ticked, with the route and price to get it.`],
  settings: [$t`Settings`, $t`API key, default player and budgets.`],
};
function renderTop() {
  const [h, sub] = PAGES[state.tab] || PAGES.plan;
  const s = state.data?.summary;
  $('#top').innerHTML = `<div><h1>${esc(h)}</h1><p>${esc(sub)}</p></div>
    ${s ? `<div class="pills"><span class="pill">${esc(s.name)} · ${esc(s.profileName)}</span><span class="pill">${$t`SkyBlock Level <b>${s.sbLevel}</b>`}</span>
    <span class="pill">${$t`Purse ${fmt(s.purse)} · Bank ${s.bank == null ? $t`hidden` : fmt(s.bank)}`}</span><span class="pill">MP ${num(s.magicalPower)}</span>
    ${s.demo ? `<span class="pill warn">${$t`Demo data`}</span>` : ''}
    ${s.source === 'skycrypt' ? `<span class="pill" title="${$t`Cached data from SkyCrypt, can be a few minutes to hours old. Not affiliated with or endorsed by Hypixel or SkyCrypt.`}">${$t`Data from`} <a href="https://sky.shiiyu.moe" target="_blank" rel="noopener">${$t`SkyCrypt`}</a></span>` : ''}
    ${s.sourceNote ? `<span class="pill warn" title="${esc(s.sourceNote)}">${$t`Hypixel key failed`}</span>` : ''}</div>` : ''}`;
  document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.tab === state.tab));
}
function render() {
  renderTop();
  const needsData = !['item', 'settings', 'list'].includes(state.tab);
  if (needsData && !state.data) { view.innerHTML = `<div class="card"><p class="soft" style="margin:0">${$t`Type your Minecraft name in the sidebar and press Load. ${state.status?.config?.canLoadPlayers ? '' : `${$t`Add a Hypixel or SkyCrypt API key in`} <a href="#settings">${$t`Settings`}</a> ${$t`first, or load <b>demo</b> to try it with sample data.`}`}`}</p></div>`; return; }
  const fn = { plan: renderPlan, gear: renderGear, accessories: renderAccessories, mp: renderMp, pets: renderPets, garden: renderGarden, hotm: renderHotm, bestiary: renderBestiary, mayor: renderMayor, history: renderHistory, museum: renderMuseum, minions: renderMinions, combat: renderCombat, skills: renderSkills, item: renderItemTab, list: renderList, settings: renderSettings }[state.tab] || renderPlan;
  fn();
}

// ---------- SkyBlock XP ----------
function renderPlan() {
  const { plan, breakdown } = state.data;
  const prog = plan.currentXp / plan.maxXp;
  const todayRows = plan.today.items.map((a, i) => `<tr><td class="muted">${i + 1}</td><td><div class="name hi">${a.id ? itemLink(a.id, a.label) : esc(a.label)}</div><div class="sub">${esc(a.detail || '')}</div></td>
    <td>${tag(a.how)}</td><td class="n good">+${a.xp}</td><td class="n">${a.cost != null ? fmt(a.cost) : $t`free`}</td><td class="n muted">${a.coinsPerXp ? fmt(a.coinsPerXp) : '—'}</td></tr>`).join('');
  view.innerHTML = `${mayorStrip('plan')}
  <div class="flex">
    ${stat($t`Current level`, plan.currentLevel, $t`${num(plan.currentXp)} / ${num(plan.maxXp)} XP`, `<div style="margin-top:10px">${bar(prog)}</div>`)}
    ${stat($t`XP to the maximum`, num(plan.gapXp), $t`Maximum level right now: ${plan.maxLevel}`)}
    ${stat($t`Buyable with your coins`, `${num(plan.buyable.xp)} XP`, $t`${plan.buyable.coversGapPct}% of the gap for ${fmt(plan.buyable.spent)} coins`)}
  </div>
  <div class="flex">
    ${card($t`Next steps: best XP per coin and per hour`, `<div class="scroll"><table class="t"><thead><tr><th style="width:5%">#</th><th style="width:43%">${$t`Action`}</th><th style="width:14%">${$t`How`}</th><th class="n" style="width:10%">${$t`XP`}</th><th class="n" style="width:14%">${$t`Cost`}</th><th class="n" style="width:14%">${$t`Coins / XP`}</th></tr></thead><tbody>${todayRows || `<tr><td colspan="6" class="muted">${$t`Nothing left to plan.`}</td></tr>`}</tbody></table></div>`,
      'flex:2 1 560px', `<span class="muted">${$t`${num(plan.today.plannedXp)} XP in this list`}</span>`)}
    ${card($t`Biggest gaps`, `<ul class="tips">${plan.gaps.map((g) => `<li>${$t`${esc(g.title)}: ${num(g.left)} XP left.`}</li>`).join('')}</ul>`, 'flex:1 1 300px')}
  </div>
  <div class="flex">
    ${card($t`Where your XP comes from`, `<table class="t"><thead><tr><th style="width:40%">${$t`Category`}</th><th class="n" style="width:15%">${$t`Earned`}</th><th class="n" style="width:15%">${$t`Max`}</th><th style="width:30%">${$t`Progress`}</th></tr></thead><tbody>
      ${breakdown.categories.map((c) => `<tr><td>${esc(c.title)}</td><td class="n">${num(c.earned)}</td><td class="n muted">${num(c.max)}</td><td>${bar(c.earned / (c.max || 1))}</td></tr>`).join('')}
      <tr><td class="muted">${$t`Other tasks (museum, essence, story, events)`}</td><td class="n">${num(breakdown.other)}</td><td></td><td></td></tr></tbody></table>`)}
    ${card($t`Next upgrade per area`, `<table class="t"><thead><tr><th style="width:22%">${$t`Area`}</th><th style="width:44%">${$t`Next`}</th><th class="n" style="width:34%">${$t`Route · cost`}</th></tr></thead><tbody>
      ${plan.nextPerArea.map((n) => `<tr><td>${esc(n.area)}</td><td><a href="#${n.areaKey === 'accessories' ? 'accessories' : 'gear'}" ${n.areaKey !== 'accessories' ? `data-area="${esc(n.areaKey)}"` : ''}>${esc(n.label)}</a></td><td class="n">${n.locked ? tag('lock', $t`Needs ${n.lockText || $t`more progress`}`) : `${tag(n.method)} ${fmt(n.cost)}`}</td></tr>`).join('')}</tbody></table>
      <h2 class="h" style="margin-top:18px">${$t`Tips`}</h2><ul class="tips">${plan.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`, 'flex:1 1 380px')}
  </div>`;
}

// ---------- Gear ----------
function renderGear() {
  const gear = state.data.gear;
  const area = gear.find((a) => a.key === state.gearArea) || gear[0];
  state.gearArea = area.key;
  const tabs = `<div class="tabs" role="tablist">${gear.map((a) => `<button type="button" role="tab" data-area="${esc(a.key)}" class="${a.key === area.key ? 'on' : ''}" aria-selected="${a.key === area.key}">${esc(a.title)}${a.skill ? `<span>${a.skill.level}/${a.skill.cap}</span>` : ''}</button>`).join('')}</div>`;
  const ladders = area.ladders.map((l) => {
    const nextIdx = new Set(l.next.map((n) => n.idx));
    return `<div><div class="hi" style="font-weight:600">${esc(l.title)}</div><div class="ladder">${l.tiers.map((t) => {
      const cls = t.ownedPieces && t.ownedPieces === t.pieces ? 'have' : t.ownedPieces ? 'part' : nextIdx.has(t.idx) ? 'next' : '';
      return `<span class="step ${cls}" title="${esc(t.note || '')}">${esc(t.label)}${t.pieces > 1 && t.ownedPieces ? ` ${t.ownedPieces}/${t.pieces}` : ''}</span>`;
    }).join('<span class="sep" aria-hidden="true">›</span>')}</div></div>`;
  }).join('');
  const key = `<div class="ladder muted" style="font-size:12px">${$t`Key:`} <span class="step have">${$t`Owned`}</span><span class="step part">${$t`Partly owned`}</span><span class="step next">${$t`Next`}</span><span class="step">${$t`Later`}</span></div>`;
  const nexts = area.ladders.flatMap((l) => l.next.slice(0, 1).map((n) => nextCard(l, n))).join('');
  const opts = area.options ? card(area.options.title, `<table class="t"><thead><tr><th style="width:30%">${$t`Part`}</th><th style="width:42%">${$t`Stats`}</th><th class="n" style="width:28%">${$t`Price`}</th></tr></thead><tbody>
    ${area.options.items.map((o) => `<tr><td>${itemLink(o.id, o.name, o.rarity)} ${o.owned ? tag('free', $t`owned`) : ''}</td><td class="soft">${esc(Object.entries(o.stats).map(([k, v]) => `${k} +${v}`).join(', ') || o.type || '')}</td><td class="n">${o.best ? `${tag(o.best.method)} ${fmt(o.best.unit)}` : '—'}</td></tr>`).join('')}</tbody></table>`, 'flex:1 1 100%') : '';
  view.innerHTML = `${tabs}<div class="card col" style="gap:18px"><h2 class="h" style="margin:0">${$t`${esc(area.title)} progression${area.skill ? ` · ${esc(title(area.skill.name))} ${area.skill.level}` : ''}`}</h2>${ladders}${key}</div>
    <div class="flex">${nexts || card($t`All done`, empty($t`Every ladder in this area is complete.`))}</div><div class="flex">${opts}</div>`;
}
function nextCard(l, n) {
  const lockedReq = n.missing.flatMap((p) => p.requirementChecks || []).filter((r) => r.met === false);
  const head = lockedReq.length ? reqTag(lockedReq[0]) : n.missing[0]?.requirementChecks?.length ? reqTag(n.missing[0].requirementChecks[0]) : '';
  if (n.missing.length === 1) {
    const p = n.missing[0];
    const rows = [];
    if (p.craft) rows.push(`<tr><td>${tag(p.craft.method)} ${p.best?.method === p.craft.method ? `<b class="hi">${$t`Best`}</b>` : ''}</td><td class="soft">${p.craft.parts.map((x) => `${num(x.count)}× ${esc(x.name)}`).join(', ')}</td><td class="n">${p.craft.complete ? fmt(p.craft.unit) : $t`partly unpriced`}</td></tr>`);
    if (p.buy) rows.push(`<tr><td>${tag(p.buy.source)} ${p.best?.method === p.buy.source ? `<b class="hi">${$t`Best`}</b>` : ''}</td><td class="soft">${p.buy.source === 'ah' ? $t`Lowest BIN` : $t`Insta-buy`}</td><td class="n">${fmt(p.buy.unit)}</td></tr>`);
    if (p.npc) rows.push(`<tr><td>${tag('npc')} ${esc(p.npc.npc)}</td><td class="soft">${esc(p.npc.island || '')}</td><td class="n">${fmt(p.npc.unit)}</td></tr>`);
    p.drops.slice(0, 2).forEach((d) => rows.push(`<tr><td>${tag('farm')} ${esc(d.mob)}</td><td class="soft">${esc(d.chance)}${d.where.length ? ' · ' + esc(d.where.slice(0, 2).join(', ')) : ''}</td><td class="n">${$t`free`}</td></tr>`));
    const save = p.savings > 0 && p.best?.method !== 'ah' && p.best?.method !== 'bazaar' ? `<p class="soft" style="margin:0 0 12px">${$t`Crafting saves <b class="good">${fmt(p.savings)}</b> over buying.`}</p>` : '';
    return card($t`Next ${inText(l.title)}: ${n.label}`, `${n.note ? `<p class="muted" style="margin:0 0 8px">${esc(n.note)}</p>` : ''}${save}
      <table class="t"><thead><tr><th style="width:36%">${$t`Route`}</th><th style="width:44%">${$t`Detail`}</th><th class="n" style="width:20%">${$t`Cost`}</th></tr></thead><tbody>${rows.join('') || `<tr><td colspan="3" class="muted">${$t`No price or recipe data.`}</td></tr>`}</tbody></table>
      <div class="flex" style="gap:10px;margin-top:14px"><button type="button" class="btn" data-item="${esc(p.id)}">${$t`See crafting tree`}</button>${p.wiki ? `<a class="btn ghost" href="${esc(p.wiki)}" target="_blank" rel="noopener">${$t`Wiki`}</a>` : ''}
      <label class="soft" style="display:flex;gap:8px;align-items:center">${$t`${listBox(p.id, p.name, METHOD[p.best?.method] || '', p.best?.unit || null, $t`Next ${inText(l.title)}`)} Add to shopping list`}</label></div>`, 'flex:1 1 440px', head);
  }
  return card($t`Next ${inText(l.title)}: ${n.label} (${n.missing.length} pieces)`, `${n.note ? `<p class="muted" style="margin:0 0 8px">${esc(n.note)}</p>` : ''}
    <table class="t"><thead><tr><th style="width:44%">${$t`Piece`}</th><th style="width:30%">${$t`Best route`}</th><th class="n" style="width:18%">${$t`Cost`}</th><th class="c" style="width:8%">${$t`List`}</th></tr></thead><tbody>
    ${n.missing.map((p) => `<tr><td>${itemLink(p.id, p.name, p.rarity)}<div>${(p.requirementChecks || []).map(reqTag).join(' ')}</div></td>
      <td>${p.best ? tag(p.best.method) : tag(p.verdict)}${p.savings > 0 && p.best?.method === 'craft' ? `<div class="sub">${$t`saves ${fmt(p.savings)}`}</div>` : ''}${p.verdict === 'farm' ? `<div class="sub">${esc(p.drops.map((d) => d.mob).slice(0, 2).join(', '))}</div>` : ''}</td>
      <td class="n hi">${p.best ? fmt(p.best.unit) : '—'}</td><td class="c">${listBox(p.id, p.name, METHOD[p.best?.method] || '', p.best?.unit || null, n.label)}</td></tr>`).join('')}
    </tbody></table>`, 'flex:1 1 440px', `<span class="muted">${$t`total ${fmt(n.totalCost)}${n.unpriced ? $t` + ${n.unpriced} unpriced` : ''}`}</span>`);
}

// ---------- Accessories ----------
function renderAccessories() {
  const a = state.data.accessories;
  const cheap = a.buy.filter((x) => x.coinsPerMp < 60_000);
  view.innerHTML = `${mayorStrip('accessories')}<div class="flex">
    ${stat($t`Magical Power`, num(a.magicalPower), $t`= ${num(a.magicalPower)} SkyBlock XP`)}
    ${stat($t`Accessories in bag`, num(a.ownedCount), a.notInBag.length ? $t`${a.notInBag.length} more outside the bag` : $t`all in the bag`)}
    ${stat($t`Cheap MP available`, `+${num(cheap.reduce((s, x) => s + x.gain, 0))}`, $t`for ${fmt(cheap.reduce((s, x) => s + x.unit, 0))} coins, under 60k per MP`)}
    ${stat($t`Recomb candidates`, num(a.recombs.length), $t`each +1 rarity`)}
  </div>
  <div class="flex">
    ${card($t`Buy next, cheapest coins per Magical Power`, `<div class="scroll"><table class="t"><thead><tr><th style="width:34%">${$t`Accessory`}</th><th style="width:18%">${$t`Where`}</th><th class="n" style="width:10%">${$t`MP`}</th><th class="n" style="width:14%">${$t`Price`}</th><th class="n" style="width:14%">${$t`Coins / MP`}</th><th class="c" style="width:10%">${$t`List`}</th></tr></thead><tbody>
      ${a.buy.map((x) => `<tr><td>${itemLink(x.id, x.name, x.rarity)}${x.replaces.length ? `<div class="sub">${$t`replaces your ${esc(x.replaces.join(', '))}`}</div>` : ''}${x.requirements?.length ? `<div class="sub">${esc(x.requirements.map($game).join(' · '))}</div>` : ''}</td><td>${tag(x.method)}</td><td class="n good">+${x.gain}</td><td class="n">${fmt(x.unit)}</td><td class="n muted">${fmt(x.coinsPerMp)}</td><td class="c">${listBox(x.id, x.name, METHOD[x.method], x.unit, $t`+${x.gain} MP`)}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">${$t`Nothing buyable is missing.`}</td></tr>`}
      </tbody></table></div>`, 'flex:2 1 600px')}
    <div class="col" style="flex:1 1 320px">
      ${card($t`Recombobulate (+1 rarity)`, a.recombs.length ? `<table class="t"><thead><tr><th style="width:58%">${$t`Accessory`}</th><th class="n" style="width:18%">${$t`MP`}</th><th class="n" style="width:24%">${$t`Coins / MP`}</th></tr></thead><tbody>${a.recombs.slice(0, 12).map((x) => `<tr><td>${itemLink(x.id, x.name, x.rarity)}<div class="sub">${$t`${esc(title(x.rarity))} to ${esc(title(x.nextRarity))}`}</div></td><td class="n good">+${x.gain}</td><td class="n">${fmt(x.coinsPerMp)}</td></tr>`).join('')}</tbody></table>` : empty($t`Everything is recombobulated.`), 'flex:none')}
      ${card($t`Earn, can’t buy`, a.manual.length ? `<ul class="tips">${a.manual.slice(0, 12).map((x) => `<li>${$t`${itemLink(x.id, x.name, x.rarity)} · +${x.gain} MP${x.wiki ? ` · <a href="${esc(x.wiki)}" target="_blank" rel="noopener">${$t`wiki`}</a>` : ''}`}</li>`).join('')}</ul>` : empty($t`Nothing here.`), 'flex:none')}
      ${a.notInBag.length ? card($t`Not in your bag`, `<p class="soft" style="margin:0">${$t`${esc(a.notInBag.map((x) => x.name).join(', '))} ${a.notInBag.length === 1 ? $t`is` : $t`are`} outside your accessory bag. Move them in to count their MP.`}</p>`, 'flex:none') : ''}
    </div>
  </div>`;
}

// ---------- Museum ----------
function renderMuseum() {
  const m = state.data.museum;
  if (!m.apiOn) { view.innerHTML = card($t`Museum API is off`, `<p class="soft" style="margin:0">${$t`Turn on the Museum API in SkyBlock Menu → Settings → API Settings, then reload. Suggestions below still show what you could donate.`}</p>`, 'flex:none'); }
  const total = m.categories.filter((c) => c.key !== 'special').reduce((s, c) => s + c.total, 0);
  view.innerHTML = (m.apiOn ? '' : view.innerHTML) + `<div class="flex">
    ${stat($t`Items donated`, `${num(m.donatedCount)}`, $t`of ${num(total)} museum entries`)}
    ${stat($t`Museum XP`, num(m.xpDonated), $t`feeds SkyBlock XP through museum milestones`)}
    ${stat($t`Free to donate`, num(m.ownedNotDonated.length), $t`${num(m.ownedNotDonated.reduce((s, x) => s + x.xp, 0))} museum XP you already own`)}
  </div>
  <div class="flex">
    ${card($t`By category`, `<table class="t"><thead><tr><th style="width:40%">${$t`Category`}</th><th class="n" style="width:25%">${$t`Donated`}</th><th style="width:35%">${$t`Progress`}</th></tr></thead><tbody>${m.categories.map((c) => `<tr><td>${esc($t(title(c.key)))}</td><td class="n">${c.donated} / ${c.total}</td><td>${bar(c.donated / (c.total || 1))}</td></tr>`).join('')}</tbody></table>`, 'flex:1 1 320px')}
    ${card($t`You own these but never donated them`, m.ownedNotDonated.length ? `<table class="t"><thead><tr><th style="width:60%">${$t`Item`}</th><th style="width:20%">${$t`Type`}</th><th class="n" style="width:20%">${$t`Museum XP`}</th></tr></thead><tbody>${m.ownedNotDonated.map((x) => `<tr><td>${itemLink(x.firstPiece, x.name)}</td><td class="muted">${esc($t(title(x.category)))}</td><td class="n good">+${x.xp}</td></tr>`).join('')}</tbody></table>` : empty($t`Nothing: every item you own is donated.`), 'flex:2 1 520px')}
  </div>
  ${card($t`Cheapest museum XP to buy`, `<div class="scroll"><table class="t"><thead><tr><th style="width:34%">${$t`Item`}</th><th style="width:14%">${$t`Type`}</th><th class="n" style="width:12%">${$t`Museum XP`}</th><th class="n" style="width:14%">${$t`Cost`}</th><th class="n" style="width:16%">${$t`Coins / XP`}</th><th class="c" style="width:10%">${$t`List`}</th></tr></thead><tbody>
    ${m.cheapest.map((x) => `<tr><td>${itemLink(x.firstPiece, x.name)}${x.isSet ? `<div class="sub">${$t`${x.piecesOwned}/${x.pieces} pieces owned`}</div>` : ''}</td><td class="muted">${esc($t(title(x.category)))}</td><td class="n good">+${x.xp}</td><td class="n">${fmt(x.cost)}</td><td class="n muted">${fmt(x.coinsPerXp)}</td><td class="c">${listBox('MUSEUM:' + x.id, x.name, $t`Museum`, x.cost, $t`+${x.xp} museum XP`)}</td></tr>`).join('')}
    </tbody></table></div>`, 'flex:none')}`;
}

// ---------- Minions ----------
function renderMinions() {
  const m = state.data.minions;
  view.innerHTML = `<div class="flex">${stat($t`Unique tiers crafted`, num(m.craftedCount), $t`each tier you craft once counts`)}${stat($t`Cheapest next 10`, $t`+${num(m.next.slice(0, 10).reduce((s, x) => s + x.xp, 0))} XP`, $t`for ${fmt(m.next.slice(0, 10).reduce((s, x) => s + x.cost, 0))} coins`)}</div>
  ${card($t`Next minion crafts, cheapest coins per SkyBlock XP`, `<div class="scroll"><table class="t"><thead><tr><th style="width:28%">${$t`Minion`}</th><th class="n" style="width:8%">${$t`XP`}</th><th class="n" style="width:12%">${$t`Cost`}</th><th class="n" style="width:12%">${$t`Coins / XP`}</th><th style="width:32%">${$t`Ingredients`}</th><th class="c" style="width:8%">${$t`List`}</th></tr></thead><tbody>
    ${m.next.map((r) => `<tr><td>${itemLink(r.id, r.name)}${r.requirement ? `<div class="sub">${esc($game(r.requirement))}</div>` : ''}</td><td class="n good">+${r.xp}</td><td class="n">${fmt(r.cost)}</td><td class="n muted">${fmt(r.coinsPerXp)}</td><td class="soft">${r.parts.map((p) => `${num(p.count)}× ${esc(p.name)}`).join(', ')}</td><td class="c">${listBox(r.id, r.name, $t`Craft`, r.cost, $t`+${r.xp} XP`)}</td></tr>`).join('')}
    </tbody></table></div>`, 'flex:none')}`;
}

// ---------- Slayer & dungeons ----------
function renderCombat() {
  const { slayers, dungeons } = state.data;
  view.innerHTML = `${mayorStrip('combat')}<div class="flex">
    ${card($t`Slayers`, `<div class="scroll"><table class="t"><thead><tr><th style="width:28%">${$t`Boss`}</th><th class="n" style="width:10%">${$t`Level`}</th><th class="n" style="width:16%">${$t`XP to next`}</th><th style="width:34%">${$t`Bosses to next level`}</th><th class="n" style="width:12%">${$t`SB XP`}</th></tr></thead><tbody>
      ${slayers.map((s) => `<tr><td><div class="name hi">${esc(s.name)}</div><div class="sub">${esc(s.where)}</div></td><td class="n">${s.level}</td><td class="n">${s.maxed ? $t`maxed` : num(s.xpToNext)}</td>
        <td class="soft">${s.maxed ? '—' : s.options.map((o) => `${o.bosses}× T${o.tier}${o.coins ? ` (${fmt(o.coins)})` : ''}`).join(' · ')}</td><td class="n good">${s.sbXpNext ? `+${s.sbXpNext}` : '—'}</td></tr>`).join('')}
      </tbody></table></div>`, 'flex:1 1 560px')}
    <div class="col" style="flex:1 1 340px">
      ${card($t`Catacombs`, `<div style="display:flex;justify-content:space-between;align-items:baseline"><span class="display hi" style="font-size:26px;font-weight:700">${$t`Level ${dungeons.catacombs.level}`}</span><span class="muted">${$t`${num(dungeons.catacombs.xpToNext)} XP to next · +${dungeons.catacombs.sbXpNext} SB XP`}</span></div>${bar(dungeons.catacombs.progress)}
        <table class="t" style="margin-top:10px"><thead><tr><th style="width:50%">${$t`Class`}</th><th class="n" style="width:20%">${$t`Level`}</th><th style="width:30%">${$t`Progress`}</th></tr></thead><tbody>${dungeons.classes.map((c) => `<tr><td>${esc(title(c.name))}${c.selected ? ' ' + tag('craft', $t`selected`) : ''}</td><td class="n">${c.level}</td><td>${bar(c.progress)}</td></tr>`).join('')}</tbody></table>`, 'flex:none')}
      ${card($t`First clears still missing`, dungeons.missingFirstClears.length ? `<div class="ladder">${dungeons.floors.map((f) => `<span class="step ${f.done ? 'have' : 'next'}" title="${f.done ? $t`${f.runs} runs` : $t`+${f.xp} SkyBlock XP`}">${esc(f.id)}</span>`).join('')}</div><p class="soft" style="margin:10px 0 0">${$t`${dungeons.missingFirstClears.length} floors left, worth ${num(dungeons.missingFirstClears.reduce((s, f) => s + (f.xp || 0), 0))} SkyBlock XP.`}</p>` : empty($t`Every floor cleared.`), 'flex:none')}
    </div></div>`;
}

// ---------- Skills ----------
function renderSkills() {
  const { breakdown, summary, collections } = state.data;
  view.innerHTML = `${mayorStrip('skills')}<div class="flex">
  ${card($t`Skills`, `<table class="t"><thead><tr><th style="width:24%">${$t`Skill`}</th><th class="n" style="width:14%">${$t`Level`}</th><th style="width:36%">${$t`Progress`}</th><th class="n" style="width:26%">${$t`SB XP from skill`}</th></tr></thead><tbody>
    ${breakdown.skills.map((s) => { const sk = summary.skills[s.skill]; return `<tr><td>${esc(title(s.skill))}</td><td class="n">${s.level}/${s.cap}</td><td>${bar(sk.progress)}<div class="sub">${s.level >= s.cap ? $t`maxed` : $t`${fmt(s.xpToNext)} XP to next · +${s.nextLevelXp} SB XP`}</div></td><td class="n">${num(s.earned)} / ${num(s.max)}</td></tr>`; }).join('')}
    <tr><td>${$t`Heart of the Mountain`}</td><td class="n">${summary.hotm.level}/${summary.hotm.cap}</td><td>${bar(summary.hotm.progress)}</td><td></td></tr>
    </tbody></table>`, 'flex:1 1 480px')}
  ${card($t`Collections closest to next tier · ${collections.maxed}/${collections.total} maxed`, collections.closest.length ? `<table class="t"><thead><tr><th style="width:36%">${$t`Collection`}</th><th class="n" style="width:14%">${$t`Tier`}</th><th class="n" style="width:20%">${$t`Left`}</th><th style="width:30%">${$t`Progress`}</th></tr></thead><tbody>
    ${collections.closest.map((c) => `<tr><td>${esc(c.name)}<div class="sub">${esc(title(c.category))}</div></td><td class="n">${c.tier}/${c.maxTiers}</td><td class="n">${num(c.remaining)}</td><td>${bar(c.progress)}</td></tr>`).join('')}</tbody></table>
    <p class="muted" style="margin:10px 0 0">${$t`Only items you gather count. Bought items don't.`}</p>` : empty($t`Collection data unavailable. Turn on the Collections API.`), 'flex:1 1 420px')}
  </div>`;
}

// ---------- Mayor tips strip (shown on the tabs a perk affects) ----------
const TIP_AREAS = { combat: ['combat', 'plan'], pets: ['pets'], bestiary: ['bestiary'], accessories: ['accessories', 'mp'], hotm: ['hotm', 'skills'], garden: ['garden'], plan: ['plan'], skills: ['skills'] };
function mayorStrip(tab) {
  const m = state.data?.mayor;
  if (!m?.available || localStorage.getItem('mayorTips') === 'off') return '';
  const tips = m.tips.filter((t) => (TIP_AREAS[t.area] || []).includes(tab));
  if (!tips.length) return '';
  return `<div class="mayortip" role="note"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V10l7-5 7 5v11"/><path d="M9 21v-6h6v6"/></svg>
    <div class="msg">${tips.map((t) => `<div><b>${esc(t.who)}: ${esc(t.perk)}.</b> ${esc(t.text)}</div>`).join('')}</div><a href="#mayor">${$t`Mayor &amp; events`}</a></div>`;
}
const seg = (items, on, attr) => `<div class="seg" role="group">${items.map(([k, l]) => `<button type="button" ${attr}="${esc(k)}" aria-pressed="${k === on}" class="${k === on ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;

// ---------- Magical Power optimizer ----------
function renderMp() {
  const m = state.data.magicalPower;
  const goal = m.goals[localStorage.getItem('mpGoal')] ? localStorage.getItem('mpGoal') : 'mana';
  const g = m.goals[goal];
  const best = g.best; const use = g.bestOwned || best;
  const stoneLine = (p) => (p.stone ? $t`${esc(p.stone.name)} power stone${p.stone.unit ? ` · ${tag(p.stone.method)} ${fmt(p.stone.unit)}` : $t` · no price`}` : $t`no stone needed`);
  const rows = m.rows.map((r, i) => `<tr><td>${itemLink(r.id, r.name, r.rarity)}${r.replaces?.length ? `<div class="sub">${$t`replaces your ${esc(r.replaces.join(', '))}`}</div>` : ''}</td><td>${tag(r.method)}</td>
    <td class="n good">+${r.gain}</td><td class="n">${fmt(r.unit)}</td><td class="n muted">${fmt(r.coinsPerMp)}</td><td class="n hi">+${g.gains[i]}</td><td class="c">${listBox(r.id, r.name, METHOD[r.method], r.unit, $t`+${r.gain} MP`)}</td></tr>`).join('');
  view.innerHTML = `${mayorStrip('mp')}
  <div class="card"><div class="flex" style="justify-content:space-between;align-items:center"><div><div class="hi" style="font-weight:600">${$t`What do you want more of?`}</div><div class="muted">${$t`The planner picks the power and the stat each purchase adds.`}</div></div>
    ${seg(Object.entries(m.goals).map(([k, v]) => [k, v.label]), goal, 'data-mpgoal')}</div></div>
  <div class="flex">
    ${stat($t`Magical Power`, num(m.magicalPower), $t`= ${num(m.magicalPower)} SkyBlock XP`)}
    ${stat($t`After the buy list`, num(m.mpAfter), $t`+${num(m.added)} MP from ${m.rows.length} buys, ${fmt(m.spent)} coins`)}
    ${stat($t`${g.stat} from ${use.name}`, `${num(use.now)} → ${num(use.after)}`, $t`base stats × multiplier, plus the unique bonus`)}
    ${stat($t`Tuning points`, `${m.tuningPoints} → ${m.tuningPointsAfter}`, $t`1 per 10 Magical Power`)}
  </div>
  <div class="flex">
    ${card($t`Buy next, cheapest coins per MP · gain in ${g.stat}`, `<div class="scroll"><table class="t"><thead><tr><th style="width:30%">${$t`Accessory`}</th><th style="width:14%">${$t`Where`}</th><th class="n" style="width:8%">${$t`MP`}</th><th class="n" style="width:12%">${$t`Price`}</th><th class="n" style="width:12%">${$t`Coins / MP`}</th><th class="n" style="width:16%">${esc(g.stat)}</th><th class="c" style="width:8%">${$t`List`}</th></tr></thead><tbody>
      ${rows || `<tr><td colspan="7" class="muted">${$t`Nothing buyable within your budget.`}</td></tr>`}</tbody></table></div>
      <p class="muted" style="margin:10px 0 0">${$t`Budget ${fmt(m.budget)} (purse + bank, or your limit in Settings). Gains use ${esc(use.name)}.`}</p>`, 'flex:2 1 620px')}
    <div class="col" style="flex:1 1 320px">
      ${card($t`Best power for this goal`, `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap"><span class="display hi" style="font-size:24px;font-weight:700">${esc(best.name)}</span>${best.have ? tag('ok', best.selected ? $t`selected` : $t`unlocked`) : best.needsCombat ? tag('lock', $t`needs Combat ${best.combat}`) : tag('craft', $t`not unlocked`)}</div>
        <p class="soft" style="margin:6px 0 10px">${$t`${num(best.after)} ${esc(g.stat)} after the plan. ${best.have ? '' : $t`Unlock: ${stoneLine(best)}.`}`}</p>
        ${g.current && g.current.key !== best.key ? `<p class="muted" style="margin:0 0 10px">${$t`Your power now: <b class="hi">${esc(g.current.name)}</b>, ${num(g.current.after)} ${esc(g.stat)}.`}</p>` : ''}
        <table class="t"><thead><tr><th style="width:44%">${$t`Power`}</th><th class="n" style="width:24%">${esc(g.stat)}</th><th style="width:32%">${$t`Status`}</th></tr></thead><tbody>
        ${g.top.map((p) => `<tr><td class="hi">${esc(p.name)}</td><td class="n">${num(p.after)}</td><td>${p.have ? tag('ok', p.selected ? $t`selected` : $t`unlocked`) : p.needsCombat ? tag('lock', $t`Combat ${p.combat}`) : tag('', p.stone ? $t`needs stone` : $t`free`)}</td></tr>`).join('')}</tbody></table>`, 'flex:none')}
      ${card($t`Stat multiplier`, `<div class="flex" style="align-items:flex-end;gap:18px"><div><div class="muted" style="font-size:12px">${$t`Now, ${num(m.magicalPower)} MP`}</div><div class="display hi" style="font-size:26px;font-weight:700">×${dec(m.multiplier, 1)}</div></div><div class="muted" aria-hidden="true" style="font-size:20px">→</div><div><div class="muted" style="font-size:12px">${$t`After plan, ${num(m.mpAfter)} MP`}</div><div class="display good" style="font-size:26px;font-weight:700">×${dec(m.multiplierAfter, 1)}</div></div></div>
        <p class="muted" style="margin:10px 0 0">${$t`Power stats are multiplied by 29.97 × ln(0.0019 × MP + 1)^1.2 (Fandom wiki). Gains shrink as MP grows, so cheap MP first.`}</p>`, 'flex:none')}
    </div>
  </div>`;
}

// ---------- Pets ----------
function renderPets() {
  const p = state.data.pets;
  const span = (p.nextMilestone || p.score) - p.prevMilestone;
  view.innerHTML = `${mayorStrip('pets')}
  <div class="flex">
    ${stat($t`Pet Score`, num(p.score), $t`= ${num(p.sbXp)} SkyBlock XP (3 each)`)}
    ${stat($t`Magic Find from score`, `+${p.magicFind}`, p.nextMilestone ? $t`+${p.magicFind + 1} at ${p.nextMilestone}, ${p.nextMilestone - p.score} away` : $t`all milestones reached`)}
    ${stat($t`Unique pets`, num(p.uniquePets), $t`of ${num(p.totalPets)} pets in the item data`)}
    ${stat($t`Pets at max level`, num(p.maxedPets), $t`each adds +1 score`)}
  </div>
  ${card($t`Pet Score milestones`, `<div style="display:flex;justify-content:space-between;margin-bottom:6px" class="soft"><span>${$t`${p.score} score`}</span><span>${p.nextMilestone ? $t`next: ${p.nextMilestone} for +${p.magicFind + 1} Magic Find` : $t`maxed`}</span></div>${bar(span ? (p.score - p.prevMilestone) / span : 1)}`, 'flex:none')}
  <div class="flex">
    ${card($t`Cheapest Pet Score to buy`, `<div class="scroll"><table class="t"><thead><tr><th style="width:34%">${$t`Pet`}</th><th style="width:18%">${$t`Where`}</th><th class="n" style="width:10%">${$t`Score`}</th><th class="n" style="width:14%">${$t`Price`}</th><th class="n" style="width:14%">${$t`Coins / score`}</th><th class="c" style="width:10%">${$t`List`}</th></tr></thead><tbody>
      ${p.buy.map((x) => `<tr><td>${itemLink(x.id, x.name, x.rarity)}<div class="sub">${x.owned ? $t`you own ${esc(title(x.owned))}` : $t`not owned`} · ${esc(title(x.rarity))}</div></td><td>${tag(x.method)}</td><td class="n good">+${x.gain}</td><td class="n">${fmt(x.unit)}</td><td class="n muted">${fmt(x.coinsPerScore)}</td><td class="c">${listBox(x.id, x.name, METHOD[x.method], x.unit, $t`+${x.gain} Pet Score`)}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">${$t`No priced pets missing.`}</td></tr>`}
      </tbody></table></div><p class="muted" style="margin:10px 0 0">${$t`Each pet counts once, at its best rarity: Common 1 up to Mythic 6, +1 at max level.`}</p>`, 'flex:3 1 560px')}
    <div class="col" style="flex:2 1 440px">
      ${card($t`Level next`, p.toLevel.length ? `<table class="t"><thead><tr><th style="width:34%">${$t`Pet`}</th><th style="width:36%">${$t`To max level`}</th><th class="n" style="width:30%">${$t`Pet XP left`}</th></tr></thead><tbody>
        ${p.toLevel.map((x) => `<tr><td><span class="name r-${esc(x.tier)}">${esc(x.name)}</span>${x.active ? ' ' + tag('craft', $t`active`) : ''}<div class="sub">${$t`Level ${x.level}${x.skill ? ` · ${esc(title(x.skill))}` : ''}`}</div></td><td>${bar(x.level / x.maxLevel)}</td><td class="n">${fmt(x.xpToMax)}</td></tr>`).join('')}</tbody></table>` : empty($t`All your best pets are at max level.`), 'flex:none')}
      ${card($t`Best pet item`, p.items.length ? `<table class="t"><thead><tr><th style="width:28%">${$t`Pet`}</th><th style="width:26%">${$t`Holding`}</th><th style="width:30%">${$t`Best item`}</th><th class="n" style="width:16%">${$t`Cost`}</th></tr></thead><tbody>
        ${p.items.map((x) => `<tr><td><span class="name r-${esc(x.tier)}">${esc(x.name)}</span><div class="sub">${$t`Level ${x.level}`}</div></td><td class="soft">${esc(x.held || $t`nothing`)}</td><td>${x.best ? `${itemLink(x.best.id, x.best.name)}<div class="sub">${esc(x.best.why)}</div>` : tag('ok', $t`keep it`)}</td><td class="n">${x.best?.unit ? fmt(x.best.unit) : '—'}</td></tr>`).join('')}</tbody></table>` : empty($t`No pets above level 50.`), 'flex:none')}
    </div>
  </div>`;
}

// ---------- Garden ----------
function renderGarden() {
  const g = state.data.garden;
  if (!g.available) { view.innerHTML = `${mayorStrip('garden')}${card($t`No Garden data`, `<p class="soft" style="margin:0">${$t`Garden data comes from Hypixel's garden endpoint, which needs a working Hypixel API key${state.data.summary.source === 'skycrypt' ? $t` (SkyCrypt does not provide it)` : ''}.`}</p>`, 'flex:none')}`; return; }
  const adv = { accept: ['ok', $t`Accept`], refuse: ['lock', $t`Refuse`], check: ['', $t`Check price`] };
  view.innerHTML = `${mayorStrip('garden')}
  <div class="flex">
    ${stat($t`Garden level`, `${g.level} / ${g.maxLevel}`, g.level >= g.maxLevel ? $t`maxed` : $t`${num(g.xpToNextLevel)} Garden XP to next · +10 SkyBlock XP`, `<div style="margin-top:10px">${bar(g.levelProgress)}</div>`)}
    ${stat($t`Crop milestones`, num(g.milestones), $t`+1 SkyBlock XP each`)}
    ${stat($t`Unique visitors served`, num(g.uniqueVisitors), $t`${num(g.visitsDone)} visits done · +3 XP per milestone`)}
    ${stat($t`Plots unlocked`, `${g.plots} / ${g.plotTotal}`, g.nextPlot ? $t`next: ${g.nextPlot.amount}× ${title(g.nextPlot.item.replace(/_/g, ' '))}${g.nextPlot.unit ? ` (${fmt(g.nextPlot.unit)})` : ''} · +5 XP` : $t`all unlocked`)}
  </div>
  <div class="flex">
    ${card($t`Crop milestones, closest first`, `<div class="col" style="gap:9px">${g.crops.map((c) => `<div class="croprow"><span>${esc(c.name)}</span><span class="hi n">${c.milestone}</span>${bar(c.progress)}<span class="muted n">${c.milestone >= c.max ? $t`max` : fmt(c.toNext)}</span></div>`).join('')}</div>`, 'flex:1 1 380px')}
    <div class="col" style="flex:2 1 620px">
      ${card($t`Visitors waiting now (${g.visitors.length})`, g.visitors.length ? `<table class="t"><thead><tr><th style="width:24%">${$t`Visitor`}</th><th style="width:38%">${$t`Wants`}</th><th class="n" style="width:18%">${$t`Costs you`}</th><th style="width:20%">${$t`Advice`}</th></tr></thead><tbody>
        ${g.visitors.map((v) => `<tr><td><span class="name ${rar(v.rarity)}">${esc(v.name)}</span>${v.isNew ? `<div class="sub">${$t`new visitor`}</div>` : ''}</td><td class="soft">${v.wants.map((w) => `${num(w.count)}× ${esc(w.name)}`).join(', ')}</td><td class="n">${v.cost != null ? fmt(v.cost) : '—'}</td><td>${tag(adv[v.advice][0], adv[v.advice][1])}</td></tr>`).join('')}</tbody></table>
        <p class="muted" style="margin:10px 0 0">${$t`New visitors count toward the unique-visitor milestone, so they are worth accepting even when they cost more.`}</p>` : empty($t`No visitors waiting.`), 'flex:none')}
      ${card($t`Composter upgrades, in buying order`, `<table class="t"><thead><tr><th style="width:26%">${$t`Upgrade`}</th><th class="n" style="width:12%">${$t`Tier`}</th><th style="width:20%">${$t`Next tier gives`}</th><th style="width:30%">${$t`Next tier costs`}</th><th style="width:12%"></th></tr></thead><tbody>
        ${g.composter.map((c) => `<tr><td class="hi">${esc(c.name)}</td><td class="n">${c.tier} / ${c.max}</td><td class="soft">${c.next ? esc(c.gives) : $t`maxed`}</td><td class="soft">${c.next ? $t`${num(c.next.copper)} copper + ${c.next.items.map((i) => `${num(i.count)}× ${esc(i.name)}`).join(', ')}${c.next.unit ? ` (${fmt(c.next.unit)})` : ''}` : '—'}</td><td>${c.key === g.composterNext ? tag('ok', $t`Buy next`) : ''}</td></tr>`).join('')}</tbody></table>
        <p class="muted" style="margin:10px 0 0">${$t`Copper: ${g.copper != null ? num(g.copper) : $t`unknown`}${g.compost != null ? $t` · Compost: ${num(g.compost)}` : ''}`}</p>`, 'flex:none')}
    </div>
  </div>
  <p class="muted" style="margin:0">${$t`SkyBlock XP from the Garden so far: ${num(g.sbXp)} (levels, milestones, plots, crop upgrades).`}</p>`;
}

// ---------- Heart of the Mountain ----------
function renderHotm() {
  const h = state.data.hotm;
  const tiers = h.tierSbXp.map((x, i) => { const t = i + 1; const cls = t <= h.tier ? 'have' : t === h.tier + 1 ? 'next' : ''; return `<div class="tiercell ${cls}"><b>${t}</b><span>${$t`+${x} XP`}</span></div>`; }).join('');
  const pc = { MITHRIL: 'r-UNCOMMON', GEMSTONE: 'r-MYTHIC', GLACITE: 'r-DIVINE' };
  view.innerHTML = `${mayorStrip('hotm')}
  <div class="flex">
    ${stat($t`HotM tier`, `${h.tier} / 10`, h.maxed ? $t`maxed` : $t`${num(h.xpToNext)} HotM XP to tier ${h.tier + 1}`)}
    ${stat($t`Next tier gives`, h.maxed ? '—' : `+${h.nextTierSbXp}`, $t`SkyBlock XP`)}
    ${stat($t`Tokens to spend`, num(h.tokens), $t`Tokens of the Mountain`)}
    ${stat($t`Days to tier ${h.tier + 1}`, h.maxed ? '—' : num(h.daysToNext), $t`at ${h.commissionsPerDay} commissions a day (Settings)`)}
  </div>
  ${card($t`Tiers and their SkyBlock XP`, `<div class="tiers">${tiers}</div><div style="margin-top:14px">${bar(h.progress)}</div><p class="muted" style="margin:8px 0 0">${$t`The first 4 commissions each day give +900 HotM XP extra. Glacite Tunnels commissions give 750 instead of 400.`}</p>`, 'flex:none')}
  <div class="flex">
    ${card($t`Perks to buy next`, h.next.length ? `<div class="scroll"><table class="t"><thead><tr><th style="width:26%">${$t`Perk`}</th><th class="n" style="width:8%">${$t`Tier`}</th><th class="n" style="width:14%">${$t`Level`}</th><th class="n" style="width:24%">${$t`Next level costs`}</th><th style="width:28%"></th></tr></thead><tbody>
      ${h.next.map((p) => `<tr><td class="hi">${esc(p.name)}</td><td class="n">${p.tier}</td><td class="n">${p.level} / ${p.max}</td><td class="n"><span class="${pc[p.powder]}">${num(p.nextCost)}</span> <span class="muted">${esc(title(p.powder))}</span></td><td>${!p.unlocked ? tag('', $t`at tier ${p.tier}`) : p.affordable ? tag('ok', $t`Buy now`) : tag('npc', $t`Save up`)}</td></tr>`).join('')}
      </tbody></table></div><p class="muted" style="margin:10px 0 0">${$t`Costs from the NEU HotM layout (same formulas as the wiki). Order: fortune and speed perks first.`}</p>` : empty($t`No perks left to level.`), 'flex:2 1 620px')}
    <div class="col" style="flex:1 1 320px">
      ${card($t`Powder, also SkyBlock XP`, `<div class="col" style="gap:14px">${Object.entries(h.powder).map(([k, p]) => `<div><div style="display:flex;justify-content:space-between;margin-bottom:6px"><span>${$t`<b class="${pc[k]}">${esc(title(k))}</b> ${fmt(p.have)} to spend`}</span><span class="soft">${$t`${p.sbXp} / ${p.sbXpMax} XP`}</span></div>${bar(p.sbXp / p.sbXpMax)}</div>`).join('')}</div>
        <p class="muted" style="margin:12px 0 0">${$t`1 SkyBlock XP per 2,400 Mithril or 2,500 Gemstone or Glacite powder earned, up to 600,000 each.`}</p>`, 'flex:none')}
      ${card($t`Pickaxe ability`, `<p class="soft" style="margin:0">${$t`Selected: <b class="hi">${esc(h.ability ? title(h.ability) : $t`none`)}</b>`}</p>`, 'flex:none')}
    </div>
  </div>`;
}

// ---------- Bestiary ----------
function renderBestiary() {
  const b = state.data.bestiary;
  const row = (f) => `<tr><td><div class="name hi">${esc(f.name)}</div><div class="sub">${esc(f.island)}</div></td><td class="n">${f.tier} / ${f.max}</td><td class="n hi">${num(f.need)}</td><td class="n muted">${num(f.kills)}</td></tr>`;
  view.innerHTML = `${mayorStrip('bestiary')}
  <div class="flex">
    ${stat($t`Bestiary milestone`, num(b.milestone), $t`${num(b.tiers)} family tiers, 10 per milestone`)}
    ${stat($t`Next milestone`, $t`${b.tiersToNextMilestone} tiers`, $t`every 10 milestones: +10 SkyBlock XP`)}
    ${stat($t`SkyBlock XP from Bestiary`, num(b.sbXp), $t`+1 per family tier`)}
    ${stat($t`Families started`, `${num(b.started)} / ${num(b.families)}`, $t`${num(b.notStartedCount)} with no kills yet`)}
  </div>
  <div class="flex">
    ${card($t`Closest to their next tier`, `<div class="scroll"><table class="t"><thead><tr><th style="width:46%">${$t`Mob family`}</th><th class="n" style="width:16%">${$t`Tier`}</th><th class="n" style="width:20%">${$t`Kills needed`}</th><th class="n" style="width:18%">${$t`Kills`}</th></tr></thead><tbody>${b.cheapest.map(row).join('') || `<tr><td colspan="4" class="muted">${$t`Nothing started yet.`}</td></tr>`}</tbody></table></div>`, 'flex:3 1 560px')}
    <div class="col" style="flex:2 1 380px">
      ${card($t`Progress by area`, `<div class="col" style="gap:9px">${b.islands.map((i) => `<div class="croprow"><span>${esc(i.name)}</span><span class="n hi">${i.tiers}</span>${bar(i.tiers / i.maxTiers)}<span class="muted n">${Math.round((i.tiers / i.maxTiers) * 100)}%</span></div>`).join('')}</div>`, 'flex:none')}
      ${card($t`Not started: first tier is quick`, b.notStarted.length ? `<table class="t"><thead><tr><th style="width:70%">${$t`Mob family`}</th><th class="n" style="width:30%">${$t`Kills for tier 1`}</th></tr></thead><tbody>${b.notStarted.slice(0, 10).map((f) => `<tr><td>${esc(f.name)}<div class="sub">${esc(f.island)}</div></td><td class="n">${num(f.need)}</td></tr>`).join('')}</tbody></table>` : empty($t`Every family has kills.`), 'flex:none')}
    </div>
  </div>`;
}

// ---------- Mayor & events ----------
function renderMayor() {
  const m = state.data.mayor;
  if (!m.available) { view.innerHTML = card($t`No election data`, `<p class="soft" style="margin:0">${$t`The Hypixel election API could not be reached. Try Refresh in Settings.`}</p>`, 'flex:none'); return; }
  const person = (name, sub, perks, cls) => `<div style="display:flex;gap:14px;align-items:center"><div class="avatar ${cls}" aria-hidden="true">${esc(name[0])}</div><div><div class="display hi" style="font-size:24px;font-weight:700">${esc(name)}</div><div class="muted">${esc(sub)}</div></div></div>
    <ul class="tips" style="margin-top:14px">${perks.map((p) => `<li><b class="hi">${esc(p.name)}.</b> ${esc(p.description)}</li>`).join('')}</ul>`;
  const area = { combat: [$t`Slayer & dungeons`, 'combat'], pets: [$t`Pets`, 'pets'], bestiary: [$t`Bestiary`, 'bestiary'], accessories: [$t`Accessories`, 'accessories'], hotm: [$t`Heart of the Mountain`, 'hotm'], garden: [$t`Garden`, 'garden'], plan: [$t`SkyBlock XP`, 'plan'], skills: [$t`Skills`, 'skills'], mayor: ['', ''] };
  const on = localStorage.getItem('mayorTips') !== 'off';
  view.innerHTML = `<div class="flex">
    ${card($t`Mayor now`, person(m.mayor.name, m.year ? $t`elected in SkyBlock year ${m.year}` : $t`current mayor`, m.mayor.perks, 'gold'), 'flex:1 1 320px')}
    ${m.minister ? card($t`Minister`, person(m.minister.name, $t`one perk active`, [m.minister.perk], 'purple'), 'flex:1 1 320px') : ''}
    ${card(m.current ? $t`Election open, year ${m.current.year}` : $t`Next election`, `${m.current ? `<table class="t"><thead><tr><th style="width:40%">${$t`Candidate`}</th><th class="n" style="width:20%">${$t`Votes`}</th><th style="width:40%">${$t`Perks`}</th></tr></thead><tbody>${m.current.candidates.map((c) => `<tr><td class="hi">${esc(c.name)}</td><td class="n">${c.votes != null ? num(c.votes) : '—'}</td><td class="soft">${esc(c.perks.map((p) => p.name).join(', '))}</td></tr>`).join('')}</tbody></table>`
      : `<p class="soft" style="margin:0 0 10px">${$t`Voting opens on Late Summer 27 and runs until Late Spring 27 of the next SkyBlock year (one SkyBlock year is 124 real hours). The candidates show here once voting opens.`}</p>`}
      <label class="soft" style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" id="tipsOn" ${on ? 'checked' : ''}> ${$t`Show mayor tips on every tab`}</label>`, 'flex:1 1 320px')}
  </div>
  ${card($t`What to do while ${m.mayor.name}${m.minister ? $t` and ${m.minister.name}` : ''} are in office`, m.tips.length ? `<table class="t"><thead><tr><th style="width:16%">${$t`Perk`}</th><th style="width:60%">${$t`What to do`}</th><th style="width:24%">${$t`Open`}</th></tr></thead><tbody>
    ${m.tips.map((t) => `<tr><td class="hi">${esc(t.perk)}<div class="sub">${esc(t.who)}</div></td><td class="soft">${esc(t.text)}</td><td>${area[t.area]?.[1] ? `<a href="#${area[t.area][1]}">${esc(area[t.area][0])}</a>` : ''}</td></tr>`).join('')}</tbody></table>` : empty($t`No tips for these perks.`), 'flex:none')}
  ${card($t`Mayors worth waiting for`, `<table class="t"><thead><tr><th style="width:22%">${$t`Mayor`}</th><th style="width:78%">${$t`Why it matters to you`}</th></tr></thead><tbody>${m.waitFor.map((w) => `<tr><td class="hi">${esc(w.name)}</td><td class="soft">${esc(w.why)}</td></tr>`).join('')}</tbody></table>`, 'flex:none')}`;
  $('#tipsOn').addEventListener('change', (e) => { localStorage.setItem('mayorTips', e.target.checked ? 'on' : 'off'); });
}

// ---------- Progress history ----------
const METRICS = { sbXp: [$t`SkyBlock level`, (v) => dec(v / 100, 2)], coins: [$t`Coins (purse + bank)`, fmt], skillAvg: [$t`Skill average`, (v) => (v == null ? '—' : dec(v, 2))], mp: [$t`Magical Power`, num] };
function historyChart(snaps, key, h) {
  const W = 860; const H = 300; const L = 56; const R = 16; const T = 16; const B = 34;
  const pts = snaps.map((s, i) => [i, s[key]]).filter(([, v]) => v != null);
  if (pts.length < 2) return `<div class="empty">${$t`The chart starts once there are two days of snapshots. The planner saves one each day you load your profile.`}</div>`;
  const span = key === 'sbXp' && h.pace != null ? pts.length - 1 + h.days : pts.length - 1;
  const vals = pts.map(([, v]) => v);
  let lo = Math.min(...vals); let hi = Math.max(...vals);
  const last = pts[pts.length - 1];
  if (key === 'sbXp' && h.pace != null) { hi = Math.max(hi, h.projected); }
  if (hi === lo) hi = lo + 1;
  const pad = (hi - lo) * 0.05; lo -= pad; hi += pad;
  const X = (i) => L + ((W - L - R) * i) / Math.max(1, span);
  const Y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4);
  const fmtTick = METRICS[key][1];
  const line = pts.map(([i, v]) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const extra = key === 'sbXp' && h.pace != null ? `<polyline points="${X(last[0]).toFixed(1)},${Y(last[1]).toFixed(1)} ${X(span).toFixed(1)},${Y(h.projected).toFixed(1)}" fill="none" stroke="#5FB3FF" stroke-width="2" stroke-dasharray="2 4"/>
    <text x="${X(span) - 6}" y="${Y(h.projected) - 8}" text-anchor="end" fill="#6CB8FF" font-size="12" font-weight="600">${$t`Your pace: ${Math.floor(h.projected / 100)}`}</text>` : '';
  const label = $t`${METRICS[key][0]} from ${fmtTick(vals[0])} to ${fmtTick(last[1])} over ${pts.length} snapshots`;
  return `<svg role="img" aria-label="${esc(label)}" viewBox="0 0 ${W} ${H}" class="chart-svg">
    ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="#222A35"/><text x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end" fill="#8B96A5" font-size="11">${esc(fmtTick(v))}</text>`).join('')}
    <text x="${X(0)}" y="${H - 10}" fill="#8B96A5" font-size="11">${esc(snaps[0].date.slice(5))}</text><text x="${X(last[0])}" y="${H - 10}" text-anchor="middle" fill="#8B96A5" font-size="11">${$t`Today`}</text>
    ${extra}<polyline points="${line}" fill="none" stroke="#5FB3FF" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="${X(last[0]).toFixed(1)}" cy="${Y(last[1]).toFixed(1)}" r="4.5" fill="#5FB3FF" stroke="#0E1116" stroke-width="2"/></svg>`;
}
function renderHistory() {
  const h = state.data.history || { snapshots: [] };
  const key = METRICS[localStorage.getItem('histMetric')] ? localStorage.getItem('histMetric') : 'sbXp';
  const snaps = h.snapshots || [];
  const recent = [...snaps].reverse().slice(0, 10);
  const prev = (i) => recent[i + 1];
  view.innerHTML = `<div class="flex">
    ${stat($t`Gained in ${Math.round(h.spanDays || 0)} days`, h.pace != null ? $t`+${num(h.gained)} XP` : '—', h.pace != null ? $t`${num(h.pace)} XP a day on average` : $t`needs two days of snapshots`)}
    ${stat($t`To maximum level ${h.maxLevel || ''}`, h.left != null ? `${num(h.left)} XP` : '—', h.daysToMax != null ? $t`about ${num(h.daysToMax)} days at your pace` : $t`needs a pace first`)}
    ${stat($t`At your pace`, h.projected != null ? $t`Level ${Math.floor(h.projected / 100)}` : '—', $t`in ${h.days || 30} days`)}
    ${stat($t`Snapshots saved`, num(snaps.length), state.data.summary.demo ? $t`sample data in demo mode` : $t`one a day, stored on this computer`)}
  </div>
  ${card('', `<div class="flex" style="justify-content:space-between;margin-bottom:10px">${seg(Object.entries(METRICS).map(([k, v]) => [k, v[0]]), key, 'data-metric')}</div>
    ${historyChart(snaps, key, h)}
    ${key === 'sbXp' && h.pace != null ? `<div class="legend"><span><i class="ln"></i>${$t`SkyBlock level`}</span><span><i class="ln dot"></i>${$t`Your pace`}</span></div>` : ''}`, 'flex:none')}
  ${card($t`Daily snapshots`, snaps.length ? `<div class="scroll"><table class="t"><thead><tr><th style="width:16%">${$t`Day`}</th><th class="n" style="width:16%">${$t`SkyBlock level`}</th><th class="n" style="width:14%">${$t`XP gained`}</th><th class="n" style="width:16%">${$t`Coins`}</th><th class="n" style="width:12%">${$t`Skill avg`}</th><th class="n" style="width:10%">${$t`MP`}</th><th class="n" style="width:16%">${$t`Pet Score`}</th></tr></thead><tbody>
    ${recent.map((s, i) => `<tr><td>${esc(s.date)}</td><td class="n">${dec(s.sbXp / 100, 2)}</td><td class="n good">${prev(i) ? `+${num(s.sbXp - prev(i).sbXp)}` : '—'}</td><td class="n">${fmt(s.coins)}</td><td class="n">${s.skillAvg == null ? '—' : dec(s.skillAvg, 2)}</td><td class="n">${num(s.mp)}</td><td class="n">${s.petScore ?? '—'}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="flex" style="justify-content:space-between;align-items:center;margin-top:12px"><span class="muted">${state.data.summary.demo ? $t`Demo history is made up and not saved.` : $t`Saved in ${esc(h.dir || '')}`}</span><button type="button" class="btn ghost" id="csv">${$t`Export CSV`}</button></div>` : empty($t`No snapshots yet.`), 'flex:none')}`;
  $('#csv')?.addEventListener('click', () => {
    const cols = ['date', 'sbXp', 'coins', 'skillAvg', 'mp', 'petScore', 'bestiaryTiers', 'hotmTier', 'gardenLevel', 'catacombs'];
    const csv = [cols.join(','), ...snaps.map((s) => cols.map((c) => s[c] ?? '').join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `skyblock-history-${state.data.summary.name}.csv`; a.click();
  });
}

// ---------- Item lookup ----------
function renderItemTab() {
  view.innerHTML = `<div class="search"><label class="muted" style="font-size:12px">${$t`Search any item`}<input id="q" placeholder="${$t`e.g. Rod of the Sea, Hyperion, Enchanted Diamond`}" autocomplete="off" style="margin-top:6px"></label><div class="results hidden" id="res"></div></div><div id="itemOut"></div>`;
  let timer;
  $('#q').addEventListener('input', (e) => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const r = await api('/api/search?q=' + encodeURIComponent(e.target.value)).catch(() => []);
      $('#res').innerHTML = r.map((x) => `<button type="button" data-pick="${esc(x.id)}"><span class="${rar(x.rarity)}">${esc(x.name)}</span><span class="muted">${esc(x.type || '')}</span></button>`).join('');
      $('#res').classList.toggle('hidden', !r.length);
    }, 180);
  });
  $('#res').addEventListener('click', async (e) => {
    const id = e.target.closest('[data-pick]')?.dataset.pick; if (!id) return;
    $('#res').classList.add('hidden');
    $('#q').value = e.target.closest('[data-pick]').textContent;
    try { $('#itemOut').innerHTML = itemCard(await api('/api/item?id=' + encodeURIComponent(id) + (state.data?.summary?.demo ? '&demo=1' : ''))); } catch (err) { showError(err.message); }
  });
  $('#q').focus();
}
async function openItem(id) {
  try {
    const info = await api('/api/item?id=' + encodeURIComponent(id) + (state.data?.summary?.demo ? '&demo=1' : ''));
    const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = `<div>${itemCard(info)}<div style="margin-top:12px"><button type="button" class="btn ghost" id="closeM">${$t`Close`}</button></div></div>`;
    m.addEventListener('click', (e) => { if (e.target === m || e.target.id === 'closeM') m.remove(); });
    document.body.appendChild(m); $('#closeM').focus();
  } catch (e) { showError(e.message); }
}
function itemCard(i) {
  const verdict = { buy: $t`Buy it`, craft: $t`Craft it`, forge: $t`Forge it`, npc: $t`Buy it from the NPC`, either: $t`Buy or craft, about the same`, farm: $t`Not on the market: farm it`, unknown: $t`No price or recipe data`, trade: $t`NPC trade` }[i.verdict] || i.verdict;
  const routes = [];
  if (i.craft) routes.push([i.craft.method, i.craft.method === 'forge' ? $t`Forge${i.craft.duration ? `, ${dec(i.craft.duration / 3600, 1)} h` : ''}` : $t`Crafting table`, i.craft.complete ? i.craft.unit : null]);
  if (i.buy) routes.push([i.buy.source, i.buy.source === 'ah' ? $t`Lowest BIN` : $t`Insta-buy${i.buy.buyOrder ? $t` · buy order ≈ ${fmt(i.buy.buyOrder)}` : ''}`, i.buy.unit]);
  if (i.npc) routes.push(['npc', `${i.npc.npc}${i.npc.island ? ` · ${i.npc.island}` : ''}`, i.npc.unit]);
  const tree = i.craft ? `<h2 class="h" style="margin:6px 0 0">${i.craft.method === 'forge' ? $t`Forge recipe` : $t`Crafting tree`}</h2>
    <table class="t"><thead><tr><th style="width:42%">${$t`Ingredient`}</th><th class="n" style="width:10%">${$t`Qty`}</th><th style="width:26%">${$t`Cheapest route`}</th><th class="n" style="width:22%">${$t`Subtotal`}</th></tr></thead><tbody>
    ${i.craft.parts.map((p) => `<tr><td>${itemLink(p.id, p.name)}</td><td class="n">${num(p.count)}</td><td>${p.method ? tag(p.method) : tag($t`unknown`)}</td><td class="n">${p.unit != null ? fmt(p.unit * p.count) : '—'}</td></tr>`).join('')}
    </tbody><tfoot><tr><td>${$t`Total`}</td><td></td><td></td><td class="n">${i.craft.complete ? fmt(i.craft.unit) : '—'}</td></tr></tfoot></table>` : '';
  return `<div class="flex"><div class="card col" style="flex:2 1 520px;gap:14px">
    <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:baseline"><h2 class="${rar(i.rarity)}" style="margin:0;font-size:26px">${esc(i.name)}</h2><span class="muted">${esc(title([i.rarity, i.type].filter(Boolean).join(' ')))}</span>${i.wiki ? `<a href="${esc(i.wiki)}" target="_blank" rel="noopener">${$t`Wiki ↗`}</a>` : ''}</div>
    <div class="callout"><div class="big">${esc(verdict)}${i.best ? `: ${fmt(i.best.unit)}` : ''}</div>${i.savings > 0 && ['craft', 'forge'].includes(i.best?.method) ? `<div class="soft">${$t`${fmt(i.savings)} cheaper than buying.`}</div>` : i.savings < 0 && i.buy ? `<div class="soft">${$t`Crafting would cost ${fmt(-i.savings)} more.`}</div>` : ''}</div>
    <div class="flex" style="gap:6px">${i.requirements.map((r) => tag('', $game(r))).join('')}${Object.entries(i.stats).slice(0, 6).map(([k, v]) => tag('', `${k} ${v > 0 ? '+' : ''}${v}`)).join('')}</div>
    ${tree}
    <label class="soft" style="display:flex;gap:8px;align-items:center">${$t`${listBox(i.id, i.name, METHOD[i.best?.method] || '', i.best?.unit || null, $t`Item lookup`)} Add to shopping list`}</label>
  </div><div class="col" style="flex:1 1 320px">
    ${card($t`All routes`, routes.length ? `<table class="t"><thead><tr><th style="width:62%">${$t`Route`}</th><th class="n" style="width:38%">${$t`Cost`}</th></tr></thead><tbody>${routes.map(([m, d, c]) => `<tr><td>${tag(m)} <span class="soft">${esc(d)}</span></td><td class="n ${m === i.best?.method ? 'good' : ''}">${c != null ? fmt(c) : '—'}</td></tr>`).join('')}</tbody></table>` : empty($t`No market, NPC or recipe data.`), 'flex:none')}
    ${i.drops.length ? card($t`Where it drops`, `<ul class="tips">${i.drops.map((d) => `<li><b class="hi">${esc(d.mob)}</b> · ${esc(d.chance)}${d.where.length ? `<div class="muted">${esc(d.where.join(' · '))}</div>` : ''}</li>`).join('')}</ul>`, 'flex:none') : ''}
  </div></div>`;
}

// ---------- Shopping list ----------
function renderList() {
  const l = list.get();
  const total = l.reduce((s, x) => s + (x.price || 0), 0);
  view.innerHTML = card($t`${l.length} items · ${fmt(total)} coins`, l.length ? `<table class="t"><thead><tr><th style="width:40%">${$t`Item`}</th><th style="width:20%">${$t`Route`}</th><th style="width:20%">${$t`Why`}</th><th class="n" style="width:12%">${$t`Price`}</th><th class="c" style="width:8%">${$t`Done`}</th></tr></thead><tbody>
    ${l.map((x) => `<tr><td>${x.id.startsWith('MUSEUM:') ? esc(x.name) : itemLink(x.id, x.name)}</td><td>${tag(routeOf(x) || '', METHOD[routeOf(x)] || $t(x.route || '—'))}</td><td class="muted">${esc((x.lang || 'en') === getLang() ? x.why || '' : '')}</td><td class="n">${fmt(x.price)}</td><td class="c">${listBox(x.id, x.name, x.route, x.price, x.why)}</td></tr>`).join('')}
    </tbody><tfoot><tr><td>${$t`Total`}</td><td></td><td></td><td class="n">${fmt(total)}</td><td></td></tr></tfoot></table>
    <div class="flex" style="gap:10px;margin-top:14px"><button type="button" class="btn" id="copyList">${$t`Copy as text`}</button><button type="button" class="btn ghost" id="clearList">${$t`Clear list`}</button></div>` : empty($t`Tick items on any page to collect them here.`), 'flex:none');
  $('#copyList')?.addEventListener('click', async () => {
    const text = l.map((x) => `${x.name} | ${METHOD[routeOf(x)] || x.route || '?'} | ${fmt(x.price)}`).join('\n') + $t`\nTotal: ${fmt(total)}`;
    await navigator.clipboard.writeText(text).catch(() => {});
    $('#copyList').textContent = $t`Copied`;
  });
  $('#clearList')?.addEventListener('click', () => { list.set([]); render(); });
}

// ---------- Settings ----------
async function renderSettings() {
  const st = await refreshStatus();
  const c = st?.config || {};
  const k = c.keyStatus || {};
  const keyLife = { ok: $t`Saved ${when(k.savedAt)}. Expires around ${when(k.expiresAt)} (in ${timeLeft(k.hoursLeft)}); you get a reminder ${k.warnHours} hours before.`,
    soon: $t`Saved ${when(k.savedAt)}. Expires around ${when(k.expiresAt)} (in ${timeLeft(k.hoursLeft)}).`,
    expired: $t`Saved ${when(k.savedAt)}, expired around ${when(k.expiresAt)}.`,
    rejected: $t`Hypixel rejected this key (403). Paste a new one.`,
    unknown: $t`Save date unknown (saved before the reminder existed). Paste the key again so the app can remind you before it expires.`,
    permanent: $t`Set to never expire, so there is no reminder.`,
    env: $t`Set by the HYPIXEL_API_KEY environment variable, so there is no expiry reminder.` }[k.state] || '';
  view.innerHTML = card($t`Settings`, `
    <p class="soft" style="margin-top:0">${$t`Hypixel key (tried first): get one at`} <a href="https://developer.hypixel.net/" target="_blank" rel="noopener">developer.hypixel.net</a>${$t`: sign in, Create App, Personal API Key (development keys expire after 3 days; the app reminds you a day before and links to the dashboard). Keys are stored only on this computer in ~/.config/skyblock-dashboard/config.json.`}</p>
    <form id="settingsForm" class="col" style="gap:12px;max-width:560px">
      <label>${$t`Hypixel API key ${c.hasApiKey ? tag('ok', $t`saved ${c.apiKeyHint}`) : tag('lock', $t`missing`)}`}<input id="k" type="password" placeholder="${c.hasApiKey ? $t`paste a new key to replace it` : $t`paste your key`}" style="display:block;width:100%;margin-top:4px" autocomplete="off"></label>
      ${keyLife ? `<p class="muted" style="margin:-6px 0 0">${esc(keyLife)} <a href="${esc(k.dashboardUrl || 'https://developer.hypixel.net/dashboard')}" target="_blank" rel="noopener">${$t`Hypixel dashboard`}</a></p>` : ''}
      <label>${$t`Key type`}<select id="ttl" style="display:block;margin-top:4px"><option value="72" ${c.apiKeyTtlHours ? 'selected' : ''}>${$t`Development key (expires after 3 days)`}</option><option value="0" ${c.apiKeyTtlHours ? '' : 'selected'}>${$t`Approved personal key (does not expire)`}</option></select></label>
      <label>${$t`SkyCrypt API key ${c.hasSkycryptKey ? tag('ok', $t`saved ${c.skycryptKeyHint}`) : tag('lock', $t`missing`)}`}<input id="sk" type="password" placeholder="${c.hasSkycryptKey ? $t`paste a new key to replace it` : $t`optional: used when there is no working Hypixel key`}" style="display:block;width:100%;margin-top:4px" autocomplete="off"></label>
      <p class="muted" style="margin:-6px 0 0">${$t`SkyCrypt keys come from`} <a href="https://sky.shiiyu.moe/dashboard/developer" target="_blank" rel="noopener">sky.shiiyu.moe/dashboard/developer</a>${$t`. SkyCrypt only has players someone viewed there recently, so open your profile on sky.shiiyu.moe first if loading says "not cached". Data from`} <a href="https://sky.shiiyu.moe" target="_blank" rel="noopener">${$t`SkyCrypt`}</a>${$t`. This app is not affiliated with or endorsed by Hypixel or SkyCrypt.`}</p>
      <label>${$t`Default player`}<input id="u" value="${esc(c.username || '')}" style="display:block;width:100%;margin-top:4px"></label>
      <div class="flex" style="gap:12px"><label>${$t`Magical Power budget (0 = purse + bank)`}<input id="mpb" type="number" min="0" step="1000000" value="${c.mpBudget || 0}" style="display:block;margin-top:4px"></label><label>${$t`Commissions a day`}<input id="cpd" type="number" min="1" max="100" value="${c.commissionsPerDay || 15}" style="display:block;margin-top:4px"></label></div>
      <label>${$t`Language`}<select id="lg" style="display:block;margin-top:4px">${Object.entries(LANGS).map(([k2, v]) => `<option value="${k2}" ${k2 === getLang() ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <div class="flex" style="gap:10px"><button type="submit" class="btn">${$t`Save`}</button><button type="button" class="btn ghost" id="refresh">${$t`Refresh item data and prices`}</button></div>
      <div class="muted" id="saved">${$t`Item database: ${st?.neu ? $t`${num(st.neu.items)} items loaded` : st?.neuLoading ? $t`downloading…` : esc(st?.neuError || $t`not loaded yet`)}`}</div>
      <div class="muted">${$t`AH lowest BIN: ${st?.lowestBin?.source ? $t`${num(st.lowestBin.items)} items from ${esc(st.lowestBin.source)}${st.lowestBin.stale ? $t` (saved copy, live feeds down)` : ''}` : st?.lowestBin?.failures?.length ? $t`unavailable: ${esc(st.lowestBin.failures.join(', '))}` : $t`loads with the first player`}`}</div>
    </form>`, 'flex:none;max-width:720px');
  $('#settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = { username: $('#u').value.trim(), apiKeyTtlHours: Number($('#ttl').value), mpBudget: Math.max(0, Number($('#mpb').value) || 0), commissionsPerDay: Math.max(1, Number($('#cpd').value) || 15) };
    if ($('#k').value.trim()) body.apiKey = $('#k').value.trim();
    if ($('#sk').value.trim()) body.skycryptKey = $('#sk').value.trim();
    try { await api('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); renderSettings(); if (state.data) load($('#name').value.trim(), $('#profile').value); } catch (err) { showError(err.message); }
  });
  $('#lg').addEventListener('change', (e) => switchLang(e.target.value));
  $('#refresh').addEventListener('click', async () => { $('#refresh').textContent = $t`Refreshing…`; await api('/api/refresh', { method: 'POST' }).catch((e) => showError(e.message)); renderSettings(); });
}

// ---------- boot ----------
(async () => {
  updateCount();
  const st = await refreshStatus();
  setInterval(refreshStatus, 10 * 60_000); // the reminder appears on time even if the app stays open
  $('#foot').innerHTML = st?.neu ? `${$t`${num(st.neu.items)} items loaded`}<br>${$t`Runs only on this computer`}` : $t`Loading item data…`;
  const last = new URLSearchParams(location.search).get('player') || localStorage.getItem('lastName') || st?.config?.username;
  if (last) $('#name').value = last;
  if (!st?.config?.canLoadPlayers && !location.hash) { state.tab = 'settings'; }
  render();
  if (last && (st?.config?.canLoadPlayers || last.toLowerCase() === 'demo')) load(last);
})();
