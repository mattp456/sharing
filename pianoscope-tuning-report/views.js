// Page drawing shared by Calliope's Pianoscope Data pages and the public Tuning Report site.
// Data comes in the same shape from either place: Calliope's API (pianoscope_analysis.py) or the browser
// (pianoscope_analysis.js). Needs d3 + pianoscope_common.js (PS) loaded first.
(function () {
'use strict';
const PSV = window.PSV = {};

// D = {tuning, summary, file, old_copy, all_median, all_n, kind_median, kind_n, break_minutes}
// opts = {onKind(key, kind), credit (footer text)}
PSV.tuning = function (root, D, opts) {
const {el, has, f, sgn, tile, cmp, legend, chart} = PS;
  const card = (title, sub) => { const c = el('section', 'card'); c.append(el('div', 'card-title', title)); c.querySelector('.card-title').style.marginBottom = '10px'; if (sub) c.append(el('p', 'psub', sub)); root.append(c); return c; };
  
  show(D);
  
  function show(D) {
    const R = D.tuning, S = D.summary, T = R.time, A = R.acc, M = D.all_median, K = D.kind_median;
    const day = new Date(R.date);
    root.replaceChildren();
  
    // header: name, facts, grand/upright switch
    const head = el('div', 'head'); const left = el('div');
    left.append(el('h1', '', R.name));
    left.append(el('div', 'meta', day.toLocaleDateString([], {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'})));
    const meta = [R.make !== 'Other' ? R.make : '', R.model && !R.name.includes(R.model) ? 'Model ' + R.model : '', R.serial ? 'Serial ' + R.serial : '',
      (R.style || 'Default') + ' style', 'A' + d3.format('~g')(R.cp), R.switching ? R.switching.toLowerCase() + ' note switching' : '',
      PS.clock(T.t0) + ' – ' + PS.clock(T.t1)].filter(Boolean).join(' · ');
    left.append(el('div', 'meta', meta));
    const tags = el('div', 'tagrow'); tags.style.marginTop = '8px';
    if (R.pitch_raise) tags.append(el('span', 'tag raise', 'Pitch raise'));
    if (D.old_copy) tags.append(el('span', 'tag', 'Earlier tuning (older copy of this file)'));
    if (R.stale_sessions) tags.append(el('span', 'tag', 'File reused: older readings ignored'));
    if (tags.children.length) left.append(tags);
    const kind = el('div', 'kind'); kind.append(document.createTextNode('Piano type'));
    const seg = el('div', 'chips');
    ['Grand', 'Upright'].forEach((k) => { const b = el('button', 'chip' + (R.kind === k ? ' on' : ''), k); b.type = 'button'; b.setAttribute('aria-pressed', R.kind === k);
      b.onclick = () => opts.onKind(S.key, R.kind === k && R.kind_set ? '' : k); seg.append(b); });
    kind.append(seg);
    if (!R.kind) kind.append(el('span', '', 'not set'));
    kind.setAttribute('data-html2canvas-ignore', '');
    head.append(left, kind); root.append(head);
    exportBar(R);
  
    // tiles
    const tiles = el('div', 'ps-tiles');
    tiles.append(tile('Active tuning time', PS.min(T.active), cmp(T.active, M.active, ' min', true)));
    tiles.append(tile('Clock time', PS.min(T.clock), T.breaks >= 1 ? Math.round(T.breaks) + ' min of breaks left out' : 'no breaks'));
    tiles.append(tile('Seconds per note', has(T.spn) ? T.spn + 's' : '—', cmp(T.spn, M.spn, 's', true)));
    if (A.measured) {
      tiles.append(tile('Average miss', f(A.mean_abs, 2) + '¢', cmp(A.mean_abs, M.mean_abs, '¢', true, 2)));
      tiles.append(tile('Within 2¢', A.p2 + '%', A.w2 + ' of ' + A.measured + ' notes · ' + cmp(A.p2, M.p2, '%', false)));
    }
    if (R.ihf) tiles.append(tile('Total stretch', f(R.ihf.range, 0) + '¢', R.ihf.lo.note + ' ' + sgn(R.ihf.lo.target, 0) + '¢ to ' + R.ihf.hi.note + ' ' + sgn(R.ihf.hi.target, 0) + '¢ · ' + cmp(R.ihf.range, M.stretch, '¢', null)));
    if (R.arr) tiles.append(tile('Arrived', sgn(R.arr.mean) + '¢', 'average from target · ' + R.arr.flat10 + ' notes more than 10¢ flat' + (has(R.arr.a4) ? ' · A4 ' + sgn(R.arr.a4) + '¢' : '')));
    root.append(tiles);
    if (K) { const n = el('p', 'note', `Compared with the median of all ${D.all_n} tunings. Among your ${D.kind_n} ${R.kind.toLowerCase()} tunings the median is ${Math.round(K.active)} min active, ${K.spn}s per note and ${f(K.mean_abs, 2)}¢ average miss.`); root.append(n); }
    root.append(el('div', 'ps-h', 'Pitch'));
  
    const names = R.notes.map((n) => n.note);
    // pitch chart
    {
      const c = card('Where each note started, its target, and where you left it',
        (R.arr ? 'Started is the reading taken before the pitch raise. ' : '') + 'Pitches are in cents from equal temperament, so the target line shows the stretch. "Left at" shows for notes measured during the tuning itself.');
      const items = [['Target', 'var(--ink)', 'line'], ['Left at', 'var(--acc)']]; if (R.arr) items.unshift(['Started at', 'var(--faint)']);
      c.append(legend(items));
      const vals = R.notes.flatMap((n) => [n.start, n.target, n.final]).filter(has);
      chart(c, 300, 'Starting pitch, target and final pitch for each note', {t: 22}, (g, w, h) => {
        const x = d3.scaleBand().domain(names).range([0, w]).padding(0.2), y = d3.scaleLinear().domain(d3.extent(vals)).nice().range([h, 0]);
        PS.gridY(g, y, w, (v) => (v > 0 ? '+' : '') + v);
        PS.keyAxis(g, x, names, h);
        const cx = (n) => x(n.note) + x.bandwidth() / 2, rad = Math.max(2, Math.min(4, x.bandwidth() / 2));
        g.append('path').datum(R.notes).attr('d', d3.line().x(cx).y((n) => y(n.target))).style('fill', 'none').style('stroke', 'var(--ink)').style('stroke-width', 2);
        g.append('g').selectAll('circle').data(R.notes.filter((n) => has(n.start))).join('circle').attr('cx', cx).attr('cy', (n) => y(n.start)).attr('r', rad).style('fill', 'var(--faint)');
        g.append('g').selectAll('circle').data(R.notes.filter((n) => has(n.final))).join('circle').attr('cx', cx).attr('cy', (n) => y(n.final)).attr('r', rad)
          .style('fill', (n) => (n.misread ? 'var(--surface)' : 'var(--acc)')).style('stroke', (n) => (n.misread ? 'var(--bad)' : 'none')).style('stroke-width', 1.5);
        PS.hover(g.append('g').selectAll('rect').data(R.notes).join('rect').attr('x', (n) => x(n.note) - x.step() * x.padding() / 2).attr('width', x.step()).attr('y', 0).attr('height', h).style('fill', 'transparent'),
          (n) => `<b>${n.note}</b> <span class="m">${n.section}</span><br>Target ${sgn(n.target)}¢` + (has(n.start) ? `<br>Started ${sgn(n.start)}¢` : '') + (has(n.final) ? `<br>Left at ${sgn(n.final)}¢ (${sgn(n.off)}¢ off)` : '<br><span class="m">No reading after tuning</span>') + (n.misread ? '<br><span class="m">Likely a mis-read · left out of averages</span>' : ''));
      });
    }
    if (A.measured) {
      const c = card('How far each note ended up from target', 'Left at minus target. The shaded band is ±2¢; bars past it are red.');
      const lim = Math.max(3, Math.ceil(d3.max(R.notes, (n) => (has(n.off) ? Math.abs(n.off) : 0))));
      chart(c, 210, 'Cents each note was left above or below target', {t: 22}, (g, w, h) => {
        const x = d3.scaleBand().domain(names).range([0, w]).padding(0.2), y = d3.scaleLinear().domain([-lim, lim]).nice().range([h, 0]);
        g.append('rect').attr('x', 0).attr('width', w).attr('y', y(2)).attr('height', y(-2) - y(2)).style('fill', 'var(--good)').style('opacity', 0.1);
        PS.gridY(g, y, w, (v) => (v > 0 ? '+' : '') + v);
        PS.keyAxis(g, x, names, h);
        g.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--line-2)');
        const bars = g.append('g').selectAll('rect').data(R.notes.filter((n) => has(n.off))).join('rect').attr('x', (n) => x(n.note)).attr('width', Math.max(1, x.bandwidth()))
          .attr('y', (n) => y(Math.max(0, n.off))).attr('height', (n) => Math.max(1, Math.abs(y(n.off) - y(0)))).attr('rx', Math.min(2, x.bandwidth() / 3))
          .style('fill', (n) => (n.misread ? 'none' : Math.abs(n.off) > 2 ? 'var(--bad)' : 'var(--acc)'))
          .style('stroke', (n) => (n.misread ? 'var(--bad)' : 'none')).style('stroke-dasharray', '3 2').style('stroke-width', 1.5);
        PS.hover(g.append('g').selectAll('rect').data(R.notes.filter((n) => has(n.off))).join('rect').attr('x', (n) => x(n.note) - x.step() * x.padding() / 2).attr('width', x.step()).attr('y', 0).attr('height', h).style('fill', 'transparent'),
          (n) => `<b>${n.note}</b> ${sgn(n.off)}¢ from target` + (n.misread ? '<br><span class="m">Likely a mis-read · left out of averages</span>' : ''));
      });
      const miss = R.notes.filter((n) => !has(n.off)).map((n) => n.note);
      if (miss.length) c.append(el('p', 'note', 'No reading after tuning for ' + miss.join(', ') + ', so they are left out of every accuracy number.'));
      const bad = R.notes.filter((n) => n.misread);
      if (bad.length) c.append(el('p', 'note', 'Outlined bars: ' + bad.map((n) => `${n.note} (${sgn(n.off)}¢)`).join(', ') + ` ${bad.length > 1 ? 'are' : 'is'} ${(window.PSA && PSA.MISREAD) || 20}¢ or more from target, which usually means Pianoscope caught a stray note or overtone after you finished. Still shown here, but left out of every accuracy number.`));
      const tb = el('table', 'ps'); tb.innerHTML = '<thead><tr><th>Section</th><th class="num">Notes</th><th class="num">Avg miss</th><th class="num">Within 1¢</th><th class="num">Within 2¢</th><th class="num">Lean</th><th class="num">Largest</th></tr></thead>';
      const tbody = el('tbody');
      PS.SEC.concat(['All']).forEach((s) => { const a = s === 'All' ? A : R.acc_sec[s]; if (!a || !a.measured) return;
        const tr = el('tr'); tr.innerHTML = `<td>${s === 'All' ? '<b>All</b>' : s}</td><td class="num">${a.measured}</td><td class="num">${f(a.mean_abs, 2)}¢</td><td class="num">${a.p1}%</td><td class="num">${a.p2}%</td><td class="num">${sgn(a.lean, 2)}¢</td><td class="num">${f(a.max)}¢ ${a.max_note}</td>`; tbody.append(tr); });
      tb.append(tbody); const sc = el('div', 'tscroll'); sc.style.marginTop = '12px'; sc.append(tb); c.append(sc);
    }
  
    // time
    root.append(el('div', 'ps-h', 'Time'));
    {
      const c = card('Timeline', `Gray is measuring and pitch raising; colors are the fine-tuning pass by section. Hatched spans are breaks (no readings for over ${D.break_minutes} minutes) and don’t count toward active time.`);
      c.append(legend([['Measure / pitch raise', 'var(--faint)', 'sq'], ['Bass', PS.secColor.Bass, 'sq'], ['Middle', PS.secColor.Middle, 'sq'], ['Treble', PS.secColor.Treble, 'sq']]));
      chart(c, 74, 'Timeline of the tuning in minutes', {t: 4, l: 8, r: 8, b: 26}, (g, w, h, svg) => {
        const t0 = T.t0, bh = 36;
        const x = d3.scaleLinear().domain([0, (T.t1 - t0) / 60]).range([0, w]);
        const pat = svg.append('defs').append('pattern').attr('id', 'hatch').attr('width', 6).attr('height', 6).attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)');
        pat.append('rect').attr('width', 6).attr('height', 6).style('fill', 'var(--surface-3)'); pat.append('line').attr('x1', 0).attr('y1', 0).attr('x2', 0).attr('y2', 6).style('stroke', 'var(--line-2)').style('stroke-width', 3);
        g.append('rect').attr('width', w).attr('height', bh).attr('rx', 4).style('fill', 'var(--surface-3)');
        const segs = R.segs.map((s) => ({...s, kind: 'seg'})).concat(R.breaks.map((b) => ({phase: 'Break', from: b.from, to: b.to, kind: 'break', b})));
        const rects = g.append('g').selectAll('rect').data(segs).join('rect').attr('x', (s) => x((s.from - t0) / 60)).attr('width', (s) => Math.max(1.5, x((s.to - t0) / 60) - x((s.from - t0) / 60) - 2))
          .attr('height', bh).attr('rx', 3).style('fill', (s) => (s.kind === 'break' ? 'url(#hatch)' : PS.secColor[s.phase] || 'var(--faint)'));
        PS.hover(rects, (s) => `<b>${s.phase}</b><br>${PS.clock(s.from)} – ${PS.clock(s.to)} · ${f((s.to - s.from) / 60)} min` + (s.kind === 'break' ? '<br><span class="m">Not counted</span>' : ''));
        PS.axisX(g, x, bh + 2, d3.axisBottom(x).ticks(Math.max(3, Math.floor(w / 90))).tickFormat((v) => v + ' min'));
        g.select('.domain').remove();
      });
      const tb = el('table', 'ps'); tb.innerHTML = '<thead><tr><th>Step</th><th class="num">Minutes</th><th class="num">Notes</th><th class="num">Sec / note</th><th class="num">Your median</th></tr></thead>';
      const body = el('tbody'); const add = (a, b, c2, d, e) => { const tr = el('tr'); tr.innerHTML = `<td>${a}</td><td class="num">${b}</td><td class="num">${c2}</td><td class="num">${d}</td><td class="num">${e}</td>`; body.append(tr); };
      if (T.measure) add('Measure inharmonicity', f(T.measure), R.ih.length, '—', '—');
      if (T.raise) add('Pitch raise', f(T.raise), R.notes.filter((n) => has(n.start)).length || '—', '—', '—');
      const mk = {Bass: 'spn_bass', Middle: 'spn_mid', Treble: 'spn_treble'};
      R.sections.forEach((s) => add(s.section, f(s.minutes), s.notes, s.spn + 's', has(M[mk[s.section]]) ? Math.round(M[mk[s.section]]) + 's' : '—'));
      if (T.setup >= 0.1) add('Setup between steps', f(T.setup), '—', '—', '—');
      add('<b>Active total</b>', '<b>' + f(T.active) + '</b>', R.per_note.length, has(T.spn) ? T.spn + 's' : '—', has(M.spn) ? Math.round(M.spn) + 's' : '—');
      tb.append(body); const sc = el('div', 'tscroll'); sc.style.marginTop = '12px'; sc.append(tb); c.append(sc);
      if (R.breaks.length) {
        const p = el('div', 'brk'); p.innerHTML = '<b>Breaks left out</b><br>' + R.breaks.map((b) => `${PS.clock(b.from)} – ${PS.clock(b.to)}: ${Math.round(b.minutes)} min ${PS.esc(b.where)}`).join('<br>');
        c.append(p);
        if (R.breaks.some((b) => b.where.startsWith('during'))) c.append(el('p', 'note', `A note tuned right after a break is counted at this tuning’s median (${Math.round(T.median_note)}s) instead of the whole gap.`));
      }
      if (T.raise) c.append(el('p', 'note', 'Pianoscope saves no per-note times during a pitch raise, so the whole raise counts as active time.'));
    }
    if (R.per_note.length) {
      const c = card('Time per note, in the order you tuned', 'Seconds from the previous note’s final reading to this one’s. Faded bars are notes right after a break, counted at the median.');
      c.append(legend([['Bass', PS.secColor.Bass, 'sq'], ['Middle', PS.secColor.Middle, 'sq'], ['Treble', PS.secColor.Treble, 'sq']]));
      const P = R.per_note, ymax = Math.min(d3.max(P, (p) => p.secs), Math.max(120, d3.quantile(P.map((p) => p.secs).sort(d3.ascending), 0.97) * 1.2));
      chart(c, 220, 'Seconds spent on each note in tuning order', {t: 12}, (g, w, h) => {
        const x = d3.scaleBand().domain(P.map((p) => p.order)).range([0, w]).padding(0.15), y = d3.scaleLinear().domain([0, ymax]).nice().range([h, 0]);
        PS.gridY(g, y, w, (v) => v + 's', 4);
        PS.axisX(g, x, h, d3.axisBottom(x).tickValues(P.filter((p, i) => i === 0 || p.section !== P[i - 1].section).map((p) => p.order)).tickFormat((o) => P[o - 1].note));
        g.append('g').selectAll('rect').data(P).join('rect').attr('x', (p) => x(p.order)).attr('width', Math.max(1, x.bandwidth()))
          .attr('y', (p) => y(Math.min(p.secs, ymax))).attr('height', (p) => Math.max(1, h - y(Math.min(p.secs, ymax)))).attr('rx', Math.min(2, x.bandwidth() / 3))
          .style('fill', (p) => PS.secColor[p.section]).style('opacity', (p) => (p.after_break ? 0.35 : 1));
        PS.hover(g.append('g').selectAll('rect').data(P).join('rect').attr('x', (p) => x(p.order)).attr('width', x.step()).attr('y', 0).attr('height', h).style('fill', 'transparent'),
          (p) => `<b>${p.note}</b> <span class="m">#${p.order} · ${p.section}</span><br>${Math.round(p.secs)} seconds` + (p.after_break ? '<br><span class="m">Right after a break: counted at the median</span>' : '') + `<br><span class="m">Final reading ${PS.clock(p.at)}</span>`);
      });
      const slow = P.filter((p) => !p.after_break).sort((a, b) => b.secs - a.secs).slice(0, 5);
      c.append(el('p', 'note', 'Longest notes: ' + slow.map((p) => `${p.note} (${Math.round(p.secs)}s)`).join(', ') + '.'));
    }
  
    // inharmonicity
    if (R.ihf) {
      const F = R.ihf;
      root.append(el('div', 'ps-h', 'Inharmonicity'));
      const c = card('Inharmonicity by string', 'Pianoscope’s measured coefficient B for each string, ×10,000 on a log scale. Higher B means sharper overtones and more stretch.');
      const hasStr = R.ih.some((x) => x.string);
      const leg = hasStr ? [['Wound strings', 'var(--s-bass)'], ['Plain strings', 'var(--faint)'], ['Off the trend', 'var(--bad)']] : [['Measured strings', 'var(--s-bass)'], ['Off the trend', 'var(--bad)']];
      if (R.ih_fit && R.ih_fit.length) leg.push(['Pianoscope’s fitted curve', 'var(--ink)', 'line']);
      c.append(legend(leg));
      const odd = new Set(F.odd), pts = R.ih.filter((r) => names.includes(r.note));
      chart(c, 280, 'Inharmonicity for each measured string, log scale', {t: 22}, (g, w, h) => {
        const x = d3.scaleBand().domain(names).range([0, w]).padding(0.2);
        const fitPts = (R.ih_fit || []).filter((r) => names.includes(r.note));
        const ext = d3.extent(pts.concat(fitPts), (r) => r.B * 1e4), y = d3.scaleLog().domain([ext[0] / 1.4, ext[1] * 1.4]).range([h, 0]);
        PS.gridY(g, y, w, d3.format('~g'), [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200].filter((v) => v >= y.domain()[0] && v <= y.domain()[1]));
        PS.keyAxis(g, x, names, h);
        const cx = (r) => x(r.note) + x.bandwidth() / 2, rad = Math.max(2.5, Math.min(4, x.bandwidth() / 2));
        (hasStr ? ['wound', 'plain'] : [null]).forEach((k) => g.append('path').datum(pts.filter((r) => r.string === k)).attr('d', d3.line().x(cx).y((r) => y(r.B * 1e4)))
          .style('fill', 'none').style('stroke', k === 'plain' ? 'var(--faint)' : 'var(--s-bass)').style('stroke-width', 2).style('opacity', 0.6));
        if (fitPts.length) g.append('path').datum(fitPts).attr('d', d3.line().x(cx).y((r) => y(r.B * 1e4))).style('fill', 'none').style('stroke', 'var(--ink)')
          .style('stroke-width', 1.5).style('stroke-dasharray', '5 4').style('opacity', 0.8);
        PS.hover(g.append('g').selectAll('circle').data(pts).join('circle').attr('cx', cx).attr('cy', (r) => y(r.B * 1e4)).attr('r', (r) => (odd.has(r.note) ? rad + 1.5 : rad))
          .style('fill', (r) => (odd.has(r.note) ? 'var(--bad)' : r.string === 'plain' ? 'var(--faint)' : 'var(--s-bass)')).style('stroke', 'var(--surface)').style('stroke-width', 1.5),
          (r) => `<b>${r.note}</b> B = ${d3.format('.3f')(r.B * 1e4)}×10⁻⁴` + (r.string ? `<br><span class="m">${r.string} string${r.bridge ? ', ' + r.bridge + ' bridge' : ''}</span>` : '') + (odd.has(r.note) ? '<br>Off the trend of its neighbors' : ''));
      });
      const ul = el('ul', 'find'); const li = (h) => { const x = el('li'); x.innerHTML = h; ul.append(x); };
      const B4 = (b) => d3.format('.2f')(b * 1e4) + '×10⁻⁴';
      li(`Lowest at <b>${F.min.note}</b> (<b>${B4(F.min.B)}</b>), the cleanest part of the scale.` + (has(F.b_a4) ? ` A4 is ${d3.format('.2f')(F.b_a4)}×10⁻⁴.` : ''));
      if (F.bass_top) li(`The low bass is <b>${f(F.ratio)}×</b> higher, peaking at <b>${F.bass_top.note}</b>, which is why the target sits at <b>${sgn(F.lo.target)}¢</b> on ${F.lo.note}.`);
      if (F.br) li(`Crossing the bridge break (<b>${F.br[0].note}→${F.br[1].note}</b>) B changes <b>${f(F.br[1].B / F.br[0].B)}×</b>.`);
      if (F.wd) li(`From the last wound string to the first plain one (<b>${F.wd[0].note}→${F.wd[1].note}</b>) it changes <b>${f(F.wd[1].B / F.wd[0].B)}×</b>.`);
      if (has(F.oct)) li(`Through the treble B grows about <b>${f(F.oct)}×</b> per octave (C4 to C7), taking the target to <b>${sgn(F.hi.target)}¢</b> at ${F.hi.note}. Total stretch is <b>${f(F.range, 0)}¢</b>` + (has(M.stretch) ? ` (your median is ${Math.round(M.stretch)}¢).` : '.'));
      li(`Off the trend of their neighbors: <b>${F.odd.length ? F.odd.join(', ') : 'none'}</b>` + (F.odd.length ? '. Possibly a false string or a measurement hiccup.' : '.'));
      const Q = R.ihm;
      if (Q) li(`Pianoscope’s smoothed curve (dashed: two straight lines on this scale) has its bass and treble lines meet near <b>${Q.cross_note}</b>. From there it rises <b>${f(Q.bass_rise)}×</b> down to ${R.notes[0].note} and grows <b>${f(Q.treble_growth, 2)}×</b> per octave up through the treble` +
        (has(M.treble_growth) ? ` (your median is ${f(M.treble_growth, 2)}× per octave and a ${f(M.bass_rise)}× bass rise).` : '.'));
      c.append(ul);
      if (R.scale) {
        const sc = R.scale, bits = [];
        if (sc.wound) bits.push(`wound strings up to <b>${sc.wound}</b>`); if (sc.bridge) bits.push(`bass bridge up to <b>${sc.bridge}</b>`); if (sc.strut) bits.push(`first treble strut above <b>${sc.strut}</b>`);
        const pr = [has(sc.overpull) ? 'overpull ' + sc.overpull : '', has(sc.plain_limit) ? 'plain-string limit ' + sc.plain_limit : '', has(sc.wound_limit) ? 'wound-string limit ' + sc.wound_limit : ''].filter(Boolean);
        const p = el('p', 'note'); p.innerHTML = '<b>Scale</b> (entered for the pitch raise): ' + bits.join(', ') + '.' + (pr.length ? ' Pitch-raise settings: ' + pr.join(', ') + '.' : '');
        c.append(p);
      }
    }
    if (R.spectrum.length) tone(R, M, names);
    root.append(el('p', 'note', 'From ' + D.file + '. Bass is A0–C#3, middle D3–G5, treble G#5–C8.' + (opts.credit ? ' ' + opts.credit : '')));
  }
  // ---- PDF / image of the whole page, always in the light theme at a fixed 960px width so every copy looks the same
  function exportBar(R) {
    const bar = el('div', 'export'); bar.setAttribute('data-html2canvas-ignore', '');
    const err = el('span', 'err');
    const dd = new Date(R.date), ymd = dd.getFullYear() + '-' + String(dd.getMonth() + 1).padStart(2, '0') + '-' + String(dd.getDate()).padStart(2, '0');
    const base = (R.name + ' Tuning ' + ymd).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
    const mk = (label, cls, fn) => { const b = el('button', 'btn ' + cls, label); b.type = 'button';
      b.onclick = async () => { const t = b.textContent; b.disabled = true; b.textContent = 'Making…'; err.textContent = '';
        try { await fn(); } catch (e) { err.textContent = 'Could not make the file: ' + (e.message || e); } finally { b.disabled = false; b.textContent = t; } };
      return b; };
    bar.append(mk('Download PDF', 'btn-primary primary', async () => {
      const cv = await snap(); const w = cv.width / 2, h = cv.height / 2;
      const pdf = new window.jspdf.jsPDF({orientation: h > w ? 'portrait' : 'landscape', unit: 'pt', format: [w * 0.75, h * 0.75]});
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, w * 0.75, h * 0.75);
      save(pdf.output('blob'), base + '.pdf');
    }), mk('Download image (PNG)', '', async () => {
      const cv = await snap(); await new Promise((ok, bad) => cv.toBlob((b) => (b ? (save(b, base + '.png'), ok()) : bad(new Error('no image'))), 'image/png'));
    }), err);
    root.append(bar);
  }
  async function snap() {
    if (!window.html2canvas || !window.jspdf) throw new Error('still loading, try again in a moment');
    const doc = document.documentElement, theme = doc.dataset.theme;
    doc.dataset.theme = 'light'; root.classList.add('exporting'); PS.tipHide(); PS.redrawAll();
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 60)));
    try {
      return await html2canvas(root, {scale: 2, backgroundColor: getComputedStyle(document.body).backgroundColor, windowWidth: 1000, useCORS: true});
    } finally { doc.dataset.theme = theme; root.classList.remove('exporting'); PS.redrawAll(); }
  }
  function save(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  
  function tone(R, M, names) {
    root.append(el('div', 'ps-h', 'Tone'));
    const T = R.tone, tiles = el('div', 'ps-tiles');
    [['Bass', 'bright_bass'], ['Middle', 'bright_mid'], ['Treble', 'bright_treble']].forEach(([s, k]) => {
      if (has(T[s])) tiles.append(tile(s + ' brightness', f(T[s], 2), cmp(T[s], M[k], '', null, 2)));
    });
    if (has(T.fit)) tiles.append(tile('Overtone fit', f(T.fit, 2) + '¢', 'how closely overtones follow the curve · ' + cmp(T.fit, M.partial_fit, '¢', true, 2)));
    root.append(tiles);
    root.append(el('p', 'note', 'Brightness is the average overtone number, weighted by strength: 1.0 would be a pure fundamental, and higher means more energy in the upper partials. One reading per note through the phone mic at the start of the visit, so the room and phone position matter. Compare the same piano across visits more than different pianos.'));
  
    // heatmap
    const S = R.spectrum, NP = d3.max(S, (x) => x.amps.length);
    const c = card('Overtone strengths', 'Each column is a note, each row an overtone (partial 1 at the bottom). Darker means stronger, relative to that note’s strongest partial.');
    chart(c, 300, 'Strength of each overtone for each measured note', {t: 22, l: 40}, (g, w, h) => {
      const x = d3.scaleBand().domain(names).range([0, w]).padding(0.08), y = d3.scaleBand().domain(d3.range(1, NP + 1)).range([h, 0]).padding(0.08);
      PS.keyAxis(g, x, names, h);
      g.append('g').call(d3.axisLeft(y).tickValues([1, 4, 8, 12, 16, 20, 24].filter((v) => v <= NP)).tickSize(0)).call((a) => a.select('.domain').remove()).selectAll('text').attr('x', -6);
      const cells = S.filter((x0) => names.includes(x0.note)).flatMap((x0) => x0.amps.map((a, i) => ({note: x0.note, n: i + 1, a, bright: x0.bright}))).filter((d) => d.a >= 0.01);
      PS.hover(g.append('g').selectAll('rect').data(cells).join('rect').attr('x', (d) => x(d.note)).attr('width', x.bandwidth()).attr('y', (d) => y(d.n)).attr('height', y.bandwidth())
        .attr('rx', 1).style('fill', 'var(--s-bass)').style('opacity', (d) => 0.08 + 0.92 * Math.sqrt(d.a)),
        (d) => `<b>${d.note}</b> partial ${d.n}<br>${Math.round(d.a * 100)}% of the strongest<br><span class="m">Note brightness ${f(d.bright, 2)}</span>`);
    });
    const sec = (s) => S.filter((x0) => x0.section === s);
    const top = (s, k) => sec(s).slice().sort((a, b) => (k > 0 ? b.bright - a.bright : a.bright - b.bright)).slice(0, 3).map((x0) => x0.note).join(', ');
    c.append(el('p', 'note', `In the middle section the brightest notes are ${top('Middle', 1)} and the dullest ${top('Middle', -1)}. Big jumps between neighbors can point to hammers worth a look when voicing.`));
  
    // overtone pitch vs prediction
    const P = R.partials; if (!P.length) return;
    const c2 = card('Overtone pitches vs the inharmonicity curve', `How far each note’s measured overtones (partials 1–12) sit from where its inharmonicity number predicts, as an RMS in cents. Tall bars are strings whose overtones don’t line up, which is often a false string or a noisy reading. Tap a bar to see that note.`);
    const byNote = Object.fromEntries(P.map((p) => [p.note, p]));
    let sel = P.filter((p) => p.used >= 4).sort((a, b) => b.fit - a.fit)[0] || P[0];
    const fmax = Math.max(3, d3.max(P, (p) => p.fit));
    const pick = (p) => { sel = p; PS.redraw(fitChart); PS.redraw(detail); };
    const fitChart = chart(c2, 170, 'Overtone fit error per note', {t: 22}, (g, w, h) => {
      const x = d3.scaleBand().domain(names).range([0, w]).padding(0.2), y = d3.scaleLinear().domain([0, fmax]).nice().range([h, 0]);
      PS.gridY(g, y, w, (v) => v + '¢', 4); PS.keyAxis(g, x, names, h);
      g.append('g').selectAll('rect').data(P.filter((p) => names.includes(p.note))).join('rect').attr('x', (p) => x(p.note)).attr('width', Math.max(1, x.bandwidth()))
        .attr('y', (p) => y(p.fit)).attr('height', (p) => Math.max(1, h - y(p.fit))).attr('rx', Math.min(2, x.bandwidth() / 3))
        .style('fill', (p) => (p.note === sel.note ? 'var(--ink)' : p.fit > 3 ? 'var(--bad)' : 'var(--acc)'));
      PS.hover(g.append('g').selectAll('rect').data(P.filter((p) => names.includes(p.note))).join('rect').attr('x', (p) => x(p.note) - x.step() * x.padding() / 2).attr('width', x.step()).attr('y', 0).attr('height', h)
        .style('fill', 'transparent').style('cursor', 'pointer').on('click', (ev, p) => pick(p)), (p) => `<b>${p.note}</b> off the curve by ${f(p.fit, 2)}¢ RMS<br><span class="m">${p.used} partials compared · tap for detail</span>`, pick);
    });
    const head = el('p', 'note'); c2.append(head);
    c2.append(legend([['Predicted from B', 'var(--ink)', 'line'], ['Measured', 'var(--acc)'], ['Above partial 12 (not compared)', 'var(--faint)']]));
    const detail = chart(c2, 230, 'Measured and predicted overtone pitches for one note', {t: 12, b: 34}, (g, w, h) => {
      const p = sel; head.innerHTML = `<b>${p.note}</b>: overtones sit ${f(p.fit, 2)}¢ RMS from the curve (B = ${d3.format('.3f')(p.B * 1e4)}×10⁻⁴). Biggest gap at partial ${p.worst}.`;
      const pts = p.pts, x = d3.scaleLinear().domain([0.5, d3.max(pts, (d) => d.n) + 0.5]).range([0, w]);
      const y = d3.scaleLinear().domain(d3.extent(pts.flatMap((d) => [d.meas, d.pred]))).nice().range([h, 0]);
      PS.gridY(g, y, w, (v) => (v > 0 ? '+' : '') + v + '¢', 5);
      PS.axisX(g, x, h, d3.axisBottom(x).ticks(Math.min(pts.length, 12)).tickFormat(d3.format('d')));
      g.append('text').attr('x', w).attr('y', h + 30).attr('text-anchor', 'end').text('Partial');
      g.append('path').datum(pts).attr('d', d3.line().x((d) => x(d.n)).y((d) => y(d.pred))).style('fill', 'none').style('stroke', 'var(--ink)').style('stroke-width', 2);
      PS.hover(g.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (d) => x(d.n)).attr('cy', (d) => y(d.meas)).attr('r', 4.5)
        .style('fill', (d) => (d.in_fit ? 'var(--acc)' : 'var(--faint)')).style('stroke', 'var(--surface)').style('stroke-width', 1.5),
        (d) => `<b>${p.note}</b> partial ${d.n}<br>Measured ${sgn(d.meas)}¢ · predicted ${sgn(d.pred)}¢<br>Gap ${sgn(d.meas - d.pred)}¢`);
    });
  }
  
};

// rows = summaries (+ id); opts = {open(id), breakMinutes}
PSV.overview = function (root, filtersEl, rows, opts) {
  const ALL = rows, BREAK = opts.breakMinutes || 5;
const {el, has, f, sgn, tile, legend, chart, median} = PS;
  const F = {kind: 'All', period: 'All time'};
  const OPTS = {kind: ['All', 'Grand', 'Upright'], period: ['All time', 'Last 3 months', 'Last 30 days']};
  const LABEL = {kind: 'Type', period: 'When'};
  
  function filters() {
    const box = filtersEl; box.replaceChildren();
    Object.keys(OPTS).forEach((k) => {
      const g = el('div', 'grp'); g.append(el('span', '', LABEL[k]));
      OPTS[k].forEach((o) => { const b = el('button', 'chip' + (F[k] === o ? ' on' : ''), o); b.type = 'button'; b.setAttribute('aria-pressed', F[k] === o);
        b.onclick = () => { F[k] = o; filters(); draw(); }; g.append(b); });
      box.append(g);
    });
  }
  function pick() {
    const now = Date.now(), days = {'Last 3 months': 92, 'Last 30 days': 30}[F.period];
    return ALL.filter((r) => (F.kind === 'All' || r.kind === F.kind)
      && (!days || now - new Date(r.date) <= days * 864e5));
  }
  const card = (parent, title, sub) => { const c = el('section', 'card'); const t = el('div', 'card-title', title); t.style.marginBottom = '10px'; c.append(t); if (sub) c.append(el('p', 'psub', sub)); parent.append(c); return c; };
  const months = (rows) => d3.groups(rows, (r) => PS.monthKey(r.date)).sort((a, b) => d3.ascending(a[0], b[0]));
  const mdate = (k) => new Date(k + '-15T12:00:00');
  const tipRow = (r) => `<b>${PS.esc(r.name)}</b><br><span class="m">${PS.day(r.date)}${r.kind ? ' · ' + r.kind : ''}${r.pitch_raise ? ' · pitch raise' : ''}</span>`;
  
  // dots over time + monthly median line; series = [{label,color,rows,val}]
  function timeDots(parent, H, label, yfmt, series, opts = {}) {
    const all = series.flatMap((s) => s.rows.filter((r) => has(s.val(r))).map((r) => s.val(r)));
    if (!all.length) { parent.append(el('div', 'empty', 'No data for this filter.')); return; }
    const dates = series.flatMap((s) => s.rows.map((r) => new Date(r.date)));
    chart(parent, H, label, {l: 46, r: 16}, (g, w, h) => {
      const x = d3.scaleTime().domain(d3.extent(dates)).nice().range([0, w]);
      const y = d3.scaleLinear().domain([opts.zero ? 0 : d3.min(all) * 0.9, opts.cap ? Math.min(d3.max(all), opts.cap) : d3.max(all)]).nice().range([h, 0]);
      PS.gridY(g, y, w, yfmt, 5);
      PS.axisX(g, x, h, d3.axisBottom(x).ticks(Math.max(3, Math.floor(w / 90))).tickFormat(d3.timeFormat('%b')));
      series.forEach((s) => {
        const pts = s.rows.filter((r) => has(s.val(r)));
        if (s.line !== false) {
          const mm = months(pts).filter(([, rs]) => rs.length >= 2).map(([k, rs]) => ({d: mdate(k), v: median(rs.map(s.val)), n: rs.length}));
          g.append('path').datum(mm).attr('d', d3.line().x((p) => x(p.d)).y((p) => y(p.v))).style('fill', 'none').style('stroke', s.color).style('stroke-width', 2);
          PS.hover(g.append('g').selectAll('circle').data(mm).join('circle').attr('cx', (p) => x(p.d)).attr('cy', (p) => y(p.v)).attr('r', 4.5).style('fill', 'var(--surface)').style('stroke', s.color).style('stroke-width', 2),
            (p) => `<b>${p.d.toLocaleDateString([], {month: 'long', year: 'numeric'})}</b><br>${s.label ? s.label + ' ' : ''}median ${yfmt(p.v)} <span class="m">(${p.n} tunings)</span>`);
        }
        if (s.dots !== false) {
          const dots = g.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (r) => x(new Date(r.date))).attr('cy', (r) => y(Math.min(s.val(r), y.domain()[1])))
            .attr('r', 3.5).style('fill', s.color).style('opacity', 0.45).style('cursor', 'pointer').on('click', (ev, r) => { opts.open(r.id); });
          PS.hover(dots, (r) => tipRow(r) + `<br>${s.label ? s.label + ': ' : ''}${yfmt(s.val(r))}`);
        }
      });
    });
  }
  
  function groupTable(parent, rows, by, title) {
    const gs = d3.groups(rows, by).filter(([k, rs]) => k && rs.length >= 2).sort((a, b) => b[1].length - a[1].length);
    if (!gs.length) return;
    const tb = el('table', 'ps');
    tb.innerHTML = `<thead><tr><th>${title}</th><th class="num">Tunings</th><th class="num">Active min</th><th class="num">Sec/note</th><th class="num">Bass</th><th class="num">Middle</th><th class="num">Treble</th><th class="num">Avg miss</th><th class="num">Within 2¢</th><th class="num">Stretch</th><th class="num">Treble ×/oct</th><th class="num">Brightness</th></tr></thead>`;
    const body = el('tbody');
    gs.forEach(([k, rs]) => { const m = (key, d = 0) => { const v = median(rs.map((r) => r[key])); return has(v) ? Number(v).toFixed(d) : '—'; };
      const tr = el('tr'); tr.innerHTML = `<td>${PS.esc(k)}</td><td class="num">${rs.length}</td><td class="num">${m('active')}</td><td class="num">${m('spn')}s</td><td class="num">${m('spn_bass')}s</td><td class="num">${m('spn_mid')}s</td><td class="num">${m('spn_treble')}s</td><td class="num">${m('mean_abs', 2)}¢</td><td class="num">${m('p2')}%</td><td class="num">${m('stretch')}¢</td><td class="num">${m('treble_growth', 2)}</td><td class="num">${m('bright_mid', 2)}</td>`; body.append(tr); });
    tb.append(body); const sc = el('div', 'tscroll'); sc.append(tb); parent.append(sc);
  }
  
  function draw() {
    const rows = pick();
    root.replaceChildren();
    if (!rows.length) { root.append(el('div', 'empty', 'No tunings match these filters.')); return; }
    const med = (k) => median(rows.map((r) => r[k]));
    const hours = d3.sum(rows, (r) => r.active || 0) / 60, brk = d3.sum(rows, (r) => r.breaks || 0) / 60;
    const pr = rows.filter((r) => r.pitch_raise), plain = rows.filter((r) => !r.pitch_raise);
  
    // headline
    const tiles = el('div', 'ps-tiles');
    tiles.append(tile('Tunings', String(rows.length), `${PS.day(d3.min(rows, (r) => r.date))} – ${PS.day(d3.max(rows, (r) => r.date))}`));
    tiles.append(tile('Typical tuning', Math.round(median(plain.map((r) => r.active)) || med('active')) + ' min', 'median active time' + (pr.length ? ` without a pitch raise · ${Math.round(median(pr.map((r) => r.active)))} min with one (${pr.length})` : '')));
    tiles.append(tile('Seconds per note', Math.round(med('spn')) + 's', `bass ${Math.round(med('spn_bass'))}s · middle ${Math.round(med('spn_mid'))}s · treble ${Math.round(med('spn_treble'))}s`));
    tiles.append(tile('Average miss', f(med('mean_abs'), 2) + '¢', 'median across tunings, re-measured notes only'));
    tiles.append(tile('Within 2¢', Math.round(med('p2')) + '%', `within 1¢: ${Math.round(med('p1'))}%`));
    tiles.append(tile('Time tuning', f(hours, 1) + ' hr', brk >= 0.1 ? `${f(brk, 1)} hr of breaks left out` : 'no breaks found'));
    root.append(tiles);
  
    root.append(el('div', 'ps-h', 'Speed'));
    {
      const c = card(root, 'Active tuning time per tuning', `Each dot is a tuning (tap to open it); lines are monthly medians. Breaks over ${BREAK} minutes are left out.`);
      c.append(legend([['No pitch raise', 'var(--acc)'], ['Pitch raise', 'var(--s-raise)']]));
      timeDots(c, 260, 'Active minutes per tuning over time', (v) => Math.round(v) + ' min',
        [{label: 'No pitch raise', color: 'var(--acc)', rows: plain, val: (r) => r.active}, {label: 'Pitch raise', color: 'var(--s-raise)', rows: pr, val: (r) => r.active, line: pr.length >= 4}], {zero: true});
    }
    {
      const c = card(root, 'Seconds per note by section', 'Monthly medians of the fine-tuning pass. Lower is faster.');
      c.append(legend(PS.SEC.map((s) => [s, PS.secColor[s], 'line'])));
      timeDots(c, 240, 'Median seconds per note by section per month', (v) => Math.round(v) + 's',
        [['Bass', 'spn_bass'], ['Middle', 'spn_mid'], ['Treble', 'spn_treble']].map(([s, k]) => ({label: s, color: PS.secColor[s], rows, val: (r) => r[k], dots: false})), {zero: true});
    }
    root.append(el('div', 'ps-h', 'Accuracy'));
    {
      const c = card(root, 'Average miss per tuning', 'How far re-measured notes were left from target, on average. Lower is better; the line is the monthly median.');
      timeDots(c, 240, 'Average cents from target per tuning over time', (v) => f(v, 2) + '¢', [{label: 'Average miss', color: 'var(--acc)', rows, val: (r) => r.mean_abs}], {zero: true});
    }
    {
      const two = el('div', 'two'); root.append(two);
      const c = card(two, 'Miss by section', 'Median of each tuning’s average miss in that section.');
      const data = [['Bass', 'miss_bass'], ['Middle', 'miss_mid'], ['Treble', 'miss_treble']].map(([s, k]) => ({s, v: median(rows.map((r) => r[k]))})).filter((d) => has(d.v));
      chart(c, 170, 'Median miss by section', {l: 64, r: 48, b: 10, t: 6}, (g, w, h) => {
        const y = d3.scaleBand().domain(data.map((d) => d.s)).range([0, h]).padding(0.35), x = d3.scaleLinear().domain([0, d3.max(data, (d) => d.v) * 1.1]).range([0, w]);
        g.append('g').selectAll('rect').data(data).join('rect').attr('y', (d) => y(d.s)).attr('height', y.bandwidth()).attr('x', 0).attr('width', (d) => x(d.v)).attr('rx', 4).style('fill', (d) => PS.secColor[d.s]);
        g.append('g').selectAll('text').data(data).join('text').attr('x', -8).attr('y', (d) => y(d.s) + y.bandwidth() / 2 + 4).attr('text-anchor', 'end').attr('class', 'lbl').text((d) => d.s);
        g.append('g').selectAll('text').data(data).join('text').attr('x', (d) => x(d.v) + 6).attr('y', (d) => y(d.s) + y.bandwidth() / 2 + 4).attr('class', 'lbl').text((d) => f(d.v, 2) + '¢');
      });
      const c2 = card(two, 'Speed vs accuracy', 'Each dot is a tuning. Is faster costing accuracy?');
      const pts = rows.filter((r) => has(r.spn) && has(r.mean_abs));
      chart(c2, 170, 'Seconds per note against average miss', {l: 46, b: 30, t: 6}, (g, w, h) => {
        const x = d3.scaleLinear().domain(d3.extent(pts, (r) => r.spn)).nice().range([0, w]), y = d3.scaleLinear().domain([0, d3.max(pts, (r) => r.mean_abs)]).nice().range([h, 0]);
        PS.gridY(g, y, w, (v) => v + '¢', 4);
        PS.axisX(g, x, h, d3.axisBottom(x).ticks(5).tickFormat((v) => v + 's'));
        PS.hover(g.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (r) => x(r.spn)).attr('cy', (r) => y(r.mean_abs)).attr('r', 4)
          .style('fill', 'var(--acc)').style('opacity', 0.55).style('cursor', 'pointer').on('click', (ev, r) => { opts.open(r.id); }),
          (r) => tipRow(r) + `<br>${r.spn}s per note · ${f(r.mean_abs, 2)}¢ average miss`);
        if (pts.length > 5) { const r = d3.mean(pts, (p) => p.spn), s = d3.mean(pts, (p) => p.mean_abs);
          const cov = d3.sum(pts, (p) => (p.spn - r) * (p.mean_abs - s)), vx = d3.sum(pts, (p) => (p.spn - r) ** 2), vy = d3.sum(pts, (p) => (p.mean_abs - s) ** 2);
          const corr = cov / Math.sqrt(vx * vy); const txt = Math.abs(corr) < 0.2 ? 'No real link between speed and accuracy' : corr > 0 ? 'Slower tunings tend to miss more (likely harder pianos)' : 'Faster tunings tend to miss more';
          c2.dataset.note = txt; }
      });
      if (c2.dataset.note) c2.append(el('p', 'note', c2.dataset.note + '.'));
    }
  
    root.append(el('div', 'ps-h', 'Pianos'));
    {
      const c = card(root, 'Stretch vs inharmonicity', 'Each dot is a piano: inharmonicity at A4 against total stretch from the lowest to the highest note. Shorter scales sit up and to the right.');
      c.append(legend([['Grand', 'var(--s-bass)'], ['Upright', 'var(--s-mid)'], ['Not set', 'var(--faint)']]));
      const pts = rows.filter((r) => has(r.b_a4) && has(r.stretch));
      const col = (r) => (r.kind === 'Grand' ? 'var(--s-bass)' : r.kind === 'Upright' ? 'var(--s-mid)' : 'var(--faint)');
      chart(c, 260, 'Inharmonicity at A4 against total stretch', {l: 46, b: 34}, (g, w, h) => {
        const ex = d3.extent(pts, (r) => r.b_a4), x = d3.scaleLog().domain([ex[0] / 1.1, ex[1] * 1.1]).range([0, w]), y = d3.scaleLinear().domain(d3.extent(pts, (r) => r.stretch)).nice().range([h, 0]);
        PS.gridY(g, y, w, (v) => v + '¢', 5);
        PS.axisX(g, x, h, d3.axisBottom(x).tickValues([2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20].filter((v) => v >= x.domain()[0] && v <= x.domain()[1])).tickFormat(d3.format('~g')));
        g.append('text').attr('x', w).attr('y', h + 30).attr('text-anchor', 'end').text('B at A4 (×10⁻⁴)');
        PS.hover(g.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (r) => x(r.b_a4)).attr('cy', (r) => y(r.stretch)).attr('r', 4.5)
          .style('fill', col).style('opacity', 0.75).style('stroke', 'var(--surface)').style('stroke-width', 1.5).style('cursor', 'pointer').on('click', (ev, r) => { opts.open(r.id); }),
          (r) => tipRow(r) + `<br>B at A4 ${f(r.b_a4, 2)} · stretch ${f(r.stretch, 0)}¢`);
      });
    }
    {
      const c = card(root, 'Tone brightness', 'Average overtone number in the middle section (D3–G5), weighted by strength: higher is brighter. From one reading per note through the phone mic, so treat small differences loosely.');
      const pts = rows.filter((r) => has(r.bright_mid)).sort((a, b) => b.bright_mid - a.bright_mid);
      const list = (xs, label) => { const d = el('div'); d.append(el('div', 'card-title', label)); d.querySelector('.card-title').style.cssText = 'font-size:14px;margin:6px 0';
        const tb = el('table', 'ps'); const body = el('tbody');
        xs.forEach((r) => { const tr = el('tr', 'click'); tr.onclick = () => { opts.open(r.id); };
          tr.innerHTML = `<td style="white-space:normal">${PS.esc(r.name)}</td><td>${r.kind || '—'}</td><td class="num">${f(r.bright_mid, 2)}</td>`; body.append(tr); });
        tb.append(body); d.append(tb); return d; };
      const two = el('div', 'two'); two.append(list(pts.slice(0, 5), 'Brightest'), list(pts.slice(-5).reverse(), 'Darkest')); c.append(two);
      c.append(el('p', 'note', `Median ${f(median(pts.map((r) => r.bright_mid)), 2)} across ${pts.length} tunings. Bass ${f(med('bright_bass'), 2)}, treble ${f(med('bright_treble'), 2)}.`));
    }
    { const c = card(root, 'By piano type', 'Medians. Set a piano’s type on its tuning page if it’s missing.'); groupTable(c, rows, (r) => r.kind || 'Not set', 'Type'); }
    { const c = card(root, 'By make', 'Makes with at least two tunings. Medians.'); groupTable(c, rows, (r) => r.make, 'Make'); }
    { const c = card(root, 'By note switching', 'How Pianoscope moved between notes during the tuning. Medians; small groups are only a hint.'); groupTable(c, rows, (r) => r.switching, 'Switching'); }
    { const c = card(root, 'By month', 'Medians.'); groupTable(c, rows.slice().sort((a, b) => d3.descending(a.date, b.date)), (r) => PS.monthLabel(PS.monthKey(r.date)), 'Month'); }
  
    root.append(el('div', 'ps-h', 'Every tuning'));
    allTable(rows);
    const m = el('section', 'card method');
    m.innerHTML = `<b>How these are worked out.</b> <b>Active time</b> adds up measuring, any pitch raise, and the fine-tuning pass, leaving out every break of more than ${BREAK} minutes with no readings. A note tuned right after a break counts at that tuning’s median time per note. <b>Seconds per note</b> is the time between one note’s final reading and the next, during the fine pass. <b>Accuracy</b> only uses notes re-measured during the tuning itself, and leaves out any note whose last reading is 20¢ or more from target: that is almost always Pianoscope catching a stray note or overtone after you finished (those still show, outlined, on the tuning page). Bass is A0–C#3, middle D3–G5, treble G#5–C8. Piano type is guessed from the name when it can be, and you can set it on each tuning page.`;
    root.append(m);
  }
  
  let sortKey = 'date', sortDir = -1;
  function allTable(rows) {
    const c = el('section', 'card flush'); root.append(c);
    const cols = [['date', 'Date'], ['name', 'Piano'], ['kind', 'Type'], ['active', 'Active', 'num'], ['clock', 'Clock', 'num'], ['spn', 'Sec/note', 'num'],
      ['spn_bass', 'Bass', 'num'], ['spn_mid', 'Mid', 'num'], ['spn_treble', 'Treble', 'num'], ['mean_abs', 'Miss ¢', 'num'], ['p2', '≤2¢', 'num'], ['stretch', 'Stretch', 'num'], ['bright_mid', 'Bright', 'num']];
    const tb = el('table', 'ps'); const hr = el('tr');
    cols.forEach(([k, t, cl]) => { const th = el('th', 'sort ' + (cl || ''), t + (sortKey === k ? (sortDir > 0 ? ' ↑' : ' ↓') : '')); th.tabIndex = 0;
      const go = () => { sortDir = sortKey === k ? -sortDir : (k === 'name' || k === 'kind' ? 1 : -1); sortKey = k; c.remove(); allTable(rows); root.append(root.querySelector('.method')); };
      th.onclick = go; th.onkeydown = (e) => { if (e.key === 'Enter') go(); }; hr.append(th); });
    const thead = el('thead'); thead.append(hr); tb.append(thead);
    const body = el('tbody');
    rows.slice().sort((a, b) => { const x = a[sortKey], y = b[sortKey]; if (!has(x)) return 1; if (!has(y)) return -1; return (x > y ? 1 : x < y ? -1 : 0) * sortDir; }).forEach((r) => {
      const tr = el('tr', 'click'); tr.onclick = () => { opts.open(r.id); };
      tr.innerHTML = `<td>${new Date(r.date).toLocaleDateString([], {month: 'numeric', day: 'numeric', year: '2-digit'})}</td><td style="white-space:normal;min-width:180px">${PS.esc(r.name)}${r.pitch_raise ? ' <span class="tag raise" style="font-size:11px;padding:1px 7px">PR</span>' : ''}</td><td>${r.kind || '—'}</td>
        <td class="num">${f(r.active, 0)}</td><td class="num">${f(r.clock, 0)}</td><td class="num">${has(r.spn) ? r.spn : '—'}</td><td class="num">${has(r.spn_bass) ? r.spn_bass : '—'}</td><td class="num">${has(r.spn_mid) ? r.spn_mid : '—'}</td><td class="num">${has(r.spn_treble) ? r.spn_treble : '—'}</td>
        <td class="num">${f(r.mean_abs, 2)}</td><td class="num">${has(r.p2) ? r.p2 + '%' : '—'}</td><td class="num">${f(r.stretch, 0)}</td><td class="num">${f(r.bright_mid, 2)}</td>`;
      body.append(tr); });
    tb.append(body); const sc = el('div', 'tscroll'); sc.append(tb); c.append(sc);
  }
  
  
  filters(); draw();
};
})();
