// Coins per hour on the Garden. The fortune, prices and upgrades come from the server (src/analysis/coins.js); speed,
// active time and your own measurement are set here and remembered on this computer.
import { $t, fmt, num, parseCoins } from '/i18n.js';
import { ui } from '/areas.js';

Object.assign(ui, { cpSrc: 'best', cpSel: null, cpH: 2 });
const KEY = 'planner:coins';
const set = { bps: 19, act: 90, k: {}, typed: {} };
try { Object.assign(set, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* first run */ }

export function makeCoins({ esc, card, data, redraw }) {
  let shown = null;
  const priceOf = (c) => {
    const { npc, bz } = c.price;
    if (ui.cpSrc === 'npc') return npc && { ...npc, way: 'NPC' };
    if (ui.cpSrc === 'bz') return bz && { ...bz, way: 'Bazaar' };
    return npc && (!bz || npc.unit >= bz.unit) ? { ...npc, way: 'NPC' } : bz && { ...bz, way: 'Bazaar' };
  };
  function calc(c, shared) {
    const p = priceOf(c); if (!p) return null;
    const blocks = set.bps * 3600 * (set.act / 100);
    const k = set.k[c.id] || 1;
    const mult = c.drops * (1 + c.fortune / 100) - (c.replant ? 1 : 0);
    const v = blocks * mult * p.unit * k;
    const perFortune = (blocks * c.drops * p.unit * k) / 100;
    const ups = [...c.ups, ...shared].map((u) => ({ ...u, gain: u.f * perFortune }));
    ups.sort((a, b) => a.c / a.gain - b.c / b.gain);
    // "All upgrades": of two that exclude each other only the stronger one counts.
    const best = {}; let all = 0;
    for (const u of ups) if (u.k) best[u.k] = Math.max(best[u.k] || 0, u.gain); else all += u.gain;
    all += Object.values(best).reduce((a, b) => a + b, 0);
    return { c, p, blocks, mult, k, v, ups, all };
  }
  const seg = (key, opts) => `<div class="seg two">${opts.map(([v, t]) => `<button type="button" id="u-${key}-${v}" data-ui="${key}=${v}" class="${String(ui[key]) === String(v) ? 'on' : ''}" aria-pressed="${String(ui[key]) === String(v)}">${t}</button>`).join('')}</div>`;
  const slider = (id, label, min, max, step, value, unit) => `<label>${label}<input type="range" id="cp-${id}" data-cp="${id}" min="${min}" max="${max}" step="${step}" value="${value}"><b>${num(value)}${unit}</b></label>`;
  const hours = (h) => (h < 1 ? $t`${Math.max(1, Math.round(h * 60))} min` : $t`${num(Math.round(h))} h`);

  function view() {
    const d = data().coins;
    const L = d.crops.map((c) => calc(c, d.shared)).filter(Boolean).sort((a, b) => b.v - a.v);
    if (!L.length) return `<div class="card center"><h2 class="big">${$t`No prices right now`}</h2><p>${$t`Without sell prices there is nothing to compare. Reload in a moment.`}</p></div>`;
    const sel = L.find((x) => x.c.id === ui.cpSel) || L[0]; shown = sel;
    const top = L[0]; const max = Math.max(...L.map((x) => x.v + x.all));
    const up = top.ups.find((u) => u.c > 0);
    const notes = [!d.inventory && $t`Your inventory is not visible to the API, so tools and armor are missing.`, !d.garden && $t`Garden data is missing (it needs a Hypixel key): plots, crop upgrades and milestones count as zero.`].filter(Boolean);
    const rows = L.map((x, i) => `<tr data-ui="cpSel=${x.c.id}" class="${x === sel ? 'sel' : ''}"><td class="muted">${i + 1}</td><td><button type="button" class="item-link" id="cp-r-${x.c.id}" data-ui="cpSel=${x.c.id}">${x.c.name}</button>${x.c.tool ? '' : `<div class="sub">${$t`no tool found`}</div>`}</td>
      <td class="hm"><div class="cp-bar"><i style="width:${(100 * x.v) / max}%"></i><em style="width:${(100 * x.all) / max}%"></em></div></td><td class="n hi">${fmt(x.v)}</td><td class="n hm">${num(Math.round(x.c.fortune))}</td><td class="hm">${esc(x.p.as)} <span class="tag ${x.p.way === 'NPC' ? 'ok' : 'buy'}">${x.p.way}</span></td></tr>`).join('');
    const ups = sel.ups.slice(0, 8).map((u) => `<div class="nx"><b>${esc(u.n)}</b><span class="good">+${fmt(u.gain)}/h</span><small>+${num(u.f)} Fortune, ${u.way === 'copper' ? $t`${num(u.copper)} Copper` : u.c ? $t`${fmt(u.c)}, paid off after ${hours(u.c / u.gain)}` : $t`free`}</small></div>`).join('');
    const line = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
    return `<div class="cols wide"><div class="col" data-sc="m">
      <div class="stats cp-top"><div class="card stat cp-best"><div class="l">${$t`Pays the most right now`}</div><div class="v">${top.c.name}</div><div class="s">${$t`${fmt(top.v)} per hour`}</div></div>
      <div class="card stat"><div class="l">${$t`In your session`}</div><div class="v">${fmt(top.v * ui.cpH)}</div>${seg('cpH', [[0.5, '30 m'], [1, '1 h'], [2, '2 h'], [4, '4 h']])}</div>
      <div class="card stat"><div class="l">${$t`Best upgrade for ${top.c.name}`}</div><div class="v">${up ? esc(up.n) : '–'}</div><div class="s">${up ? $t`+${fmt(up.gain)} per hour, paid off after ${hours(up.c / up.gain)}` : $t`Nothing left to buy`}</div></div></div>
      ${notes.map((t) => `<div class="keynotice"><div class="msg">${t}</div></div>`).join('')}
      ${card($t`All crops compared`, `<div class="tb">${seg('cpSrc', [['best', $t`Best price`], ['bz', 'Bazaar'], ['npc', 'NPC']])}${slider('bps', $t`Blocks per second`, 8, 20, 0.5, set.bps, '')}${slider('act', $t`Active time`, 50, 100, 5, set.act, ' %')}</div>
      <table class="t"><thead><tr><th>#</th><th>${$t`Crop`}</th><th class="hm">${$t`Now, dark: with upgrades`}</th><th class="n">Coins/h</th><th class="n hm">Fortune</th><th class="hm">${$t`Sell as`}</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="fine">${$t`Estimate. Fortune comes from your profile, prices are live (Bazaar as instant sell after 1.25 % tax). Speed and active time are your settings. Pests, rare drops, accessories and buffs are not counted.`}</p>`, `<span class="tag">${$t`Estimate`}</span>`)}</div>
      <div class="col side3" data-sc="r">${card($t`Upgrades for ${sel.c.name}`, ups ? `<p class="fine">${$t`What pays for itself fastest is on top.`}</p><div class="nexts">${ups}</div>` : `<p class="soft" style="margin:0">${$t`Nothing left to buy`}</p>`)}
      ${card($t`How the number is made`, `<dl class="kvs">${line($t`Blocks per hour`, num(Math.round(sel.blocks)))}${line($t`Drops per block`, `× ${num(sel.c.drops)}`)}${line(`Fortune ${num(Math.round(sel.c.fortune))}`, `× ${num(1 + sel.c.fortune / 100)}`)}${sel.c.replant ? line($t`Replanting`, $t`−1 per block`) : ''}${line($t`Price per item`, `× ${num(sel.p.unit)}`)}${sel.k !== 1 ? line($t`Fitted to your measurement`, `× ${num(sel.k)}`) : ''}${line(`<b>${$t`Coins per hour`}</b>`, `<b>${fmt(sel.v)}</b>`)}</dl>
      <label class="fix">${$t`Measured yourself, in millions per hour`}<input class="fld" id="cp-m" data-cp="m" inputmode="decimal" value="${esc(set.typed[sel.c.id] || '')}"></label>
      <dl class="kvs parts">${[...d.parts, ...(sel.c.tool ? [[sel.c.tool.name, sel.c.tool.ff]] : []), ...(sel.c.upgradeLevel ? [[$t`Crop upgrades`, 5 * sel.c.upgradeLevel]] : [])].map(([l, v]) => line(esc(l), num(Math.round(v)))).join('')}</dl>`)}</div></div>`;
  }

  document.addEventListener('input', (e) => { const k = e.target.dataset.cp; if (k === 'bps' || k === 'act') e.target.nextElementSibling.textContent = `${num(+e.target.value)}${k === 'act' ? ' %' : ''}`; });
  document.addEventListener('change', (e) => {
    const k = e.target.dataset.cp; if (!k) return;
    if (k === 'm') {
      const t = e.target.value.trim(); const id = shown.c.id;
      let n = parseCoins(t); if (n && n < 1000) n *= 1e6;
      const plain = shown.v / shown.k;
      if (n > 0 && plain > 0) { set.k[id] = n / plain; set.typed[id] = t; } else { delete set.k[id]; delete set.typed[id]; }
    } else set[k] = +e.target.value;
    localStorage.setItem(KEY, JSON.stringify(set));
    redraw();
  });
  return { view };
}
