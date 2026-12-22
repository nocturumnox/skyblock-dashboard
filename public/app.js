// Skills, Loadouts and Merkzettel; the other areas are in areas.js. All upgrades and prices come from the server (src/analysis/skillplan.js);
// this file only filters them by budget or goal and remembers what you ticked. The older screens are in classic.html.
import { makeAreas, ui } from '/areas.js';

const $ = (s, e = document) => e.querySelector(s);
const $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => Number(n).toLocaleString('de-DE', { maximumFractionDigits: Math.abs(n) < 100 ? 2 : 0 });
const fmt = (n) => {
  const a = Math.abs(n); const f = (v, u) => `${v.toLocaleString('de-DE', { maximumFractionDigits: v < 10 ? 2 : v < 100 ? 1 : 0 })} ${u}`;
  return a >= 999.5e6 ? f(n / 1e9, 'Mrd') : a >= 999_500 ? f(n / 1e6, 'Mio') : a >= 1000 ? f(n / 1e3, 'Tsd') : num(Math.round(n));
};
const parse = (t) => {
  const m = /([\d.,]+)\s*(mrd|b|mio|m|k|tsd)?/i.exec(String(t).trim());
  if (!m) return 0;
  const u = (m[2] || '').toLowerCase();
  const n = u ? parseFloat(m[1].replace(',', '.')) : parseFloat(m[1].replace(/[.,]/g, ''));
  return n * ({ mrd: 1e9, b: 1e9, mio: 1e6, m: 1e6, k: 1e3, tsd: 1e3 }[u] || 1) || 0;
};
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
};
async function api(path, opts) {
  const r = await fetch(path, opts);
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}

// ---------- state ----------
let status = null; let data = null; let plan = null; let loading = false; let error = ''; let loadSeq = 0;
let ROWS = []; let SK = []; let LO = [];
let own = new Set(); let note = new Map(); let fix = {}; let budget = 1e7; let budgetSet = false; // note: key → saved copy of the row
let view = 'home'; let sk = null; let st = null; let sel = null; let lo = 0;
let mode = 'b'; let wo = ''; let sort = 'p'; let ord = 'need'; let rate = {}; const goal = {}; const ziel = {};
const S = (id) => SK.find((s) => s.id === id);
const EXTRA = new Map(); // Merkzettel rows that are not skill upgrades: shards, items, accessories
let items = null; let itemsError = ''; let itemsBusy = false; let info = null;
const byId = (id) => ROWS.find((r) => r.id === id) || EXTRA.get(id);
/** A purchase can raise several stats: `u` names the purchase, `id` one stat line of it. */
const byBuy = (u) => ROWS.find((r) => r.u === u) || EXTRA.get(u) || note.get(u);
const name = (s) => plan.stats[s].name;
const profileKey = () => `planner:${data.summary.uuid || data.summary.name}:${data.summary.profileId}`;
const save = () => store.set(profileKey(), { v: 2, own: [...own], note: [...note.values()], fix, rate, budget: budgetSet ? budget : null });
const tog = (u) => { if (note.has(u)) note.delete(u); else { const r = byBuy(u); if (r) note.set(u, r); } };

// ---------- math ----------
const rows = (s) => ROWS.filter((r) => r.stat === s && r.g > 0 && !own.has(r.u)).sort((a, b) => a.p - b.p);
const place = (r) => (r.npc ? 'npc' : r.craft ? 'cr' : r.ah ? 'ah' : 'bz');
const vis = (s) => rows(s).filter((r) => !wo || place(r) === wo);
function now(s) {
  let v = plan.stats[s].now + (fix[s] || 0); const best = {};
  for (const r of ROWS) if (r.stat === s && own.has(r.u)) { if (r.k) best[r.k] = Math.max(best[r.k] || 0, r.g); else v += r.g; }
  return v + Object.values(best).reduce((a, b) => a + b, 0);
}
/** Two upgrades that do not add up: same slot of choice, or work on a piece that the other one replaces. */
const clash = (a, b) => (a.k && a.k === b.k) || (a.rep && a.rep === b.grp) || (b.rep && b.rep === a.grp);
/** Cheapest points first; a stronger alternative replaces what it clashes with while the money lasts. */
function buyPlan(list, money, need = Infinity) {
  let buy = []; let g = 0; let c = 0;
  while (g < need) {
    let best = null;
    for (const r of list) {
      if (buy.includes(r)) continue;
      const out = buy.filter((b) => clash(r, b));
      const dg = r.g - out.reduce((a, b) => a + b.g, 0); const dc = r.c - out.reduce((a, b) => a + b.c, 0);
      if (dg <= 1e-9 || c + dc > money) continue;
      const p = dc / dg;
      if (!best || p < best.p) best = { r, out, dg, dc, p };
    }
    if (!best) break;
    buy = buy.filter((b) => !best.out.includes(b)).concat(best.r); g += best.dg; c += best.dc;
  }
  if (Number.isFinite(need) && g >= need) for (const r of [...buy].sort((a, b) => b.c - a.c)) if (g - r.g >= need) { g -= r.g; c -= r.c; buy = buy.filter((x) => x !== r); }
  return { buy, rest: list.filter((r) => !buy.includes(r)), g, c, left: money - c, ok: g >= need };
}
const step = (s) => { const c = s.stats.map((x) => rows(x)[0]).filter(Boolean); return c.find((x) => x.c <= budget) || c[0]; };
const ORD = {
  need: ['Abstand zum Maximum', (a, b) => a.level / a.max - b.level / b.max],
  cheap: ['Günstigster Schritt', (a, b) => (step(a)?.c ?? 1e15) - (step(b)?.c ?? 1e15)],
  lvl: ['Niedrigstes Level', (a, b) => a.level - b.level],
};
const order = () => [...SK].sort(ORD[ord][1]);
const xpAt = (level) => plan.xpTable.slice(0, level).reduce((a, b) => a + b, 0);

// ---------- pieces ----------
const bar = (s) => `<div class="bar"><i style="width:${Math.min(100, 100 * (s.level + (s.level < s.max ? s.progress || 0 : 0)) / s.max)}%"></i></div>`;
const TAG = { bz: '<span class="tag buy">Bazaar</span>', ah: '<span class="tag craft">Auktionshaus</span>', cr: '<span class="tag craftit">Craften</span>', npc: '<span class="tag ok">NPC</span>' };
const tag = (r) => TAG[place(r)];
const link = (r, t) => `<button type="button" class="item-link ${r.pet ? 'r-LEGENDARY' : ''}" data-how="${esc(r.id)}">${esc(t || r.n)}</button>`;
const chk = (r) => `<input type="checkbox" data-note="${esc(r.u)}" id="m-${esc(r.id)}" ${note.has(r.u) ? 'checked' : ''} aria-label="${esc(r.n)} auf den Merkzettel">`;
const cls = (r, x = '') => `class="${x} ${sel === r.id ? 'sel' : ''}" data-row="${esc(r.id)}"`;
const sub = (r) => esc(r.on + (r.t ? `. ${r.t}` : ''));
const tr = (r, far) => `<tr ${cls(r, far ? 'far' : '')}><td>${link(r)}<div class="sub">${sub(r)}</div></td><td class="hm">${tag(r)}</td><td class="n good">+${num(r.g)}</td><td class="n hi">${fmt(r.c)}</td><td class="n muted hm">${fmt(r.p)}</td><td class="c chk">${chk(r)}</td></tr>`;
const th = (k, n, c) => `<th class="${c}"><button type="button" id="so-${k}" data-sort="${k}" aria-pressed="${sort === k}" class="${k === 'g' ? '' : 'up'}">${n}</button></th>`;
const thead = () => `<thead><tr><th>Upgrade</th><th class="hm">Wo</th>${th('g', 'Gewinn', 'n')}${th('c', 'Preis', 'n')}${th('p', 'Coins je Punkt', 'n hm')}<th class="c">Merken</th></tr></thead>`;
const srt = (l) => [...l].sort((a, b) => (sort === 'g' ? b.g - a.g : a[sort] - b[sort]));
const card = (h, b, x = '') => `<div class="card"><div class="card-head"><h2>${h}</h2>${x}</div>${b}</div>`;
const cmd = (r) => (place(r) === 'bz' ? `/bz ${r.cmd}` : r.cmd);
const uses = (r) => LO.filter((L) => L.pets.some((p) => p.row === r.id || (r.pet && p.type === r.pet)) || L.attrs.some((a) => r.attr && a.key === r.attr)).map((L) => `${S(L.skill).name}: ${L.purpose}`);
const markAll = (list, some, all) => { const open = list.some((r) => !note.has(r.u)); return `<button type="button" class="btn small" data-all="${esc([...new Set(list.map((r) => r.u))].join('|'))}" ${open ? '' : 'disabled style="opacity:.5"'}>${open ? some : all}</button>`; };

function detail(id) {
  const r = byId(id) || [...note.values()].find((x) => x.id === id);
  if (!r) return '<div class="empty">Klick auf ein Upgrade.</div>';
  const u = uses(r); const have = own.has(r.u);
  const gains = ROWS.filter((x) => x.u === r.u && x.stat && x.g > 0);
  const lines = gains.map((x) => { const n = now(x.stat); return `<dt>${name(x.stat)}</dt><dd><span class="muted">${num(have ? n - x.g : n)} →</span> <b class="good">${num(have ? n : n + x.g)}</b></dd>`; }).join('');
  return `<h2 class="big">${esc(r.n)}</h2><p>${r.x ? esc(r.on) : r.a ? 'Attribut, gilt ohne Ausrüstung' : r.pet ? 'Pet' : esc(r.rep ? r.on[0].toUpperCase() + r.on.slice(1) : r.on === 'neu' ? 'Neue Ausrüstung' : `Für: ${r.on}`)}${r.t ? `. ${esc(r.t)}` : ''}</p>
  <dl class="kvs">${lines}${r.p ? `<dt>Coins je Punkt</dt><dd>${fmt(r.p)}</dd>` : ''}<dt>Preis</dt><dd class="hi">${fmt(r.c)}</dd><dt>Wo</dt><dd>${tag(r)}</dd>${u.length ? `<dt>Im Loadout</dt><dd>${u.map(esc).join('<br>')}</dd>` : ''}</dl>
  <ol>${r.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
  <button type="button" class="cmd" data-copy="${esc(cmd(r))}">${esc(cmd(r))}<span>${place(r) === 'bz' ? 'Befehl' : 'Suchbegriff'} kopieren</span></button>
  <div class="acts"><button type="button" class="btn small" data-mk="${esc(r.u)}">${note.has(r.u) ? 'Vom Merkzettel nehmen' : 'Auf den Merkzettel'}</button><button type="button" class="btn ghost small" data-done="${esc(r.u)}">${have ? 'Hab ich doch nicht' : 'Hab ich schon'}</button></div>`;
}
const side = (x = '') => `<div class="col side3" data-sc="r"><div class="card det">${detail(sel)}</div>${x}</div>`;
const dur = (h) => (h >= 48 ? `${num(Math.round(h / 24))} Tage` : h >= 1 ? `${num(Math.round(h * 10) / 10)} Stunden` : `${Math.max(1, Math.round(h * 60))} Minuten`);
function calc(s) {
  if (s.level >= s.max) return card('Wie lange noch?', '<p class="soft" style="margin:0">Schon auf dem Maximum.</p>');
  const z = Math.min(s.max, Math.max(s.level + 1, ziel[s.id] || s.level + 5)); const v = rate[s.id] || 3e5;
  const x = Math.max(0, xpAt(z) - s.xp); const w = s.stats.find((k) => /Wisdom/.test(name(k)));
  const q = w && buyPlan(rows(w), budget); const h = x / v; const h2 = w ? (h * (100 + now(w))) / (100 + now(w) + q.g) : h;
  return card('Wie lange noch?', `<div class="calc"><label>Ziel-Level<input class="fld" id="zi" type="number" min="${s.level + 1}" max="${s.max}" value="${z}"></label><label>Deine XP pro Stunde<input class="fld" id="ra" inputmode="decimal" value="${fmt(v)}"></label><p class="o">Noch <b>${fmt(x)}</b> XP bis Level ${z}, das sind <b>${dur(h)}</b>.${q?.g ? ` Steckst du dein Budget in ${name(w)} (+${num(q.g)}), sind es <b class="good">${dur(h2)}</b>.` : ''}</p></div>`);
}
function partsCard(s) {
  const P = plan.stats[s].parts;
  return card(`Dein ${name(s)}`, `${P.length ? `<dl class="kvs parts">${P.map(([l, v]) => `<dt>${esc(l)}</dt><dd>${num(v)}</dd>`).join('')}${fix[s] ? `<dt>Sonstiges</dt><dd>${fix[s] > 0 ? '+' : ''}${num(fix[s])}</dd>` : ''}</dl>` : '<p class="soft" style="margin:0 0 12px">Noch nichts gefunden, das diesen Stat gibt.</p>'}
  <label class="fix">Im Spiel steht<input class="fld" id="fx" inputmode="decimal" value="${num(now(s))}"></label><p class="fine">Gezählt werden Skill-Level, Ausrüstung, bestes Pet, Attribute und Perks. Accessories und Buffs fehlen. Trag den Wert aus dem Spiel ein, dann stimmt es.</p>`);
}

// ---------- views ----------
const AREA2 = { dung: 'dungeons', mp: 'mp' };
function skillList(O) {
  const nxt = (x) => { const r = step(x); return r ? `+${num(r.g)} ${name(r.stat)} für ${fmt(r.c)}` : 'Nichts zu kaufen, nur leveln'; };
  return `<div class="card slist" data-sc="l"><div class="card-head"><h2>Skills</h2></div><div class="tb" style="padding:0 10px"><select id="ord" style="width:100%" aria-label="Skills sortieren">${Object.entries(ORD).map(([k, v]) => `<option value="${k}" ${k === ord ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div><div>${O.map((x) => `<button type="button" id="s-${x.id}" data-sk="${x.id}" ${x.id === sk ? 'aria-current="true"' : ''}><b>${x.name}</b><span class="lvl">${x.known ? `${x.level} / ${x.max}` : 'unbekannt'}</span>${bar(x)}<small>${nxt(x)}</small></button>`).join('')}</div><h3>Außerdem</h3>${[['dung', 'Dungeons', `Catacombs ${data.dungeons.catacombs.level}`, `${data.dungeons.missingFirstClears.length} erste Siege offen`, data.dungeons.catacombs.level / 50], ['mp', 'Magical Power', num(data.summary.magicalPower), `noch +${num(data.accessories.potentialMp)} möglich`, data.summary.magicalPower / Math.max(1, data.summary.magicalPower + data.accessories.potentialMp)]].map(([k, n, v, t, p]) => `<button type="button" id="s-${k}" data-sk="${k}" ${sk === k ? 'aria-current="true"' : ''}><b>${n}</b><span class="lvl">${v}</span><div class="bar"><i style="width:${100 * p}%"></i></div><small>${t}</small></button>`).join('')}</div>`;
}
const V = {
  home: () => A.overview(),
  perks: () => A.perks(),
  shards: () => A.shards(),
  items: () => A.items(),
  skills() {
    const O = order(); const s = S(sk); const extraArea = AREA2[sk]; let mid = '';
    const listed = () => skillList(O);
    if (extraArea) { const a = A[extraArea](); return `<div class="cols">${listed()}<div class="col" id="det" data-sc="m">${a.mid}</div><div class="col side3" data-sc="r">${a.side}</div></div>`; }
    if (st) {
      const l = vis(st); const cur = now(st); const nm = name(st); const mx = buyPlan(l, Infinity).g; const tg = goal[st] ?? Math.round(cur + mx / 2);
      const p = mode === 'b' ? buyPlan(l, budget) : buyPlan(l, Infinity, Math.max(0, tg - cur));
      const line = mode === 'b'
        ? (p.buy.length ? `Bis hier reicht dein Budget: +${num(p.g)} ${nm}, es bleiben ${fmt(p.left)}` : l.length ? 'Dafür reicht dein Budget noch nicht' : 'Hier gibt es nichts mehr zu kaufen')
        : tg <= cur ? 'Das Ziel hast du schon erreicht'
          : p.ok ? `Ziel ${num(tg)} erreicht: kostet ${fmt(p.c)}, ${p.c > budget ? `${fmt(p.c - budget)} über deinem Budget` : 'passt in dein Budget'}`
            : `Mit Kaufen kommst du nur bis ${num(cur + p.g)}, das kostet ${fmt(p.c)}`;
      mid = `<div class="stats">${s.stats.map((x) => { const q = buyPlan(rows(x), budget); return `<button type="button" class="card stat" data-st="${x}" aria-pressed="${x === st}"><div class="l">${name(x)}</div><div class="v">${num(now(x))}</div><div class="s">${q.g ? `+${num(q.g)} im Budget` : rows(x).length ? 'Budget reicht nicht' : 'Nichts zu kaufen'}</div></button>`; }).join('')}</div>
      ${card(`${nm} steigern`, `<div class="tb"><div class="seg two"><button type="button" id="mo-b" data-mode="b" aria-pressed="${mode === 'b'}" class="${mode === 'b' ? 'on' : ''}">Nach Budget</button><button type="button" id="mo-z" data-mode="z" aria-pressed="${mode === 'z'}" class="${mode === 'z' ? 'on' : ''}">Nach Ziel</button></div>${mode === 'z' ? `<label>Ich will<input class="fld" id="go" type="number" value="${tg}"></label>` : ''}<select id="wo" aria-label="Wo kaufen">${[['', 'Bazaar, Auktionshaus, Craften'], ['bz', 'Nur Bazaar'], ['ah', 'Nur Auktionshaus'], ['cr', 'Nur Craften']].map(([k, t]) => `<option value="${k}" ${wo === k ? 'selected' : ''}>${t}</option>`).join('')}</select>${p.buy.length ? markAll(p.buy, p.buy.length === 1 ? 'Dieses merken' : `Diese ${p.buy.length} merken`, 'Alle gemerkt') : ''}</div>
      <table class="t">${thead()}<tbody>${srt(p.buy).map((r) => tr(r)).join('')}<tr class="cut"><td colspan="6">${line}</td></tr>${srt(p.rest).map((r) => tr(r, 1)).join('')}</tbody></table>`)}`;
    }
    return `<div class="cols">${listed()}
    <div class="col" id="det" data-sc="m"><div class="card dh"><div><h2 class="big">${s.name} ${s.level}</h2><p>${esc(s.tip)}${s.cap < s.max && s.level >= s.cap ? ` Dein Level-Limit ist gerade ${s.cap}.` : ''}${st ? '' : ` Für ${s.name} gibt es keinen Stat, den du sinnvoll mit Coins steigern kannst.`}</p>${bar(s)}</div>${LO.some((L) => L.skill === s.id) ? `<button type="button" class="btn ghost small" data-lo="${s.id}">Loadouts</button>` : ''}</div>${mid}</div>
    ${st ? side(partsCard(st) + calc(s)) : `<div class="col side3" data-sc="r">${calc(s)}</div>`}</div>`;
  },
  loadouts() {
    const D = lod(LO[lo]); const { L, pet, miss, sum } = D;
    const ok = (t = 'hast du') => `<span class="tag ok">${t}</span>`; const no = '<span class="tag lock">fehlt</span>'; let g = '';
    return `<div class="cols"><div class="card slist" data-sc="l">${LO.map((x, i) => { const d = lod(x); const h = g === x.skill ? '' : `<h3>${S(g = x.skill).name}</h3>`; return `${h}<button type="button" id="l-${i}" data-lz="${i}" ${i === lo ? 'aria-current="true"' : ''}><b>${x.purpose}</b><span class="lvl">${d.n - d.miss.length} / ${d.n}</span><small>${d.miss.length ? `Es fehlt: ${esc(d.miss.map((m) => m.name).join(', '))}` : 'Komplett'}</small></button>`; }).join('')}</div>
    <div class="col" data-sc="m"><div class="callout dh"><div><div class="big">${S(L.skill).name}, ${L.purpose}: ${miss.length ? `${miss.length === 1 ? '1 Teil fehlt' : `${miss.length} Teile fehlen`}, ${fmt(sum)}` : 'komplett'}</div><div class="soft">${miss.length ? (sum > budget ? `${fmt(sum - budget)} über deinem Budget` : `Passt in dein Budget, danach bleiben ${fmt(budget - sum)}`) : 'Pet und Attribute passen zum Zweck.'}</div></div>${D.missRows.length ? markAll(D.missRows, 'Fehlendes merken', 'Steht auf dem Merkzettel') : ''}</div>
    ${card('Dein Loadout', `<table class="t"><tbody>${L.gear.map((x) => `<tr><td class="muted">${x.label}</td><td class="${x.name ? 'hi' : 'muted'}">${esc(x.name || 'Nichts Passendes gefunden')}</td><td class="n">${x.name ? ok() : ''}</td></tr>`).join('')}<tr><td class="muted">Pet</td><td class="hi">${esc(pet.name)}${pet.have ? `<div class="sub">${pet.have.tier}, Level ${pet.have.level}${pet.have.active ? ', gerade aktiv' : ''}</div>` : ''}</td><td class="n">${D.petOk ? ok() : no}</td></tr>${L.attrs.map((a) => `<tr><td class="muted">Attribut</td><td class="hi">${esc(a.name)}</td><td class="n">${plan.known.attributes || a.level ? (a.level ? ok(`Stufe ${a.level}`) : attrDone(a) ? ok() : no) : '<span class="tag">unbekannt</span>'}</td></tr>`).join('')}</tbody></table>`)}
    ${card('Pets im Vergleich', `<table class="t"><thead><tr><th>Pet</th><th class="n">Preis</th><th class="c">Merken</th></tr></thead><tbody>${L.pets.map((p) => { const r = byId(p.row); return `<tr ${r ? cls(r) : ''}><td>${r ? link(r, p.name) : `<span class="name r-LEGENDARY">${esc(p.name)}</span>`}<div class="sub">${esc(p.text)}${p.have ? ` Du hast ${p.have.tier}, Level ${p.have.level}.` : ''}</div></td><td class="n hi">${r && !own.has(r.u) ? fmt(r.c) : p.have || (r && own.has(r.u)) ? ok() : '<span class="muted">kein Angebot</span>'}</td><td class="c chk">${r && !own.has(r.u) ? chk(r) : ''}</td></tr>`; }).join('')}</tbody></table>`)}
    ${card('Attribute dazu', L.attrs.length ? `<table class="t"><thead><tr><th>Attribut</th><th class="hm">Stufe</th><th class="n">Gewinn</th><th class="n">Preis</th><th class="c">Merken</th></tr></thead><tbody>${L.attrs.map((a) => { const r = byId(a.row); return r && !own.has(r.u) ? `<tr ${cls(r)}><td>${link(r)}<div class="sub">${sub(r)}</div></td><td class="hm">${a.level} / ${a.max}</td><td class="n good">+${num(r.g)}<div class="sub">${name(r.stat)}</div></td><td class="n hi">${fmt(r.c)}</td><td class="c chk">${chk(r)}</td></tr>` : `<tr><td class="hi">${esc(a.name)}</td><td class="hm">${a.level} / ${a.max}</td><td></td><td class="n">${a.level || r ? ok() : '<span class="muted">kein Angebot</span>'}</td><td></td></tr>`; }).join('')}</tbody></table>` : '<p class="soft" style="margin:0">Hier zählt zuerst das Pet.</p>')}</div>${side()}</div>`;
  },
  zettel() {
    const N = [...note.keys()].map((u) => byBuy(u)); const open = N.filter((r) => !own.has(r.u)); const sum = (l) => l.reduce((a, r) => a + (own.has(r.u) ? 0 : r.c), 0);
    const c = sum(N); const rest = budget - c; const gone = (r) => !r.x && !ROWS.some((x) => x.u === r.u);
    const gain = (r) => { const G = ROWS.filter((x) => x.u === r.u && x.stat && x.g > 0); return (G.length ? G : r.stat ? [r] : []).map((x) => `<span class="good">+${num(x.g)}</span> ${name(x.stat)}`).join('<br>') || esc(uses(r)[0] || (r.x ? r.t || r.on : '')); };
    const T = (h, l) => (l.length ? card(h, `<table class="t"><thead><tr><th class="c">Erledigt</th><th>Kaufen</th><th class="hm">Bringt</th><th class="n">Preis</th><th></th></tr></thead><tbody>${l.map((r) => `<tr ${cls(r, own.has(r.u) ? 'done' : '')}><td class="c chk"><input type="checkbox" id="n-${esc(r.id)}" data-own="${esc(r.u)}" ${own.has(r.u) ? 'checked' : ''} aria-label="${esc(r.buy)} erledigt"></td><td>${link(r, r.buy)}<div class="sub">${gone(r) && !own.has(r.u) ? 'Wird nicht mehr vorgeschlagen. Wenn du es schon hast, abhaken.' : `Danach: ${esc(r.a ? r.steps[1] : r.steps.at(-1))}`}</div></td><td class="hm">${gain(r)}</td><td class="n hi">${fmt(r.c)}</td><td class="n"><button type="button" class="btn ghost small" data-rm="${esc(r.u)}">Entfernen</button></td></tr>`).join('')}</tbody></table>`, `<span class="muted">noch ${fmt(sum(l))}</span>`) : '');
    return `<div class="cols wide"><div class="col" data-sc="m"><div class="stats">${[['Noch zu kaufen', open.length, `${N.length - open.length} erledigt`], ['Kosten', fmt(c), `Budget ${fmt(budget)}`], [rest < 0 ? 'Es fehlen' : 'Danach übrig', fmt(Math.abs(rest)), rest < 0 ? 'mehr als dein Budget' : 'vom Budget']].map((x) => `<div class="card stat"><div class="l">${x[0]}</div><div class="v">${x[1]}</div><div class="s">${x[2]}</div></div>`).join('')}</div>${N.length ? T('Im Bazaar', N.filter((r) => place(r) === 'bz')) + T('Im Auktionshaus', N.filter((r) => place(r) === 'ah')) + T('Craften', N.filter((r) => place(r) === 'cr')) + T('Beim NPC', N.filter((r) => place(r) === 'npc')) + `<div class="acts"><button type="button" class="btn ghost small" data-copy="${esc(open.map((r) => `${r.buy}, ${fmt(r.c)}`).join('\n'))}"><span>Liste kopieren</span></button>${N.length > open.length ? '<button type="button" class="btn ghost small" data-clr>Erledigte entfernen</button>' : ''}</div>` : '<div class="card empty">Noch leer. Setz bei einem Upgrade den Haken unter „Merken“.</div>'}</div>${side()}</div>`;
  },
};
const CUR = { MITHRIL: 'Mithril Powder', GEMSTONE: 'Gemstone Powder', GLACITE: 'Glacite Powder', FOREST_WHISPERS: 'Forest Whispers', DESERT_WHISPERS: 'Desert Whispers' };
const ISLE = { dynamic: 'Private Island', hub: 'Hub', mining_1: 'Gold Mine', mining_2: 'Deep Caverns', mining_3: 'Dwarven Mines', crystal_hollows: 'Crystal Hollows', mineshaft: 'Glacite Tunnels', combat_1: "Spider's Den", combat_3: 'The End', crimson_isle: 'Crimson Isle', farming_1: 'The Farming Islands', foraging_1: 'The Park', foraging_2: 'Galatea', garden: 'Garden', winter: "Jerry's Workshop", dungeon_hub: 'Dungeon Hub', rift: 'The Rift', fishing_1: 'Backwater Bayou' };
const A = makeAreas({ esc, num, fmt, card, TAG, statName: (s) => plan.stats[s]?.name || s, currency: (c) => CUR[c] || c, short: (c) => (CUR[c] || c).replace(' Whispers', ''),
  extra: (r) => { const x = { ...r, x: 1 }; EXTRA.set(x.u, x); if (note.has(x.u)) note.set(x.u, x); return x; }, noted: (u) => note.has(u), chkU: (r) => chk(r),
  skills: () => SK, neediest: () => { const s = [...SK].sort(ORD.need[1]).find((x) => step(x)); return s && { skill: s, step: step(s) }; }, place: (p) => ISLE[p] || p,
  notedKeys: () => [...note.keys()], state: () => ({ data, budget, items, itemsError, info, rate, ziel }) });
const attrDone = (a) => { const r = byId(a.row); return a.level >= 5 || Boolean(r && own.has(r.u)); };
/** What one loadout still needs: a pet when none of the listed ones is owned, and attributes below level V. */
function lod(L) {
  const has = (p) => p.have || (byId(p.row) && own.has(byId(p.row).u));
  const pet = L.pets.find(has) || L.pets[0]; const petOk = Boolean(has(pet));
  const miss = [...(petOk ? [] : [{ name: pet.name, row: byId(pet.row) }]), ...L.attrs.filter((a) => !attrDone(a)).map((a) => ({ name: a.name, row: byId(a.row) }))];
  const missRows = miss.map((m) => m.row).filter(Boolean);
  return { L, pet, petOk, miss, missRows, n: 1 + L.attrs.length, sum: missRows.reduce((a, r) => a + r.c, 0) };
}

const NAV = { home: 'Übersicht', skills: 'Skills', perks: 'Perks', shards: 'Shards', items: 'Items', loadouts: 'Loadouts', zettel: 'Merkzettel' };
function draw() {
  const f = document.activeElement?.id; const caret = document.activeElement?.dataset.uiq ? document.activeElement.selectionStart : null; const y = scrollY; const sc = {}; $$('[data-sc]').forEach((e) => { sc[e.dataset.sc] = e.scrollTop; });
  const open = [...note.keys()].filter((u) => !own.has(u));
  $('#nav').innerHTML = Object.keys(NAV).map((k, i) => `<a href="#${k}" id="v-${k}" data-v="${k}" title="Taste ${i + 1}" class="${k === view ? 'active' : ''}" ${k === view ? 'aria-current="page"' : ''}>${NAV[k]}${k === 'zettel' && open.length ? `<span class="count">${open.length}</span>` : ''}</a>`).join('');
  $('#who').textContent = data ? `${data.summary.name}${data.summary.profileName ? `, ${data.summary.profileName}` : ''}` : 'Spieler wählen';
  drawNotes();
  if (!plan) {
    $('#kp').innerHTML = ''; $('#bi').value = fmt(budget);
    $('#view').innerHTML = loading
      ? '<div class="card center"><h2 class="big">Lade dein Profil …</h2><p style="margin:0">Beim ersten Start werden die Item-Daten geladen, das dauert etwas länger.</p></div>'
      : `<div class="card center"><h2 class="big">${error ? 'Das Profil konnte nicht geladen werden' : 'Wen soll ich laden?'}</h2><p>${esc(error) || (status?.config?.canLoadPlayers ? 'Gib deinen Minecraft-Namen ein.' : 'Trag zuerst deinen Hypixel-Key ein. Oder schau dir die App mit Beispieldaten an.')}</p><div class="acts"><button type="button" class="btn" data-settings>Einstellungen</button><button type="button" class="btn ghost" data-demo>Beispiel ansehen</button></div></div>`;
    return;
  }
  $('#kp').innerHTML = `<div class="kv">Gemerkt<b>${fmt(open.reduce((a, u) => a + byBuy(u).c, 0))}</b></div>`;
  $('#bi').value = fmt(budget); $('#rg').value = Math.log10(Math.max(1, budget));
  $('#view').innerHTML = V[view]();
  $$('[data-sc]').forEach((e) => { e.scrollTop = sc[e.dataset.sc] || 0; }); scrollTo(0, y);
  if (f) document.getElementById(f)?.focus({ preventScroll: true });
  if (caret != null) document.activeElement.setSelectionRange?.(caret, caret);
}
const redraw = () => { save(); draw(); };

// ---------- notices ----------
function drawNotes() {
  const out = []; const add = (t, btn = '', bad = false) => out.push(`<div class="keynotice ${bad ? 'bad' : ''}"><div class="msg">${t}</div>${btn}</div>`);
  const k = status?.config?.keyStatus; const dash = '<button type="button" class="btn small" data-settings>Key eintragen</button>';
  const site = k ? `<a href="${esc(k.dashboardUrl)}" target="_blank" rel="noopener">Hypixel-Dashboard</a>` : '';
  if (k?.state === 'rejected') add(`Hypixel nimmt deinen Key nicht mehr an. Erstell im ${site} einen neuen.`, dash, true);
  else if (k?.state === 'expired') add(`Dein Hypixel-Key ist wahrscheinlich abgelaufen. Erstell im ${site} einen neuen.`, dash, true);
  else if (k?.state === 'soon' && localStorage.getItem('keyNoticeHidden') !== k.savedAt) add(`Dein Hypixel-Key läuft in etwa ${Math.max(1, Math.round(k.hoursLeft))} Stunden ab. Neuen gibt es im ${site}.`, `${dash}<button type="button" class="linkbtn" data-hidekey>Ausblenden</button>`);
  if (error && plan) add(esc(error), '', true);
  if (plan) {
    const s = data.summary;
    if (s.source === 'skycrypt') add('Daten von <a href="https://sky.shiiyu.moe" target="_blank" rel="noopener">SkyCrypt</a>. Dort fehlen Attribute, Gemstones und Enchants, deshalb können Vorschläge dabei sein, die du schon hast.');
    else if (!plan.known.inventory) add('Dein Inventar ist über die API nicht sichtbar. Schalte im Spiel unter SkyBlock Menu, Settings, API Settings alles frei.');
    else if (!plan.known.attributes) add('Deine Attribute sind in den Daten nicht enthalten. Sie zählen hier als Stufe 0.');
    if (data.priceWarnings?.length) add('Es fehlen gerade Preise. Manche Upgrades werden deshalb nicht angezeigt.', '<button type="button" class="btn small" data-reload>Neu laden</button>');
  }
  $('#notes').innerHTML = out.join('');
}

// ---------- loading ----------
async function load(player, profile = '') {
  const seq = ++loadSeq; const same = data && data.summary.name.toLowerCase() === player.toLowerCase() && !profile;
  loading = true; error = ''; if (!same) { plan = null; data = null; } draw(); $('#foot').textContent = 'Lade …';
  try {
    const d = await api(`/api/player?${new URLSearchParams({ name: player, profile })}`);
    if (seq !== loadSeq) return;
    data = d; plan = d.skillplan; ROWS = plan.rows; SK = plan.skills; LO = plan.loadouts;
    localStorage.setItem('lastName', player);
    const m = store.get(profileKey(), {});
    own = new Set(m.own || []); note = new Map((m.note || []).map((r) => [r.u, r])); fix = m.v === 2 ? m.fix || {} : {}; rate = m.rate || {};
    EXTRA.clear(); items = null; info = null; A.refreshNoted(); if ([...note.keys()].some((u) => u.startsWith('item-'))) loadItems();
    for (const [u] of note) { const r = ROWS.find((x) => x.u === u); if (r) note.set(u, r); }
    budgetSet = Boolean(m.budget); budget = m.budget || Math.max(1e5, Math.floor((d.summary.purse || 0) + (d.summary.bank || 0)));
    if (!S(sk) && !AREA2[sk]) { sk = order()[0].id; st = S(sk).stats[0]; }
    lo = Math.min(lo, LO.length - 1);
    if (!byId(sel)) sel = st ? rows(st)[0]?.id : null; if (view === 'items') loadItems();
  } catch (e) { if (seq !== loadSeq) return; error = e.message; }
  loading = false; await refreshStatus();
  $('#foot').innerHTML = data ? `${data.summary.demo ? 'Beispielprofil' : `Stand ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`} <button type="button" data-reload>Neu laden</button>` : '';
}
async function refreshStatus() { status = await api('/api/status').catch(() => status); draw(); }
const reload = () => { const n = data?.summary.demo ? 'demo' : data?.summary.name || localStorage.getItem('lastName'); if (n && !loading) load(n); };

// ---------- settings ----------
function openSettings() {
  const c = status?.config || {}; const profs = data && !data.summary.demo ? data.profiles || [] : [];
  const saved = (has, hint) => (has ? `<span class="tag ok">gespeichert ${esc(hint)}</span>` : '<span class="tag lock">fehlt</span>');
  $('#set').innerHTML = `<form class="card set" id="sf"><h2 class="big">Einstellungen</h2>
  <div class="two"><label>Minecraft-Name<input class="fld" id="f-n" autocomplete="off" spellcheck="false" value="${esc(data?.summary.demo ? c.username : data?.summary.name || localStorage.getItem('lastName') || c.username || '')}"></label>
  <label>Profil<select id="f-p"><option value="">Gerade aktives</option>${profs.map((p) => `<option ${p.name === c.profile ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div>
  <hr><label><span>Hypixel-Key ${saved(c.hasApiKey, c.apiKeyHint)}</span><input class="fld" id="f-k" type="password" autocomplete="off" placeholder="${c.hasApiKey ? 'Neuen Key einfügen, um ihn zu ersetzen' : 'Key einfügen'}"></label>
  <label>Art des Keys<select id="f-t"><option value="72" ${c.apiKeyTtlHours ? 'selected' : ''}>Development Key, läuft nach 3 Tagen ab</option><option value="0" ${c.apiKeyTtlHours ? '' : 'selected'}>Personal Key, läuft nicht ab</option></select></label>
  <label><span>SkyCrypt-Key ${saved(c.hasSkycryptKey, c.skycryptKeyHint)}</span><input class="fld" id="f-s" type="password" autocomplete="off" placeholder="Wird nur benutzt, wenn Hypixel nicht geht"></label>
  <p>Keys gibt es bei <a href="https://developer.hypixel.net/dashboard" target="_blank" rel="noopener">Hypixel</a> und <a href="https://sky.shiiyu.moe/dashboard/developer" target="_blank" rel="noopener">SkyCrypt</a>. Sie bleiben auf diesem Rechner.</p>
  <div class="acts"><button type="submit" class="btn">Speichern und laden</button><button type="button" class="btn ghost" data-demo>Beispiel ansehen</button><button type="button" class="btn ghost" data-x>Schließen</button></div>
  <hr><div class="acts"><button type="button" class="btn ghost small" id="f-r">Item-Daten und Preise neu laden</button>${budgetSet ? '<button type="button" class="btn ghost small" data-purse>Budget wieder aus dem Geldbeutel</button>' : ''}<a class="btn ghost small" href="/classic.html#plan">Alte Ansichten öffnen</a></div>
  <p>Item-Daten: ${status?.neu ? `${num(status.neu.items)} Items geladen` : status?.neuLoading ? 'werden geladen' : esc(status?.neuError || 'noch nicht geladen')}. Diese App gehört nicht zu Hypixel oder SkyCrypt.</p></form>`;
  $('#sf').onsubmit = async (e) => {
    e.preventDefault(); const n = $('#f-n').value.trim(); const p = $('#f-p').value;
    const body = { username: n.toLowerCase() === 'demo' ? c.username || '' : n, profile: data && n.toLowerCase() === data.summary.name.toLowerCase() ? p : '', apiKeyTtlHours: Number($('#f-t').value) };
    if ($('#f-k').value.trim()) body.apiKey = $('#f-k').value.trim();
    if ($('#f-s').value.trim()) body.skycryptKey = $('#f-s').value.trim();
    try { await api('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch (err) { error = err.message; }
    $('#set').close(); if (n) load(n, body.profile); else refreshStatus();
  };
  $('#f-r').onclick = async (e) => { e.target.textContent = 'Lade neu …'; e.target.disabled = true; try { await api('/api/refresh', { method: 'POST' }); } catch (err) { error = err.message; } $('#set').close(); reload(); };
  $('#set').showModal();
}

// ---------- all items ----------
async function loadItems() {
  if (items || itemsBusy || !data) return; itemsBusy = true; itemsError = ''; const seq = loadSeq;
  try { const d = await api(`/api/items${data.summary.demo ? '?demo=1' : ''}`); if (seq === loadSeq) { items = d.items || d; A.refreshNoted(); } } catch (e) { itemsError = e.message; }
  itemsBusy = false; if (seq !== loadSeq) loadItems(); else redraw();
}
async function loadInfo(id) {
  try { const d = await api(`/api/item?id=${encodeURIComponent(id)}${data.summary.demo ? '&demo=1' : ''}`); if (ui.item !== id) return; info = { ...d, id }; draw(); if (small() && $('#dl').open) sideDialog(); } catch { /* the prices from the list stay visible */ }
}

// ---------- interaction ----------
const sideDialog = () => { $('#dl').innerHTML = `<div class="card det">${$('.side3 .det')?.innerHTML || ''}<button type="button" class="btn ghost small" style="margin-top:8px" data-x>Schließen</button></div>`; if (!$('#dl').open) $('#dl').showModal(); };
function setUi(kv) {
  const i = kv.indexOf('='); const k = kv.slice(0, i); const v = kv.slice(i + 1);
  ui[k] = typeof ui[k] === 'number' ? +v : v;
  if (k === 'tree') ui.perk = null; if (k === 'itC') ui.itN = 80;
  draw(); if (k === 'item') { info = null; loadInfo(v); }
  if (['perk', 'shard', 'item'].includes(k)) { const r = $('[data-sc=r]'); if (r) r.scrollTop = 0; if (small()) sideDialog(); }
  if (k === 'tree' || k === 'itC') { top0(); narrowTo('#det'); }
}
const small = () => innerWidth <= 1180;
const top0 = () => $$('[data-sc=m],[data-sc=r]').forEach((e) => { e.scrollTop = 0; });
const narrowTo = (s) => { if (innerWidth <= 760) $(s)?.scrollIntoView(); };
function show(id) {
  sel = id; draw();
  if (small()) { $('#dl').innerHTML = `<div class="card det">${detail(id)}<button type="button" class="btn ghost small" style="margin-top:8px" data-x>Schließen</button></div>`; if (!$('#dl').open) $('#dl').showModal(); }
}
const pick = (x) => { sk = x; if (AREA2[x]) { st = null; sel = null; return; } [st] = S(x).stats; sel = st && rows(st)[0]?.id; };
const toLo = (i) => { lo = i; const D = lod(LO[i]); sel = (D.missRows[0] || byId(D.pet.row) || byId(D.L.attrs[0]?.row))?.id; };
function go(v) {
  view = v; if (v === 'items') loadItems();
  if (v === 'skills') sel = st && rows(st)[0]?.id; else if (v === 'loadouts') toLo(lo); else if (v === 'zettel') { const u = [...note.keys()].find((x) => !own.has(x)) || [...note.keys()][0]; sel = u && byBuy(u).id; }
  draw(); top0(); scrollTo(0, 0);
}
function find() {
  const q = $('#q').value.trim().toLowerCase(); const R = $('#res');
  if (q.length < 2 || !plan) { R.hidden = true; return; }
  const has = (...t) => t.some((x) => x.toLowerCase().includes(q));
  const h = [...[['dung', 'Dungeons'], ['mp', 'Magical Power']].filter((x) => has(x[1])).map((x) => [`sk:${x[0]}`, x[1], 'Skills']), ...SK.filter((s) => s.name.toLowerCase().includes(q)).map((s) => [`sk:${s.id}`, s.name, 'Skill']),
    ...SK.flatMap((s) => s.stats.filter((k) => name(k).toLowerCase().includes(q)).map((k) => [`st:${s.id}:${k}`, name(k), s.name])),
    ...ROWS.filter((r) => `${r.n} ${r.on} ${r.buy}`.toLowerCase().includes(q)).map((r) => [`up:${r.id}`, r.n, `${r.stat ? `+${num(r.g)} ${name(r.stat)}, ` : ''}${fmt(r.c)}`]).slice(0, 8),
    ...data.trees.flatMap((t, i) => t.perks.filter((p) => has(p.name)).map((p) => [`perk:${i}:${p.key}`, p.name, `${t.short}, ${p.level} / ${p.max}`])).slice(0, 4),
    ...data.shards.list.filter((s) => has(s.name, s.shard)).map((s) => [`sh:${s.key}`, s.name, `${s.shard} Shard, ${s.level} / ${s.max}`]).slice(0, 5)].slice(0, 18);
  h.push([`iq:${q}`, `„${$('#q').value.trim()}“ in allen Items suchen`, 'Items']);
  R.innerHTML = h.map((x) => `<button type="button" data-hit="${esc(x[0])}">${esc(x[1])}<small>${x[2]}</small></button>`).join('');
  R.hidden = false;
}
function hit(x) {
  const [t, a, b] = x.split(':'); $('#q').value = ''; $('#res').hidden = true; $('#q').blur();
  const rest = x.slice(t.length + 1);
  if (t === 'nav') { go(a); return; }
  if (t === 'tree') { ui.tree = +a; ui.perk = null; go('perks'); return; }
  if (t === 'perk') { ui.tree = +a; ui.perk = b; go('perks'); if (small()) sideDialog(); return; }
  if (t === 'sh') { ui.shard = a; ui.shF = 'all'; ui.shR = ''; ui.shQ = data.shards.list.find((s) => s.key === a).name; go('shards'); if (small()) sideDialog(); return; }
  if (t === 'iq' || t === 'it') { ui.itC = ''; ui.itF = t === 'it' ? 'all' : ui.itF; ui.itQ = t === 'it' ? data.accessories.buyAll.find((y) => y.id === rest)?.name || rest : rest; go('items'); if (t === 'it') setUi(`item=${rest}`); return; }
  if (t !== 'up') { view = 'skills'; pick(a); if (b) { st = b; sel = rows(b)[0]?.id; } draw(); top0(); return; }
  const r = byId(a);
  if (r.stat) { view = 'skills'; sk = SK.find((s) => s.stats.includes(r.stat)).id; st = r.stat; wo = ''; } else { view = 'loadouts'; lo = Math.max(0, LO.findIndex((L) => L.pets.some((p) => p.row === a))); }
  draw(); top0(); show(a); $$('[data-row]').find((e) => e.dataset.row === a)?.scrollIntoView({ block: 'nearest' });
}
async function copy(b, t) {
  const s = b.querySelector('span') || b; const o = s.textContent; let ok = true;
  try { await navigator.clipboard.writeText(t); } catch { const a = document.createElement('textarea'); a.value = t; (b.closest('dialog') || document.body).append(a); a.select(); ok = document.execCommand('copy'); a.remove(); }
  s.textContent = ok ? 'Kopiert' : 'Ging nicht'; setTimeout(() => { s.textContent = o; }, 1200);
}
$('#rg').oninput = (e) => { budget = Math.round(10 ** +e.target.value / 1e4) * 1e4; budgetSet = true; if (plan) redraw(); };
$('#q').oninput = find;
document.addEventListener('click', (e) => {
  if (!e.target.closest('.find')) $('#res').hidden = true;
  if (e.target.tagName === 'DIALOG') { e.target.close(); return; }
  const b = e.target.closest('button,a');
  if (!b) { if (e.target.closest('input,select,label')) return; const t = e.target.closest('[data-row],[data-ui]'); if (t) t.dataset.ui ? setUi(t.dataset.ui) : show(t.dataset.row); return; }
  const d = b.dataset; const close = () => $('#dl').open && $('#dl').close();
  if (d.hit) hit(d.hit); else if (d.ui) setUi(d.ui); else if (d.how) show(d.how); else if ('x' in d) b.closest('dialog').close(); else if (d.copy) copy(b, d.copy);
  else if (d.v) { e.preventDefault(); if (plan) go(d.v); } else if ('settings' in d) openSettings(); else if ('reload' in d) reload();
  else if ('demo' in d) { $('#set').close(); sk = null; load('demo'); } else if ('hidekey' in d) { localStorage.setItem('keyNoticeHidden', status.config.keyStatus.savedAt); draw(); }
  else if ('purse' in d) { budgetSet = false; budget = Math.max(1e5, Math.floor((data.summary.purse || 0) + (data.summary.bank || 0))); $('#set').close(); redraw(); }
  else if (d.sk) { pick(d.sk); draw(); top0(); narrowTo('#det'); } else if (d.lz) { toLo(+d.lz); draw(); top0(); narrowTo('[data-sc=m]'); }
  else if (d.st) { st = d.st; sel = rows(st)[0]?.id; draw(); } else if (d.lo) { view = 'loadouts'; toLo(LO.findIndex((L) => L.skill === d.lo)); draw(); top0(); }
  else if (d.mode) { mode = d.mode; draw(); } else if (d.sort) { sort = d.sort; draw(); }
  else if (d.mk) { tog(d.mk); close(); redraw(); } else if (d.done) { own.has(d.done) ? own.delete(d.done) : own.add(d.done); close(); redraw(); }
  else if (d.all) { d.all.split('|').forEach((u) => note.has(u) || tog(u)); redraw(); } else if (d.rm) { note.delete(d.rm); redraw(); }
  else if ('clr' in d) { [...note.keys()].forEach((u) => own.has(u) && note.delete(u)); redraw(); }
});
document.addEventListener('change', (e) => {
  const t = e.target; const d = t.dataset;
  if (d.own) own.has(d.own) ? own.delete(d.own) : own.add(d.own); else if (d.note) tog(d.note);
  else if (t.id === 'bi') { const v = parse(t.value); if (v > 0) { budget = v; budgetSet = true; } } else if (t.id === 'go') goal[st] = +t.value || 0;
  else if (t.id === 'fx') { const v = parseFloat(t.value.replace(/\./g, '').replace(',', '.')); if (Number.isFinite(v)) fix[st] = Math.round((v - (now(st) - (fix[st] || 0))) * 100) / 100; }
  else if (d.uisel) { ui[d.uisel] = t.value; $$('[data-sc=m]').forEach((x) => { x.scrollTop = 0; }); }
  else if (t.id === 'wo') wo = t.value; else if (t.id === 'ord') ord = t.value; else if (t.id === 'zi') ziel[sk] = +t.value || 0; else if (t.id === 'ra') rate[sk] = parse(t.value) || undefined; else return;
  if (plan) redraw();
});
let typed = 0;
document.addEventListener('input', (e) => {
  const k = e.target.dataset.uiq; if (!k) return; ui[k] = e.target.value; if (k === 'itQ') ui.itN = 80; else ui.shN = 80;
  clearTimeout(typed); typed = setTimeout(() => { if (plan) { draw(); const m = $('[data-sc=m]'); if (m) m.scrollTop = 0; } }, 90);
});
document.addEventListener('keydown', (e) => {
  const t = e.target; const k = e.key;
  if (t.id === 'q') {
    if (k === 'Enter') $('[data-hit]')?.click(); else if (k === 'Escape') { t.value = ''; $('#res').hidden = true; t.blur(); } else if (k === 'ArrowDown') { e.preventDefault(); $('[data-hit]')?.focus(); }
    return;
  }
  const typing = /SELECT|TEXTAREA/.test(t.tagName) || (t.tagName === 'INPUT' && t.type !== 'checkbox');
  if (typing || e.ctrlKey || e.metaKey || e.altKey || $('#dl').open || $('#set').open || !plan) return;
  if (Object.keys(NAV)[k - 1]) go(Object.keys(NAV)[k - 1]); else if (k === '/') { e.preventDefault(); $('#q').focus(); } else if (k === 'r') reload();
  else if (k === 'm' && ['perks', 'shards', 'items'].includes(view)) $('.side3 [data-mk]')?.click();
  else if (k === 'm') { const r = byId(sel) || [...note.values()].find((x) => x.id === sel); if (r) { tog(r.u); redraw(); } }
  else if (k === 'ArrowDown' || k === 'ArrowUp') {
    const T = $$('#view tr[data-ui]');
    if (T.length) { const n = T[T.findIndex((x) => x.classList.contains('sel')) + (k === 'ArrowDown' ? 1 : -1)]; if (n) { e.preventDefault(); setUi(n.dataset.ui); $('#view tr.sel')?.scrollIntoView({ block: 'nearest' }); } return; }
    const l = $$('#view [data-row]').map((r) => r.dataset.row); const i = l.indexOf(sel) + (k === 'ArrowDown' ? 1 : -1);
    if (l[i]) { e.preventDefault(); sel = l[i]; draw(); $('#view .sel')?.scrollIntoView({ block: 'nearest' }); }
  }
});

// ---------- boot ----------
draw();
await refreshStatus();
setInterval(refreshStatus, 10 * 60_000); // the key reminder appears on time even if the app stays open
const first = new URLSearchParams(location.search).get('player') || localStorage.getItem('lastName') || status?.config?.username;
if (first && (status?.config?.canLoadPlayers || first.toLowerCase() === 'demo')) load(first, first.toLowerCase() === 'demo' ? '' : status.config.profile || '');
