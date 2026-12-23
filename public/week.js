// Wochenrückblick inside the Übersicht (Heute | Woche). The first half is plain math over the daily snapshots
// (src/history.js) and also runs in the tests; makeWeek() draws the page, the picture and handles its own clicks.

import { $t, num, fmt, locale } from './i18n.js';

// ---------- math ----------
const DAY = 864e5;
const T = (date) => Date.parse(`${date}T12:00:00Z`);
const D = (t) => new Date(t).toISOString().slice(0, 10);
export const addDays = (date, n) => D(T(date) + n * DAY);
export const daysBetween = (a, b) => Math.round((T(b) - T(a)) / DAY);
export const mondayOf = (date) => addDays(date, -((new Date(T(date)).getUTCDay() + 6) % 7));
export function weekNumber(date) {
  const thu = addDays(mondayOf(date), 3); const jan4 = `${thu.slice(0, 4)}-01-04`;
  return 1 + daysBetween(mondayOf(jan4), mondayOf(thu)) / 7;
}
const same = (a, b) => Math.abs(a - b) < 0.005;

/** Values in the comparison table. `rank`: goes up rarely, so every step counts as a jump. */
export const VALUES = [
  { k: 'sbXp', n: 'SkyBlock-XP' }, { k: 'coins', n: 'Coins', big: 1 }, { k: 'mp', n: 'Magical Power', go: 'sk:mp' }, { k: 'skillAvg', n: 'Skill-Schnitt', go: 'nav:skills' },
  { k: 'catacombs', n: 'Catacombs', rank: 'Level', go: 'sk:dung', max: 50 }, { k: 'hotmTier', n: 'Heart of the Mountain', rank: 'Tier', go: 'tree:0', max: 10 },
  { k: 'hotfTier', n: 'Heart of the Forest', rank: 'Tier', go: 'tree:1' }, { k: 'perkLevels', n: 'Perk-Level', go: 'nav:perks' }, { k: 'shardLevels', n: 'Attribut-Stufen', go: 'nav:shards' },
  { k: 'bestiaryTiers', n: 'Bestiary-Stufen' }, { k: 'petScore', n: 'Pet Score' }, { k: 'gardenLevel', n: 'Garden', rank: 'Level', max: 15 }];

/** First and last snapshot that bound one week. The base is the last one before Monday, or the first one inside the week. */
export function bounds(snaps, mon) {
  const sun = addDays(mon, 6); const inside = snaps.filter((s) => s.date >= mon && s.date <= sun); const before = snaps.filter((s) => s.date < mon).at(-1);
  // a base from more than a week earlier would credit this week with progress from several others
  const base = before && daysBetween(before.date, mon) <= 7 ? before : inside[0]; const last = inside.at(-1);
  return base && last && base !== last ? { mon, sun, base, last, inside, days: daysBetween(base.date, last.date) } : null;
}
const get = (s, k) => (k.startsWith('skill:') ? s.skills?.[k.slice(6)] : s[k]) ?? null;
const gain = (b, k) => { const x = b && get(b.base, k); const y = b && get(b.last, k); return x == null || y == null ? null : y - x; };

/** Mondays of all weeks that can be shown, oldest first. The running week only counts while no finished one exists. */
export function weeksOf(snaps, today) {
  const all = [...new Set(snaps.map((s) => mondayOf(s.date)))].filter((m) => bounds(snaps, m)); const cur = mondayOf(today);
  const done = all.filter((m) => m < cur); return done.length ? done : all.filter((m) => m === cur);
}

/** Everything the page shows for the week starting on Monday `mon`. skills: [{ id, name, max }] */
export function weekReport(snaps, mon, { goalXp = 20000, goalDays: targetDays = 30, today = '9999-12-31', skills = [], maxOf = {} } = {}) {
  const W = bounds(snaps, mon); if (!W) return null; const P = bounds(snaps, addDays(mon, -7));
  const defs = [...VALUES, ...skills.map((s) => ({ k: `skill:${s.id}`, n: s.name, rank: 'Level', go: `sk:${s.id}`, max: s.max, skill: 1 }))].map((d) => ({ ...d, max: maxOf[d.k] ?? d.max }));
  const rows = defs.map((d) => {
    const g = gain(W, d.k); let still = 0;
    for (let m = mon; ; m = addDays(m, -7)) { const x = gain(bounds(snaps, m), d.k); if (x == null || !same(x, 0)) break; still++; }
    return { ...d, from: get(W.base, d.k), to: get(W.last, d.k), g, p: gain(P, d.k), still };
  });
  const xp = rows[0]; const pace = xp.g / W.days; const left = Math.max(0, goalXp - W.last.sbXp);
  const arrive = (perDay, l = left, from = W.last.date) => (l <= 0 || !(perDay > 0) || l / perDay > 36500 ? null : addDays(from, Math.ceil(l / perDay - 1e-9)));
  const prevPace = P && xp.p != null ? xp.p / P.days : null;
  const goal = arrive(pace); const before = prevPace == null ? null : arrive(prevPace, Math.max(0, goalXp - P.last.sbXp), P.last.date);

  const known = rows.filter((r) => r.g != null); const hasSkills = known.some((r) => r.skill);
  const ups = known.filter((r) => r.rank && r.g > 0).sort((a, b) => b.g - a.g);
  const grow = known.filter((r) => !r.rank && r.k !== 'sbXp' && !(hasSkills && r.k === 'skillAvg') && r.g > 0.005);
  const fast = grow.filter((r) => r.p > 0.005 && r.g / r.p > 1.05).sort((a, b) => b.g / b.p - a.g / a.p);
  const other = grow.filter((r) => !fast.includes(r)).sort((a, b) => b.g / Math.max(1, b.from) - a.g / Math.max(1, a.from));

  // Focus: what stood still longest (only one single skill, the lowest), then what slowed down most
  const stuck = known.filter((r) => r.rank && r.still && !(r.max && r.to >= r.max)).sort((a, b) => b.still - a.still || (a.skill ? 1 : 0) - (b.skill ? 1 : 0) || a.to / (a.max || 100) - b.to / (b.max || 100));
  const oneSkill = stuck.find((r) => r.skill); const slow = known.filter((r) => !r.rank && r.k !== 'sbXp' && r.k !== 'coins' && r.p > 0.005 && r.g < r.p * 0.95).sort((a, b) => a.g / a.p - b.g / b.p);
  const focus = [...stuck.filter((r) => !r.skill || r === oneSkill), ...slow].slice(0, 3);

  return { mon, sun: W.sun, kw: weekNumber(mon), running: W.sun >= today, W, P, rows: rows.filter((r) => !r.skill), pace, prevPace, left, arrive, goal, goalXp, targetDays,
    sooner: goal && before ? daysBetween(goal, before) : null, pct: xp.p > 0 ? Math.round((xp.g / xp.p - 1) * 100) : null, lv: Math.floor(W.last.sbXp / 100), lv0: Math.floor(W.base.sbXp / 100),
    jumps: [...ups, ...fast, ...other], focus };
}

/** Line of one value over the week: x in day columns (0 to 7), v = gain since the base. */
export function line(b, k) {
  const v0 = b && get(b.base, k); if (v0 == null) return [];
  const col = (date) => daysBetween(b.mon, date); const at = (s) => ({ day: col(s.date), x: Math.max(0, col(s.date) + 0.5), v: get(s, k) - v0, date: s.date });
  return [at(b.base), ...b.inside.filter((s) => s !== b.base && get(s, k) != null).map(at)];
}

// ---------- page ----------
const dates = (o) => new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', ...o });
const day = (d, year) => dates({ day: 'numeric', month: 'long', ...(year && { year: 'numeric' }) }).format(T(d));
const weekday = (d, weekday = 'short') => dates({ weekday }).format(T(d));
const range = (r) => dates({ day: 'numeric', month: 'long', year: 'numeric' }).formatRange(T(r.mon), T(r.sun));
const kw = (n) => $t`KW ${n}`;
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const COLS = [0, 1, 2, 3, 4, 5, 6];
const LINES = [['sbXp', 'SkyBlock-XP'], ['coins', 'Coins'], ['mp', 'Magical Power']];

export function makeWeek({ esc, card, state, ui, profileKey, redraw, save }) {
  let tempo = null; let shown = null; // tempo: XP a day picked with the slider, null = this week's own pace
  const val = (r, v) => (r.big ? fmt(v) : num(Math.round(v * 100) / 100));
  const sg = (r, v) => (v == null ? '–' : same(v, 0) ? '0' : `${v > 0 ? '+' : '−'}${val(r, Math.abs(v))}`);
  const color = (v) => (v == null || same(v, 0) ? 'muted' : v > 0 ? 'good' : 'bad');
  const snaps = () => state().data.history?.snapshots || [];
  const opts = () => { const d = state().data; return { goalXp: goalLevel() * 100, today: localToday(), skills: d.skillplan.skills.map((s) => ({ id: s.id, name: s.name, max: s.max })), maxOf: { hotmTier: d.trees[0]?.maxTier, hotfTier: d.trees[1]?.maxTier } }; };
  const goalKey = () => `week-goal:${profileKey()}`;
  const maxLevel = () => state().data.history?.maxLevel || 626;
  /** Level the pace is measured against: typed in by the player, otherwise the next full hundred. */
  function goalLevel() { const lv = Math.floor((snaps().at(-1)?.sbXp || 0) / 100); const own = +localStorage.getItem(goalKey()); return own > lv ? Math.min(own, maxLevel()) : Math.min(maxLevel(), (Math.floor(lv / 100) + 1) * 100); }
  const report = (mon) => weekReport(snaps(), mon, opts());
  const weeks = () => weeksOf(snaps(), localToday()).slice(-4);
  const focusKey = () => `week-focus:${profileKey()}`;
  const picked = () => { try { return JSON.parse(localStorage.getItem(focusKey())) || {}; } catch { return {}; } };
  const focusOf = (r) => { const p = picked(); return r.running ? null : (p.mon === r.mon && r.focus.find((f) => f.k === p.k)) || r.focus[0] || null; };
  const rank = (r) => (r.rank === 'Tier' ? $t`Tier ${num(r.to)}` : $t`Level ${num(r.to)}`); const name = (r) => (r.skill ? r.n : $t(r.n));
  const why = (f) => (f.rank && f.still ? (f.still > 1 ? $t`Steht seit ${f.still} Wochen auf ${rank(f)}` : $t`Diese Woche unverändert auf ${rank(f)}`) : $t`Langsamer: ${sg(f, f.g)} statt ${sg(f, f.p)}`);
  const jumpText = (j) => (j.rank ? $t`jetzt ${rank(j)}` : j.p > 0.005 && j.g / j.p > 1.05 ? $t`${(j.g / j.p).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}-mal so viel wie zuvor` : $t`jetzt ${val(j, j.to)}`);
  const seg = (key, list, cur) => `<div class="seg two">${list.map(([v, t]) => `<button type="button" id="u-${key}-${v}" data-ui="${key}=${v}" class="${v === cur ? 'on' : ''}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;
  const tabs = () => seg('home', [['day', $t`Heute`], ['week', $t`Woche`]], ui.home);

  /** Focus of the last finished week, for "Als Nächstes" on the Übersicht. Gone once that advice is older than a week. */
  function currentFocus() {
    const mon = addDays(mondayOf(localToday()), -7); if (!weeks().includes(mon)) return null; const r = report(mon); const f = focusOf(r);
    return f && { what: $t`Fokus: ${name(f)}`, why: why(f), go: f.go || null };
  }

  function scale(r, k) {
    const now = line(r.W, k); const old = line(r.P, k); const all = [0, ...now, ...old].map((p) => p.v ?? p); const lo = Math.min(...all); const hi = Math.max(...all, lo + 1e-6);
    return { now, old, y: (v) => 0.9 - ((v - lo) / (hi - lo)) * 0.76 };
  }
  function chart(r, k) {
    const { now, old, y } = scale(r, k); const def = VALUES.find((v) => v.k === k); if (now.length < 2) return `<p class="soft" style="margin:0">${$t`Dieser Wert wurde in dieser Woche nicht gespeichert.`}</p>`;
    const X = (p) => (p.x / 7 * 100).toFixed(2); const Y = (p) => (y(p.v) * 100).toFixed(2); const path = (l) => l.map((p, i) => `${i ? 'L' : 'M'}${X(p)},${Y(p)}`).join('');
    let solid = ''; let gap = ''; now.forEach((p, i) => { if (!i) return; const a = now[i - 1]; const s = `M${X(a)},${Y(a)}L${X(p)},${Y(p)}`; if (Math.max(-1, a.day) < p.day - 1) gap += s; else solid += s; });
    const end = now.at(-1);
    const cells = COLS.map((i) => { const d = weekday(addDays(r.mon, i)); const n = now.findIndex((p, j) => j && p.day === i); const start = now[0].day === i; const p = now[n]; const dd = p && daysBetween(now[n - 1].date, p.date); const g = p && p.v - now[n - 1].v;
      return `<div><span>${d}</span><b class="${p ? (same(g, 0) ? 'muted' : g < 0 ? 'bad' : '') : 'muted'}">${p ? sg(def, g) : '–'}</b><small>${p ? (dd > 1 ? $t`in ${dd} Tagen` : '') : start ? $t`erster Stand` : addDays(r.mon, i) > localToday() ? '' : $t`kein Stand`}</small></div>`; }).join('');
    return `<div class="wk-leg"><span><i class="a"></i>${$t`Diese Woche ${sg(def, end.v)}`}</span>${old.length > 1 ? `<span><i></i>${$t`Vorwoche ${sg(def, old.at(-1).v)}`}</span>` : ''}</div>
    <div class="wk-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="${$t`${name(def)} seit Wochenbeginn: ${sg(def, end.v)}`}"><path class="z" d="M0,${(y(0) * 100).toFixed(2)}H100"/>${old.length > 1 ? `<path class="o" d="${path(old)}"/>` : ''}<path class="g" d="${gap || 'M0,0'}"/><path class="s" d="${solid || 'M0,0'}"/></svg>${now.slice(1).map((p) => `<i style="left:${X(p)}%;top:${Y(p)}%"></i>`).join('')}<b class="${end.v < 0 ? 'bad' : 'good'}" style="top:${Y(end)}%;right:${end.x > 5 ? 0 : 100 - X(end)}%">${sg(def, end.v)}</b></div>
    <div class="wk-days">${cells}</div>`;
  }
  function note(r, k) {
    const out = []; if (k === 'coins') out.push($t`Coins sind Purse und Bank. Was du ausgibst, zieht den Wert nach unten.`);
    const miss = COLS.map((i) => addDays(r.mon, i)).filter((d) => d < localToday() && d > r.W.base.date && !r.W.inside.some((s) => s.date === d)).map((d) => weekday(d, 'long'));
    if (miss.length) out.push($t`Am ${new Intl.ListFormat(locale()).format(miss)} war der Planner nicht offen. Was du da geschafft hast, zählt beim nächsten Stand mit.`);
    if (r.W.base.date >= r.mon) out.push($t`Der erste Stand ist vom ${day(r.W.base.date)}, davor fehlt der Vergleich.`);
    return out.length ? `<p class="fine">${out.join(' ')}</p>` : '';
  }
  const xpDef = VALUES[0]; const goalLv = (r) => num(Math.round(r.goalXp / 100));
  const head = (r) => (r.lv === r.lv0 ? $t`${sg(xpDef, r.rows[0].g)} XP, Level ${num(r.lv)}` : $t`${sg(xpDef, r.rows[0].g)} XP, von Level ${num(r.lv0)} auf ${num(r.lv)}`);
  const versus = (r) => (r.pct > 0 ? $t`${num(r.pct)} % mehr als in der Vorwoche` : $t`${num(-r.pct)} % weniger als in der Vorwoche`);
  function sub(r) {
    const a = r.pct == null ? '' : `${r.pct === 0 ? $t`Genauso viel wie in der Vorwoche` : versus(r)}. `;
    if (!r.left) return a + $t`Level ${goalLv(r)} hast du schon erreicht.`; if (!r.goal) return a + $t`Ohne neue XP lässt sich nicht sagen, wann du Level ${goalLv(r)} erreichst.`;
    const n = Math.abs(r.sooner || 0); const d = n === 1 ? $t`1 Tag` : $t`${num(n)} Tage`; const on = day(r.goal, true);
    return a + (!n ? $t`In diesem Tempo erreichst du Level ${goalLv(r)} am ${on}.` : r.sooner > 0 ? $t`In diesem Tempo erreichst du Level ${goalLv(r)} am ${on}, ${d} früher als mit dem Tempo der Vorwoche.` : $t`In diesem Tempo erreichst du Level ${goalLv(r)} am ${on}, ${d} später als mit dem Tempo der Vorwoche.`);
  }
  // ---------- tempo ----------
  const need = (r) => Math.ceil(r.left / r.targetDays);
  function tempoText(r) {
    const t = tempo ?? r.pace; const a = r.arrive(t);
    return `<div class="wk-date">${a ? day(a, true) : $t`Kein Datum`}</div><p class="soft">${$t`bei <b class="hi">${num(Math.round(t))} XP am Tag</b>.`}${r.running ? '' : $t` Ende nächster Woche wärst du auf Level ${num(Math.floor((r.W.last.sbXp + 7 * t) / 100))}.`}</p>`;
  }
  function presets(r) {
    const t = Math.round(tempo ?? r.pace); const P = [r.prevPace > 0 && [$t`Wie in der Vorwoche`, Math.round(r.prevPace), Math.round(r.prevPace)], [$t`Wie diese Woche`, Math.round(r.pace), ''], [$t`Level ${goalLv(r)} in ${r.targetDays} Tagen`, need(r), need(r)]].filter(Boolean);
    let hit = false;
    return P.map(([n, v, set], i) => { const on = !hit && t === v && (tempo != null || set === ''); hit ||= on; return `<button type="button" id="wk-p${i}" data-wk="tempo:${set}" aria-pressed="${on}"><span>${n}</span><span>${$t`${num(v)} am Tag`}</span></button>`; }).join('');
  }
  function tempoCard(r) {
    const title = $t`Tempo zu Level ${goalLv(r)}`; const field = `<label class="wk-goal">${$t`Ziel-Level`}<input class="fld" id="wk-goal" type="number" min="${Math.floor(snaps().at(-1).sbXp / 100) + 1}" max="${maxLevel()}" value="${goalLevel()}"></label>`;
    if (!r.left) return card(title, `<p class="soft" style="margin:0">${$t`Ziel erreicht.`}</p>`, field);
    const max = Math.max(50, Math.ceil(Math.max(need(r), r.pace, r.prevPace || 0) * 1.15));
    return card(title, `<div id="wk-tx">${tempoText(r)}</div><label class="fine" for="wk-t">${$t`XP am Tag ausprobieren`}</label><input id="wk-t" type="range" min="1" max="${max}" value="${Math.max(1, Math.round(tempo ?? r.pace))}"><div class="wk-pre" id="wk-pre">${presets(r)}</div>`, field);
  }
  const focusCard = (r) => (r.running || !r.focus.length ? '' : card($t`Fokus für nächste Woche`, `<p class="soft" style="margin:0 0 10px">${$t`Hier ging es am wenigsten voran. Such dir eins aus.`}</p><div class="wk-foc">${r.focus.map((f) => `<button type="button" id="wk-f-${esc(f.k)}" data-wk="focus:${esc(f.k)}" aria-pressed="${f === focusOf(r)}"><b>${esc(name(f))}</b><span>${why(f)}</span></button>`).join('')}</div><p class="fine">${$t`Dein Fokus steht eine Woche lang in der Übersicht ganz oben unter „Als Nächstes“ und auf dem Bild.`}</p>`));

  function page() {
    const L = weeks(); const mon = L.includes(ui.week) ? ui.week : L.at(-1); const r = mon && report(mon); shown = r || null;
    if (!r) return `<div class="dash" data-sc="m"><div class="tb wk-top">${tabs()}</div><div class="card center"><h2 class="big">${$t`Noch kein Rückblick`}</h2><p style="margin:0">${$t`Dafür braucht der Planner Stände von mindestens zwei Tagen in einer Woche. Er speichert jeden Tag einen, an dem du ihn öffnest.`} ${$t`Bisher gespeichert: ${snaps().length}`}</p></div></div>`;
    const k = ui.wkLine; const J = r.jumps.slice(0, 4);
    const row = (x) => `<tr><td><b>${name(x)}</b><div class="sub">${x.to == null ? $t`nicht gespeichert` : x.g == null ? $t`jetzt ${val(x, x.to)}` : same(x.g, 0) ? $t`steht bei ${val(x, x.to)}` : `${val(x, x.from)} → ${val(x, x.to)}`}</div></td><td class="n hi ${color(x.g)}">${sg(x, x.g)}</td><td class="n soft">${sg(x, x.p)}</td></tr>`;
    return `<div class="dash" data-sc="m"><div class="tb wk-top">${tabs()}${L.length > 1 ? seg('week', L.map((m) => [m, kw(weekNumber(m))]), mon) : ''}<span class="soft">${L.length > 1 ? '' : `${kw(r.kw)}, `}${range(r)}. ${r.running ? $t`Die Woche läuft noch, das ist der Zwischenstand.` : $t`Die laufende Woche erscheint am Montag.`}</span><button type="button" class="btn" id="wk-img" data-wk="image">${$t`Als Bild speichern`}</button></div>
    <div class="wk-cols"><div class="col"><div class="card wk-main"><div><h2 class="big">${head(r)}</h2><p class="soft">${sub(r)}</p></div><div class="card-head"><h2>${r.W.base.date >= r.mon ? $t`Zuwachs seit dem ersten Stand` : $t`Zuwachs seit Montag`}</h2>${seg('wkLine', LINES.map(([a, b]) => [a, $t(b)]), k)}</div>${chart(r, k)}${note(r, k)}</div>
      ${J.length ? card($t`Größte Sprünge`, `<div class="wk-jump">${J.map((j) => `<div><b class="good">${sg(j, j.g)}</b><div><b>${esc(name(j))}</b><small>${jumpText(j)}</small></div></div>`).join('')}</div>`) : ''}</div>
    ${card($t`Alles im Vergleich`, `<table class="t wk-t"><thead><tr><th>${$t`Wert`}</th><th class="n">${$t`Diese Woche`}</th><th class="n">${$t`Vorwoche`}</th></tr></thead><tbody>${r.rows.map(row).join('')}</tbody></table>`)}
    <div class="col">${tempoCard(r)}${focusCard(r)}</div></div></div>`;
  }

  // ---------- picture ----------
  let coins = true;
  function paint(r) {
    const c = document.createElement('canvas'); c.width = 2400; c.height = 1350; const g = c.getContext('2d'); g.scale(2, 2);
    const text = (t, x, y, size, col, weight = 400, align = 'left', max) => { g.font = `${weight} ${size}px Inter, sans-serif`; g.fillStyle = col; g.textAlign = align; g.fillText(t, x, y, max); };
    const rule = (x, y, w) => { g.fillStyle = '#2c313b'; g.fillRect(x, y, w, 1); }; const green = '#6ee7a0'; const soft = '#a3abba';
    g.fillStyle = '#171a21'; g.fillRect(0, 0, 1200, 675);
    text($t`Meine SkyBlock-Woche`, 52, 64, 18, '#e6e8ee', 600); text(`${kw(r.kw)}, ${range(r)}`, 1148, 64, 18, soft, 400, 'right');
    text(`${sg(xpDef, r.rows[0].g)} XP`, 48, 165, 84, green, 700);
    text(`${r.lv === r.lv0 ? $t`Level ${num(r.lv)}` : $t`Level ${num(r.lv0)} auf ${num(r.lv)}`}${r.pct ? `, ${versus(r)}` : ''}`, 52, 216, 24, '#f4f5f8', 400, 'left', 690);
    const { now, old, y } = scale(r, 'sbXp'); const X = (p) => 52 + p.x / 7 * 690; const Y = (p) => 300 + y(p.v) * 270;
    g.fillStyle = '#3ddc84'; g.fillRect(52, 280, 18, 3); const a = $t`Diese Woche ${sg(xpDef, now.at(-1).v)}`; text(a, 78, 287, 17, soft); const w = g.measureText(a).width;
    if (old.length > 1) { g.fillStyle = '#7f889a'; g.fillRect(102 + w, 281, 18, 2); text($t`Vorwoche ${sg(xpDef, old.at(-1).v)}`, 128 + w, 287, 17, soft); }
    rule(52, 300 + y(0) * 270, 690); g.lineJoin = 'round';
    const stroke = (p, q, col, width, dash = []) => { g.strokeStyle = col; g.lineWidth = width; g.setLineDash(dash); g.beginPath(); g.moveTo(X(p), Y(p)); g.lineTo(X(q), Y(q)); g.stroke(); g.setLineDash([]); };
    old.forEach((p, i) => i && stroke(old[i - 1], p, '#7f889a', 2));
    now.forEach((p, i) => i && stroke(now[i - 1], p, '#3ddc84', Math.max(-1, now[i - 1].day) < p.day - 1 ? 2 : 3, Math.max(-1, now[i - 1].day) < p.day - 1 ? [4, 5] : []));
    now.slice(1).forEach((p) => { g.beginPath(); g.arc(X(p), Y(p), 7, 0, 7); g.fillStyle = '#171a21'; g.fill(); g.beginPath(); g.arc(X(p), Y(p), 5, 0, 7); g.fillStyle = '#3ddc84'; g.fill(); });
    rule(52, 578, 690); COLS.forEach((i) => text(weekday(addDays(r.mon, i)), 52 + (i + 0.5) / 7 * 690, 604, 16, soft, 400, 'center'));
    const list = [...(coins && r.rows[1].g != null ? [r.rows[1]] : []), ...r.jumps.filter((j) => j.k !== 'coins').slice(0, 4)];
    list.forEach((j, i) => { const yy = 126 + i * 54; text(name(j), 798, yy, 18, '#e6e8ee', 400, 'left', 220); text(j.rank ? rank(j) : sg(j, j.g), 1148, yy, 22, j.g < 0 ? '#ff7b80' : j.g > 0 ? green : soft, 700, 'right', 120); rule(798, yy + 19, 350); });
    const f = focusOf(r); let yy = f ? 494 : 564; if (r.goal) { text($t`Level ${goalLv(r)} voraussichtlich am`, 798, yy, 16, soft); text(day(r.goal, true), 798, yy + 30, 24, '#e6e8ee', 600); }
    if (f) { yy = 564; text($t`Fokus nächste Woche`, 798, yy, 16, soft); text(name(f), 798, yy + 30, 24, '#e6e8ee', 600, 'left', 350); }
    text('SkyBlock Planner', 52, 645, 15, '#8b93a3'); if (state().data.summary.demo) text($t`Beispielwerte`, 1148, 645, 15, '#8b93a3', 400, 'right');
    return c;
  }
  let canvas = null;
  function preview() { const r = shown; canvas = paint(r); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `${kw(r.kw)}: ${head(r)}`); document.getElementById('wk-cv').replaceChildren(canvas); }
  async function openImage() {
    if (!shown) return; let d = document.getElementById('wkd');
    if (!d) { d = document.createElement('dialog'); d.id = 'wkd'; d.className = 'dlg wide'; d.setAttribute('aria-label', $t`Als Bild speichern`); document.body.append(d); }
    d.innerHTML = `<div class="card"><div id="wk-cv"></div><div class="acts wk-act"><label><input type="checkbox" id="wk-c" ${coins ? 'checked' : ''}>${$t`Coins auf dem Bild zeigen`}</label><span class="soft" id="wk-msg" role="status"></span><button type="button" class="btn ghost" data-x>${$t`Schließen`}</button><button type="button" class="btn" data-wk="save">${$t`PNG speichern`}</button></div></div>`;
    d.showModal(); await Promise.all(['400', '600', '700'].map((w) => document.fonts.load(`${w} 20px Inter`))).catch(() => {}); if (d.open) preview();
  }
  async function saveImage(b) {
    const m = document.getElementById('wk-msg'); b.disabled = true; m.className = 'soft'; m.textContent = $t`Speichere …`;
    try { const { file } = await save({ year: +addDays(shown.mon, 3).slice(0, 4), week: shown.kw, png: canvas.toDataURL('image/png').split(',')[1] }); m.className = 'good'; m.textContent = $t`Gespeichert: ${file}`; } catch (e) { m.className = 'bad'; m.textContent = $t`Das Bild konnte nicht gespeichert werden: ${e.message}`; }
    b.disabled = false;
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-wk]'); if (!b) return; const [t, ...x] = b.dataset.wk.split(':'); const v = x.join(':');
      if (t === 'tempo') { tempo = v === '' ? null : +v; redraw(); } else if (t === 'focus') { localStorage.setItem(focusKey(), JSON.stringify({ mon: shown.mon, k: v })); redraw(); }
      else if (t === 'image') openImage(); else if (t === 'save' && canvas) saveImage(b);
    });
    document.addEventListener('change', (e) => { if (e.target.id !== 'wk-goal') return; const v = Math.round(+e.target.value); if (v > 0) localStorage.setItem(goalKey(), v); else localStorage.removeItem(goalKey()); redraw(); });
    document.addEventListener('input', (e) => { // only the texts change, so the slider stays under the mouse
      if (e.target.id === 'wk-c') { coins = e.target.checked; preview(); }
      if (e.target.id !== 'wk-t') return; tempo = +e.target.value; document.getElementById('wk-tx').innerHTML = tempoText(shown); document.getElementById('wk-pre').innerHTML = presets(shown);
    });
  }
  return { page, tabs, currentFocus, reset: () => { tempo = null; } };
}
