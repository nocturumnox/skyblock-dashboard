// Merkzettel with the Preis-Wächter: wish price, distance and switch per item, the price chart and the watcher's settings.
// The list itself (what is noted or done) belongs to app.js; wish prices live on the server, because the watcher needs them
// while the planner is closed (src/watch/).
import { $t, num, fmt, parseCoins, locale } from '/i18n.js';

const MAX = 10; const WEEK = 7 * 864e5;
const keyOf = (parts) => parts.map(([id, n]) => (n === 1 ? id : `${id}*${n}`)).join('+');

export function makeWatch(h) {
  const { esc, api, card, link, tag, cls, redraw } = h;
  let W = null; let tab = 'all'; let error = ''; let msg = ''; let seq = 0;
  const alias = new Map(); // key of a row → key on the server, where the Bazaar has another id for the same item
  const url = (x = '') => `/api/watch${x}${h.demo() ? '?demo=1' : ''}`;
  const key = (r) => { const k = r.w && keyOf(r.w.parts); return k && (alias.get(k) || k); };
  const get = (r) => W?.items[key(r)] || null;
  const price = (r) => get(r)?.price ?? r.w?.unit ?? null;
  const on = (r) => Boolean(get(r)?.on);
  const wish = (r) => get(r)?.wish ?? null;
  const hit = (r) => on(r) && price(r) != null && price(r) <= wish(r);
  const gap = (r) => ((price(r) - wish(r)) / price(r)) * 100;
  const watched = () => Object.values(W?.items || {}).filter((x) => x.on).length;
  const open = () => h.rows().filter((r) => !h.done(r));

  async function load() {
    const n = ++seq;
    try { const d = await api(url()); if (n !== seq) return; W = d; error = ''; } catch (e) { if (n !== seq) return; error = e.message; }
    if (h.active() && document.activeElement?.id !== 'w-wish') redraw();
  }
  async function send(body, own) {
    const n = ++seq;
    try { const d = await api(url(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (own && d.key) alias.set(own, d.key); if (n === seq) W = d; error = ''; } catch (e) { error = e.message; }
    if (h.active()) redraw();
    if (body.set || body.paused === false) setTimeout(load, 6000); // the watcher has had its first look by then
    return !error;
  }
  const cmd = (r) => (r.ah ? `/ahs ${r.cmd}` : `/bz ${r.cmd}`);
  const label = (r) => (r.pet || r.x || r.w.parts.length > 1 ? r.n : r.cmd);
  const set = (r, w, state) => send({ set: { key: key(r), parts: r.w.parts, q: r.w.q, name: label(r), cmd: cmd(r), ah: Boolean(r.ah), wish: w, on: state } }, keyOf(r.w.parts));
  /** Off the Merkzettel or bought: nothing left to watch, unless another row needs the same item. */
  function drop(rows) {
    const keep = new Set(open().map(key)); const gone = [...new Set(rows.map(key))].filter((k) => k && !keep.has(k) && W?.items[k]);
    if (gone.length) send({ remove: gone });
  }

  // ---------- the list ----------
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60_000); return m < 1 ? $t`gerade eben` : m === 1 ? $t`vor 1 Minute` : m < 90 ? $t`vor ${m} Minuten` : $t`vor ${Math.round(m / 60)} Stunden`; };
  function service() {
    if (!W) return '…';
    if (W.paused) return $t`Wächter pausiert`;
    if (!watched()) return $t`Trag einen Wunschpreis ein`;
    if (!W.running) return $t`Wächter läuft nicht`;
    if (W.snoozeUntil > Date.now()) return $t`Ruhe bis ${new Date(W.snoozeUntil).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}`;
    if (Object.keys(W.down).length) return $t`Gerade keine frischen Preise`;
    return W.lastCheck ? $t`Letzte Prüfung ${ago(W.lastCheck)}` : $t`Erste Prüfung läuft`;
  }
  const state = (r) => (!r.w ? (r.craft ? $t`Wird gecraftet` : r.npc ? $t`Fester Preis` : '') : hit(r) ? $t`Erreicht` : on(r) ? $t`noch ${num(Math.round(gap(r) * 10) / 10)} %` : wish(r) ? $t`Aus` : $t`Kein Wunschpreis`);
  function row(r) {
    const done = h.done(r); const g = on(r) ? Math.max(4, Math.min(100, 100 - gap(r) * 4)) : 0; const n = r.w?.q || 1;
    const unit = r.w ? price(r) : r.c;
    return `<tr ${cls(r, done ? 'done' : '')}><td class="c chk"><input type="checkbox" id="n-${esc(r.id)}" data-own="${esc(r.u)}" ${done ? 'checked' : ''} aria-label="${$t`${esc(r.buy)} erledigt`}"></td>
      <td>${link(r, r.buy)}<div class="sub">${h.gone(r) && !done ? $t`Wird nicht mehr vorgeschlagen. Wenn du es schon hast, abhaken.` : [h.gain(r), n > 1 && unit != null ? $t`zusammen ${fmt(unit * n)}` : ''].filter(Boolean).join(', ')}</div></td>
      <td class="hm">${tag(r)}</td><td class="n">${unit == null ? `<span class="muted">${$t`kein Angebot`}</span>` : fmt(unit)}</td><td class="n hi">${wish(r) ? fmt(wish(r)) : '–'}</td>
      <td class="hm"><div class="wgap"><div class="bar ${hit(r) ? 'full' : ''}"><i style="width:${hit(r) ? 100 : g}%"></i></div><span class="${hit(r) ? 'good' : on(r) ? '' : 'muted'}">${state(r)}</span></div></td>
      <td class="c">${r.w && !done ? `<button type="button" class="tgl" role="switch" id="wt-${esc(r.id)}" data-w="flip:${esc(r.id)}" aria-checked="${on(r)}" aria-label="${$t`Wächter für ${esc(r.buy)}`}"><i></i></button>` : ''}</td></tr>`;
  }
  const statCard = (l, v, s, c = '') => `<div class="card stat ${c}"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
  function notices() {
    const out = []; const add = (t, b = '') => out.push(`<div class="keynotice bad"><div class="msg">${t}</div>${b}</div>`);
    if (error) add(esc(error));
    if (W?.serviceError) add($t`Der Wächter konnte nicht gestartet werden: ${esc(W.serviceError)}`, `<button type="button" class="btn small" data-w="start">${$t`Nochmal versuchen`}</button>`);
    else if (W && !W.paused && watched() && !W.running) add($t`Der Wächter läuft gerade nicht.`, `<button type="button" class="btn small" data-w="start">${$t`Starten`}</button>`);
    if (W?.notifyError) add($t`Die letzte Meldung kam nicht an: ${esc(W.notifyError)}`);
    return out.join('');
  }
  function list(budget) {
    const N = h.rows(); const O = open(); const hits = O.filter(hit); const act = O.filter(on);
    const total = O.reduce((a, r) => a + r.c, 0); const rest = budget - total;
    const a = act.reduce((x, r) => x + (price(r) ?? 0) * r.w.q, 0); const b = act.reduce((x, r) => x + Math.min(price(r) ?? 0, wish(r)) * r.w.q, 0);
    const order = (r) => (h.done(r) ? 1e6 : on(r) ? gap(r) : r.w ? 1e4 : 1e5);
    const show = N.filter((r) => tab === 'all' || (!h.done(r) && (tab === 'on' ? on(r) : hit(r)))).sort((x, y) => order(x) - order(y));
    const mine = new Set(N.map(key)); const other = Object.entries(W?.items || {}).filter(([k, x]) => x.on && !mine.has(k));
    const tabs = [['all', $t`Alle`], ['on', $t`Beobachtet`], ['hit', $t`Erreicht`]].map(([k, t]) => `<button type="button" id="w-tab-${k}" data-w="tab:${k}" aria-pressed="${tab === k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('');
    return `${notices()}<div class="stats">${statCard($t`Beobachtet`, $t`${watched()} von ${MAX}`, service())}${statCard($t`Wunschpreis erreicht`, hits.length, hits.length === 1 ? esc(label(hits[0])) : hits.length ? $t`jetzt günstig genug` : $t`noch keiner`, hits.length ? 'won' : '')}${statCard($t`Beobachtete Items, jetzt`, fmt(a), $t`zum aktuellen Preis`)}${statCard($t`Zum Wunschpreis`, fmt(b), a > b ? `<span class="good">${$t`${fmt(a - b)} weniger`}</span>` : $t`gleich viel`)}</div>
    ${N.length ? card($t`Merkzettel`, `<table class="t"><thead><tr><th class="c">${$t`Erledigt`}</th><th>${$t`Kaufen`}</th><th class="hm">${$t`Wo`}</th><th class="n">${$t`Preis jetzt`}</th><th class="n">${$t`Wunschpreis`}</th><th class="hm">${$t`Abstand`}</th><th class="c">${$t`Wächter`}</th></tr></thead><tbody>${show.map(row).join('')}</tbody></table>
      ${show.length ? '' : `<div class="empty">${tab === 'hit' ? $t`Noch kein Wunschpreis erreicht. Sobald es so weit ist, steht das Item hier.` : $t`Noch kein Item beobachtet. Schalte rechts in der Zeile den Wächter ein.`}</div>`}
      <p class="fine">${$t`Preise gelten pro Stück.`} ${rest < 0 ? $t`Alles zusammen kostet ${fmt(total)}, das sind ${fmt(-rest)} mehr als dein Budget.` : $t`Alles zusammen kostet ${fmt(total)}, danach bleiben ${fmt(rest)} vom Budget.`}</p>`,
      `<div class="acts"><div class="seg two">${tabs}</div><button type="button" class="btn ghost small" id="w-pause" data-w="pause">${W?.paused ? $t`Wächter fortsetzen` : $t`Wächter pausieren`}</button><button type="button" class="btn ghost small" id="w-set" data-w="settings">${$t`Wächter einstellen`}</button></div>`)
      + `<div class="acts"><button type="button" class="btn ghost small" data-copy="${esc(O.map((r) => `${r.buy}, ${fmt(r.c)}`).join('\n'))}"><span>${$t`Liste kopieren`}</span></button>${N.length > O.length ? `<button type="button" class="btn ghost small" data-clr>${$t`Erledigte entfernen`}</button>` : ''}</div>`
    : `<div class="card empty">${$t`Noch leer. Setz bei einem Upgrade den Haken unter „Merken“.`}</div>`}
    ${other.length ? card($t`Auch beobachtet, aber nicht auf diesem Merkzettel`, `<table class="t"><tbody>${other.map(([k, x]) => `<tr><td>${esc(x.name)}</td><td class="n">${x.price == null ? '' : fmt(x.price)}</td><td class="n hi">${fmt(x.wish)}</td><td class="n"><button type="button" class="btn ghost small" data-w="forget:${esc(k)}">${$t`Nicht mehr beobachten`}</button></td></tr>`).join('')}</tbody></table>`) : ''}`;
  }

  // ---------- one item ----------
  function chart(r) {
    const w = wish(r); const p = price(r); const end = Date.now(); const H = (get(r)?.h || []).filter((x) => end - x[0] <= WEEK);
    if (H.length < 2) return `<p class="fine wnone">${$t`Der Preisverlauf füllt sich, sobald der Wächter das Item beobachtet.`}</p>`;
    const from = H[0][0]; const vals = H.map((x) => x[1]); const all = w && p && w > p * 0.6 && w < p * 1.6 ? [...vals, w] : vals;
    const lo = Math.min(...all); const hi = Math.max(...all); const X = (t) => 6 + (302 * (t - from)) / Math.max(1, end - from); const Y = (v) => (hi === lo ? 60 : 10 + (104 * (hi - v)) / (hi - lo));
    const pts = H.map((x) => `${X(x[0]).toFixed(1)} ${Y(x[1]).toFixed(1)}`).join('L'); const last = H.at(-1); const lx = X(last[0]).toFixed(1); const ly = Y(last[1]).toFixed(1);
    const young = end - from < 864e5; const start = new Date(from).toLocaleString(locale(), young ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' });
    return `<svg class="wchart" viewBox="0 0 314 126" role="img" aria-label="${$t`Preisverlauf, höchstens 7 Tage`}"><path d="M6 126L${pts}L${lx} 126Z" fill="#7cb7ff" fill-opacity=".1"/><path d="M${pts}" fill="none" stroke="#7cb7ff" stroke-width="2" stroke-linejoin="round"/>${all.length > vals.length ? `<path d="M6 ${Y(w).toFixed(1)}H308" stroke="#3ddc84" stroke-width="1.5" stroke-dasharray="5 4"/>` : ''}<circle cx="${lx}" cy="${ly}" r="4" fill="#e6e8ee"/></svg>
    <div class="ends"><span>${start}</span>${w ? `<span class="good">${$t`Wunschpreis ${fmt(w)}`}</span>` : ''}<span>${$t`jetzt`}</span></div>`;
  }
  const lowest = (r) => { const H = get(r)?.h || []; return H.length > 1 ? Math.min(...H.map((x) => x[2])) : null; };
  function panel(id) {
    const r = open().find((x) => x.id === id);
    if (!r) return '';
    if (!r.w) return r.craft || r.npc ? card($t`Preis-Wächter`, `<p class="soft" style="margin:0">${r.craft ? $t`Das craftest du selbst, dafür gibt es keinen einzelnen Preis zum Beobachten.` : $t`Der Preis beim NPC ändert sich nicht.`}</p>`) : '';
    const p = price(r); const w = wish(r); const low = lowest(r);
    const hint = msg || (!w ? $t`Trag einen Preis ein, dann beobachtet der Wächter das Item.` : p == null ? $t`Gerade gibt es kein Angebot.` : w >= p ? $t`Der Preis liegt schon darunter.` : low == null ? '' : w < low ? $t`So günstig war es im gezeigten Zeitraum nicht.` : $t`So günstig war es im gezeigten Zeitraum schon.`);
    const quick = p == null ? [] : [['−5 %', p * 0.95], ['−10 %', p * 0.9], ...(low ? [[$t`Tiefster Preis`, low]] : [])];
    return `<div class="card wcard"><div class="card-head"><h2>${$t`Preis-Wächter`}</h2><span class="${hit(r) ? 'good' : 'muted'}">${state(r)}</span></div>
      <div class="kv">${r.ah ? $t`Günstigstes Sofortkauf-Angebot` : W?.settings.bazaar === 'order' && on(r) ? $t`Preis einer Kauforder pro Stück` : $t`Preis beim Sofortkauf pro Stück`}<b>${p == null ? '–' : fmt(p)}</b></div>${chart(r)}
      <label class="wl" for="w-wish">${$t`Melden, wenn der Stückpreis höchstens so hoch ist`}</label><input class="fld" id="w-wish" data-wr="${esc(r.id)}" autocomplete="off" placeholder="${$t`z. B. ${fmt((p || 1e7) * 0.95)}`}" value="${w ? fmt(w) : ''}">
      <p class="fine ${msg ? 'bad' : ''}">${hint}</p>${r.pet ? `<p class="fine">${$t`Bei Pets zählt das billigste Angebot, egal welches Level es hat.`}</p>` : ''}
      <div class="acts">${quick.map(([t, v], i) => `<button type="button" class="btn ghost small" id="w-q${i}" data-w="quick:${esc(r.id)}:${v}">${t}</button>`).join('')}</div>
      <p class="fine">${$t`Der Wächter meldet nur. Gekauft wird immer von dir im Spiel.`}</p></div>`;
  }

  // ---------- settings ----------
  function settings(dlg) {
    const s = W?.settings; if (!s) return;
    const sel = (id, t, opts, v) => `<label>${t}<select id="${id}">${opts.map(([k, x]) => `<option value="${k}" ${String(v) === String(k) ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`;
    const box = (id, t, d, v) => `<label class="wbox"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}><span>${t}<small>${d}</small></span></label>`;
    dlg.innerHTML = `<form class="card set" id="wf"><h2 class="big">${$t`Preis-Wächter`}</h2>
      ${box('w-a', $t`Beim Anmelden starten`, W.systemd === false ? $t`Geht auf diesem System nicht, weil systemd fehlt. Er startet mit dem Planner.` : $t`Läuft im Hintergrund, auch wenn der Planner zu ist`, s.autostart)}
      ${sel('w-i', $t`Preise prüfen`, [[5, $t`Alle 5 Minuten`], [15, $t`Alle 15 Minuten`], [30, $t`Alle 30 Minuten`]], s.interval)}
      ${sel('w-b', $t`Im Bazaar zählt`, [['instant', $t`Preis beim Sofortkauf`], ['order', $t`Preis einer Kauforder`]], s.bazaar)}
      ${sel('w-r', $t`Ein Treffer wird gemeldet`, [['once', $t`Einmal, bis der Preis wieder darüber lag`], ['hourly', $t`Jede Stunde, solange er gilt`]], s.repeat)}
      ${box('w-z', $t`Ruhezeit`, $t`Treffer werden gesammelt und danach zusammen gemeldet`, s.quiet)}
      <div class="two"><label>${$t`Von`}<input class="fld" id="w-f" value="${esc(s.from)}" autocomplete="off"></label><label>${$t`Bis`}<input class="fld" id="w-t" value="${esc(s.to)}" autocomplete="off"></label></div>
      ${box('w-s', $t`Ton abspielen`, $t`Kurzer Hinweiston zu jeder Meldung`, s.sound)}
      <p id="w-m" role="status"></p>
      <div class="acts"><button type="submit" class="btn">${$t`Speichern`}</button><button type="button" class="btn ghost" id="w-test">${$t`Testmeldung`}</button><button type="button" class="btn ghost" data-x>${$t`Schließen`}</button></div></form>`;
    const $ = (i) => dlg.querySelector(`#${i}`); const say = (t, bad) => { $('w-m').textContent = t; $('w-m').className = bad ? 'bad' : ''; };
    const time = (v) => { const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(v.trim()); return m ? `${m[1].padStart(2, '0')}:${m[2] || '00'}` : v; };
    $('wf').onsubmit = async (e) => {
      e.preventDefault();
      const ok = await send({ settings: { autostart: $('w-a').checked, interval: +$('w-i').value, bazaar: $('w-b').value, repeat: $('w-r').value, quiet: $('w-z').checked, from: time($('w-f').value), to: time($('w-t').value), sound: $('w-s').checked } });
      if (ok) dlg.close(); else { say(error, true); error = ''; }
    };
    $('w-test').onclick = async () => { say('…'); try { await api(url('/test'), { method: 'POST' }); say($t`Meldung geschickt.`); } catch (e) { say(e.message, true); } };
    dlg.showModal();
  }

  const find = (id) => open().find((r) => r.id === id);
  /** Button with data-w. */
  function click(v, dlg) {
    const [what, a, b] = v.split(':'); msg = '';
    if (what === 'tab') { tab = a; redraw(); } else if (what === 'pause') send({ paused: !W?.paused }); else if (what === 'start') send({}); else if (what === 'settings') settings(dlg);
    else if (what === 'forget') send({ remove: [v.slice(7)] }); else if (what === 'quick') { const r = find(a); if (r) set(r, +b, true); } else if (what === 'flip') {
      const r = find(v.slice(5)); if (!r) return; h.select(r.id);
      if (wish(r)) set(r, wish(r), !on(r)); else if (price(r)) set(r, price(r) * 0.95, true); else redraw();
    }
  }
  /** The wish price was typed. */
  function typed(t) {
    const r = find(t.dataset.wr); if (!r) return; const v = t.value.trim(); msg = '';
    if (!v) { if (get(r)) send({ remove: [key(r)] }); return; }
    const n = /^[\d.,]+\s*(mrd|b|mio|m|k|tsd)?\.?$/i.test(v) ? parseCoins(v) : 0;
    if (n > 0) set(r, n, true); else { msg = $t`Bitte so eingeben: ${fmt(9.5e6)} oder ${fmt(750e3)}`; redraw(); }
  }
  return { load, list, panel, drop, click, typed, reset: () => { W = null; msg = ''; error = ''; alias.clear(); load(); } };
}
