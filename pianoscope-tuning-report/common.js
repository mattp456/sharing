// Shared bits for the Pianoscope Data pages (/pianoscope): formatting, tooltip, chart helpers, styles.
(function () {
'use strict';
const css = `
.wrap { max-width:1040px; margin:0 auto; padding:16px; }
.i { width:22px; height:22px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
:root, [data-theme="light"] { --s-bass:#2a78d6; --s-mid:#eb6834; --s-treble:#1baf7a; --s-raise:#eb6834; }
[data-theme="dark"] { --s-bass:#3987e5; --s-mid:#d95926; --s-treble:#199e70; --s-raise:#d95926; }
.ps-tiles { display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); gap:10px; }
.ps-tile { background:var(--surface); border:1px solid var(--line); border-radius:var(--r); padding:12px 14px; display:flex; flex-direction:column; gap:2px; min-width:0; }
.ps-tile .lab { font-size:12.5px; color:var(--mute); font-weight:600; }
.ps-tile .val { font-size:26px; font-weight:650; line-height:1.2; font-variant-numeric:tabular-nums; color:var(--ink); }
.ps-tile .hint { font-size:12.5px; color:var(--mute); line-height:1.35; }
.ps-tile .cmp-good { color:var(--good); font-weight:600; } .ps-tile .cmp-bad { color:var(--bad); font-weight:600; }
.ps-h { font-size:12px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; color:var(--mute); margin:22px 2px 10px; }
.card .psub { font-size:13.5px; color:var(--mute); margin:-6px 0 10px; line-height:1.45; }
.ps-chart { position:relative; width:100%; }
.ps-chart svg { display:block; width:100%; height:auto; overflow:visible; }
.ps-chart svg text { fill:var(--mute); font-size:12px; font-family:var(--font); }
.ps-chart .lbl { fill:var(--ink-2); font-weight:600; }
.legend { display:flex; flex-wrap:wrap; gap:6px 16px; font-size:13px; color:var(--ink-2); margin:0 0 8px; padding:0; list-style:none; }
.legend li { display:flex; align-items:center; gap:6px; }
.legend .sw { display:inline-block; width:10px; height:10px; border-radius:50%; }
.legend .sw.line { width:16px; height:2px; border-radius:0; }
.legend .sw.sq { border-radius:2px; }
.ps-chart { -webkit-user-select:none; user-select:none; -webkit-touch-callout:none; }
.ps-chart svg { touch-action:pan-y; }
.ps-tip { position:fixed; z-index:50; pointer-events:none; background:var(--surface); color:var(--ink); border:1px solid var(--line-2);
  border-radius:10px; box-shadow:var(--shadow); padding:8px 10px; font-size:13px; line-height:1.4; max-width:280px; opacity:0; transition:opacity .08s; }
.ps-tip b { font-weight:650; } .ps-tip .m { color:var(--mute); }
table.ps { border-collapse:collapse; width:100%; font-size:14px; font-variant-numeric:tabular-nums; }
table.ps th, table.ps td { text-align:left; padding:8px 10px; border-bottom:1px solid var(--line); white-space:nowrap; }
table.ps th { color:var(--mute); font-weight:650; font-size:12.5px; }
table.ps .num { text-align:right; }
table.ps tr.click { cursor:pointer; } table.ps tr.click:hover td { background:var(--surface-3); }
table.ps th.sort { cursor:pointer; user-select:none; } table.ps th.sort:hover { color:var(--ink); }
.tscroll { overflow-x:auto; -webkit-overflow-scrolling:touch; }
.note { font-size:13px; color:var(--mute); line-height:1.5; margin-top:8px; }
.tagrow { display:flex; flex-wrap:wrap; gap:6px; }
.tag.raise { background:var(--warn-soft); color:var(--warn); }
.tag.grand, .tag.upright { background:var(--info-soft); color:var(--info); }
.empty { padding:22px 4px; color:var(--mute); }
.head { display:flex; flex-wrap:wrap; gap:10px 16px; align-items:center; justify-content:space-between; margin:4px 2px 14px; }
.head h1 { font-size:24px; font-weight:650; overflow-wrap:anywhere; }
.head .meta { color:var(--mute); font-size:14px; margin-top:2px; }
.kind { display:flex; align-items:center; gap:8px; font-size:13px; color:var(--mute); }
.kind .chip { min-height:34px; font-size:13.5px; padding:0 14px; }
.find { margin:0; padding-left:1.2em; display:flex; flex-direction:column; gap:6px; line-height:1.55; font-size:15px; }
.brk { font-size:14px; line-height:1.6; margin-top:10px; }
.export { display:flex; flex-wrap:wrap; gap:8px; margin:-2px 2px 16px; }
.export .btn { min-height:40px; padding:0 16px; font-size:14.5px; }
.export .err { color:var(--bad); font-size:13.5px; align-self:center; }
.exporting { width:960px !important; max-width:none !important; }
.filters { display:flex; flex-wrap:wrap; gap:10px 18px; align-items:center; margin:4px 0 16px; }
.filters .grp { display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
.filters .grp > span { font-size:12.5px; font-weight:650; color:var(--mute); margin-right:2px; }
.filters .chip { min-height:34px; font-size:13.5px; padding:0 12px; }
.two { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
.two > .card { margin-bottom:0; }
@media (max-width:820px) { .two { grid-template-columns:1fr; } }
.method { font-size:13.5px; color:var(--mute); line-height:1.6; }
.method b { color:var(--ink-2); }
`;
document.head.insertAdjacentHTML('beforeend', '<style>' + css + '</style>');

const NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const APPLE = Date.UTC(2001, 0, 1);
const PS = window.PS = {};
PS.midi = (n) => { const m = /^([A-G]#?)(-?\d)$/.exec(n || ''); return m ? 12 * (+m[2] + 1) + NAMES.indexOf(m[1]) : null; };
PS.section = (n) => { const k = PS.midi(n); return k <= PS.midi('C#3') ? 'Low' : k <= PS.midi('G5') ? 'Middle' : 'High'; };
PS.SEC = ['Low', 'Middle', 'High'];
PS.secColor = {Low: 'var(--s-bass)', Middle: 'var(--s-mid)', High: 'var(--s-treble)'};
PS.when = (s) => new Date(APPLE + s * 1000);
PS.clock = (s) => PS.when(s).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
PS.day = (iso) => new Date(iso).toLocaleDateString([], {month: 'short', day: 'numeric', year: 'numeric'});
PS.has = (v) => v !== null && v !== undefined && !Number.isNaN(v);
PS.f = (v, d = 1) => (PS.has(v) ? Number(v).toFixed(d) : '—');
PS.sgn = (v, d = 1) => (PS.has(v) ? (v > 0 ? '+' : '') + Number(v).toFixed(d) : '—');
PS.min = (v) => (PS.has(v) ? Math.round(v) + ' min' : '—');
PS.median = (a) => { const v = a.filter(PS.has).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
PS.el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; };
PS.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

PS.tile = (lab, val, hint, cmp) => {
  const t = PS.el('div', 'ps-tile'); t.append(PS.el('span', 'lab', lab), PS.el('span', 'val', val));
  if (hint) { const h = PS.el('span', 'hint'); h.innerHTML = hint; t.append(h); }
  return t;
};
// "3 min faster than your median" style comparison; lowerBetter for time and misses.
PS.cmp = (v, med, unit, lowerBetter, d = 0) => {
  if (!PS.has(v) || !PS.has(med)) return '';
  const diff = v - med; if (Math.abs(diff) < Math.pow(10, -d) / 2) return 'right at your median';
  const good = lowerBetter ? diff < 0 : diff > 0;
  return `<span class="${lowerBetter === null ? '' : good ? 'cmp-good' : 'cmp-bad'}">${Math.abs(diff).toFixed(d)}${unit} ${diff < 0 ? 'under' : 'over'}</span> your median (${Number(med).toFixed(d)}${unit})`;
};
PS.legend = (items) => {
  const ul = PS.el('ul', 'legend');
  items.forEach(([label, color, kind]) => { const li = PS.el('li'); const s = PS.el('span', 'sw' + (kind ? ' ' + kind : '')); s.style.background = color; li.append(s, document.createTextNode(label)); ul.append(li); });
  return ul;
};

// pianos: tunings grouped by serial number (any shared serial_keys entry joins two tunings, so a typo in one of the
// serial field / file name still matches on the other). Returns [{key, rows (oldest first)}]; key = the group's smallest serial.
PS.pianoGroups = (rows) => {
  const parent = {}, find = (k) => (parent[k] === k ? k : (parent[k] = find(parent[k])));
  rows.forEach((r) => (r.serial_keys || []).forEach((k) => { if (!(k in parent)) parent[k] = k; }));
  rows.forEach((r) => { const ks = r.serial_keys || []; ks.slice(1).forEach((k) => { const a = find(ks[0]), b = find(k); if (a !== b) parent[a < b ? b : a] = a < b ? a : b; }); });
  const by = new Map();
  rows.forEach((r) => { const ks = r.serial_keys || []; if (!ks.length) return; const root = find(ks[0]); if (!by.has(root)) by.set(root, []); by.get(root).push(r); });
  return [...by.entries()].map(([key, rs]) => {
    const all = rs.flatMap((r) => r.serial_keys); const k = all.sort()[0];
    return {key: k, rows: rs.slice().sort((a, b) => (a.date < b.date ? -1 : 1))};
  });
};
PS.pianoOf = (rows, row) => PS.pianoGroups(rows).find((g) => g.rows.includes(row)) || null;
// drift between two visits: where the later visit started minus where the earlier one was left, per note (cents),
// only for notes with both readings. null unless the later visit has starting pitches (a pitch raise was started).
PS.drift = (prev, cur) => {
  const st = cur.starts || {}, off = prev.offs || {};
  const notes = Object.keys(st).filter((n) => n in off).map((n) => ({note: n, section: PS.section(n), v: st[n] - off[n]}));
  if (notes.length < 10) return null;
  const days = (new Date(cur.date) - new Date(prev.date)) / 864e5, mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const sec = {}; PS.SEC.forEach((s) => { sec[s] = mean(notes.filter((x) => x.section === s).map((x) => x.v)); });
  const m = mean(notes.map((x) => x.v));
  return {prev, cur, notes, days, mean: m, mean_abs: mean(notes.map((x) => Math.abs(x.v))), sec, per_month: days > 0 ? m / days * 30.44 : null};
};

// tooltip
const tip = PS.el('div', 'ps-tip'); tip.setAttribute('role', 'status'); document.addEventListener('DOMContentLoaded', () => document.body.append(tip));
PS.tipShow = (ev, html, touch) => {
  tip.innerHTML = html; tip.style.opacity = 1;
  const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
  let x, y;
  if (touch) {
    // above the finger, centred on it, so the finger never covers it; beside the finger only when there's no room above
    x = Math.min(Math.max(8, ev.clientX - w / 2), innerWidth - w - 8);
    y = ev.clientY - h - 56;
    if (y < 8) { y = 8; x = ev.clientX + 40 + w <= innerWidth - 8 ? ev.clientX + 40 : Math.max(8, ev.clientX - w - 40); }
  } else {
    x = ev.clientX + pad; y = ev.clientY + pad;
    if (x + w > innerWidth - 8) x = ev.clientX - w - pad;
    if (y + h > innerHeight - 8) y = ev.clientY - h - pad;
  }
  tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
};
PS.tipHide = () => { tip.style.opacity = 0; };
// Mouse: show while hovering. Touch/pen: touching a chart shows the nearest mark; sliding sideways moves through the
// marks (up/down still scrolls the page). The info stays after lifting until the next touch anywhere, or a scroll.
// pick(d), if given, also runs when a slide is released on that mark (a plain tap still goes to the mark's own click).
let tipPinned = false, scrub = null;
PS.hover = (sel, html, pick) => sel.each(function (d) { this.__tip = () => html(d); this.__pick = pick ? () => pick(d) : null; this.classList.add('ps-tipt'); })
  .on('pointerenter.tip pointermove.tip', (ev, d) => { if (ev.pointerType === 'mouse') PS.tipShow(ev, html(d)); })
  .on('pointerleave.tip', (ev) => { if (ev.pointerType === 'mouse') PS.tipHide(); });
const nearest = (marks, x, y) => {
  let best = null, bd = Infinity;
  for (const m of marks) {
    const r = m.r, dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom);
    const dist = dx + dy * 0.25 + (dx === 0 && dy === 0 ? -1e6 + r.width * r.height * 1e-3 : 0);   // inside wins, smallest first
    if (dist < bd) { bd = dist; best = m.el; }
  }
  return bd <= 40 ? best : null;
};
const scrubTo = (ev) => {
  const el = nearest(scrub.marks, ev.clientX, ev.clientY);
  scrub.el = el;
  if (el) { PS.tipShow(ev, el.__tip(), true); tipPinned = true; } else PS.tipHide();
};
document.addEventListener('pointerdown', (ev) => {
  eatClick = false;
  if (ev.pointerType === 'mouse') return;
  if (tipPinned) { tipPinned = false; PS.tipHide(); }
  const svg = ev.target.closest && ev.target.closest('.ps-chart svg');
  if (!svg) return;
  const marks = [...svg.querySelectorAll('.ps-tipt')].map((el) => ({el, r: el.getBoundingClientRect()})).filter((m) => m.r.width || m.r.height);
  if (!marks.length) return;
  scrub = {marks, x0: ev.clientX, y0: ev.clientY, x1: ev.clientX, y1: ev.clientY, moved: false};
  scrubTo(ev);
}, true);
document.addEventListener('pointermove', (ev) => {
  if (!scrub || ev.pointerType === 'mouse') return;
  if (Math.abs(ev.clientX - scrub.x0) > 8) scrub.moved = true;
  scrub.x1 = ev.clientX; scrub.y1 = ev.clientY;
  scrubTo(ev);
}, true);
let eatClick = false;
document.addEventListener('pointerup', () => {
  const s = scrub; scrub = null;
  if (!s) return;
  const picked = s.el && s.el.__pick && (s.moved || s.el.contains(document.elementFromPoint(s.x1, s.y1)));
  if (picked) s.el.__pick();
  eatClick = s.moved || !!picked;   // the click that follows a slide (or a pick already done) shouldn't act again
}, true);
document.addEventListener('pointercancel', () => { scrub = null; tipPinned = false; PS.tipHide(); }, true);
// after a slide, don't let the lift count as a tap on whatever mark it ended on (e.g. a dot that opens a tuning)
document.addEventListener('click', (ev) => { if (eatClick) { eatClick = false; ev.stopPropagation(); ev.preventDefault(); } }, true);
addEventListener('scroll', () => { if (tipPinned && !scrub) { tipPinned = false; PS.tipHide(); } }, {passive: true, capture: true});

// chart frame: a responsive svg sized to its container; draw(g, w, h) is redrawn on resize.
const charts = [];
PS.chart = (parent, H, label, margin, draw) => {
  const box = PS.el('div', 'ps-chart'); parent.append(box);
  const c = {box, H, label, m: Object.assign({t: 16, r: 12, b: 30, l: 44}, margin), draw};
  charts.push(c); PS.redraw(c); return c;
};
PS.redraw = (c) => {
  const W = Math.max(280, c.box.clientWidth || 600);
  c.box.replaceChildren();
  const svg = d3.select(c.box).append('svg').attr('viewBox', `0 0 ${W} ${c.H}`).attr('role', 'img').attr('aria-label', c.label);
  const g = svg.append('g').attr('transform', `translate(${c.m.l},${c.m.t})`);
  c.draw(g, W - c.m.l - c.m.r, c.H - c.m.t - c.m.b, svg);
};
PS.redrawAll = () => charts.forEach((c) => c.box.isConnected && PS.redraw(c));
let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => charts.forEach((c) => c.box.isConnected && PS.redraw(c)), 120); });
PS.gridY = (g, y, w, fmt, ticks) => {
  const ax = d3.axisLeft(y).tickSize(-w).tickFormat(fmt); if (Array.isArray(ticks)) ax.tickValues(ticks); else ax.ticks(ticks || 5);
  g.append('g').call(ax).call((a) => { a.select('.domain').remove(); a.selectAll('line').style('stroke', 'var(--line)'); a.selectAll('text').attr('x', -6); });
};
PS.axisX = (g, x, h, ax) => {
  g.append('g').attr('transform', `translate(0,${h})`).call(ax.tickSize(3))
    .call((a) => { a.select('.domain').style('stroke', 'var(--line-2)'); a.selectAll('line').style('stroke', 'var(--line-2)'); });
};
// keyboard x axis: band per note, C labels, section names on top, dashed section breaks
PS.keyAxis = (g, x, names, h) => {
  PS.axisX(g, x, h, d3.axisBottom(x).tickValues(names.filter((n) => /^C\d$/.test(n))));
  ['D3', 'G#5'].forEach((n) => { if (!names.includes(n)) return; const xv = x(n) - x.step() * x.padding() / 2;
    g.append('line').attr('x1', xv).attr('x2', xv).attr('y1', 0).attr('y2', h).style('stroke', 'var(--line-2)').style('stroke-dasharray', '3 3'); });
  PS.SEC.forEach((s) => { const i = names.filter((n) => PS.section(n) === s); if (!i.length) return;
    g.append('text').attr('x', (x(i[0]) + x(i[i.length - 1]) + x.bandwidth()) / 2).attr('y', -6).attr('text-anchor', 'middle').text(s); });
};
PS.monthKey = (iso) => iso.slice(0, 7);
PS.monthLabel = (k) => new Date(k + '-15T12:00:00').toLocaleDateString([], {month: 'short', year: '2-digit'});
})();
