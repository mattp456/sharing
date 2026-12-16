// JavaScript port of pianoscope_analysis.py, for the public Tuning Report site (mattponio.com/pianoscope),
// which does everything in the visitor's browser. Same rules, same output shape, so the shared page code
// (pianoscope_views.js) draws both. Keep the two in step: test/pianoscope_parity.mjs compares them on real files.
(function (root) {
'use strict';
const MISREAD = 20; // cents: final reading this far from target = mis-read, charted but not averaged
const MIN_RAISE = 300; // seconds: a raise pass shorter than this wasn't a pitch raise (real ones take 11+ min)
const BREAK = 300, SESSION_SPLIT = 6 * 3600, PARTIALS_SHOWN = 24, FIT_PARTIALS = 12;
const APPLE = Date.UTC(2001, 0, 1);
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = {Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#'};
const SECTIONS = ['Low', 'Middle', 'High'];
const MAKES = ['Kawai', 'Shigeru Kawai', 'Yamaha', 'Steinway', 'Baldwin', 'Boston', 'Young Chang', 'Hallet Davis',
  'Wurlitzer', 'Cable Nelson', 'Charles Walter', 'Story and Clark', 'Kohler & Campbell', 'Schulze Pollman',
  'Samick', 'Cristofori', 'Chickering', 'Everett', 'Mehlin', 'Weinbach', 'Wellington', 'Kimball', 'Stein',
  'Anelli', 'Mason', 'Petrof', 'Bösendorfer', 'Bechstein', 'Fazioli', 'Pearl River', 'Ritmuller', 'Essex',
  'Estonia', 'Seiler', 'Schimmel', 'Sauter', 'Knabe', 'Weber', 'Hamilton', 'Gulbransen', 'Lowrey', 'Sohmer'];
const MAKE_FIX = {Tamaha: 'Yamaha'};
const GRAND_HINT = /\b(grand|GL-?\d|GM-?\d|GX-?\d|GS-?\d|KG-?\d|RX-?\d|GE-?\d|SK-?\d|GB1K?|DGB1K?|GC\d|GH1|C[1-7]X?|G[1-7]|GP\d*|PG-?\d+|G-\d+|KCG|CRG|Steinway [MOBLAD]|Baldwin M)\w*\b/i;
const UPRIGHT_HINT = /\b(upright|console|spinet|studio|K-?\d+E?|\d{3}[NM]|ST-?1|CE-?\d|U[1-3]|UP-?\d|SU-?\d|CN\d+|Acrosonic|1520)\w*\b/i;

const midi = (n) => { const m = /^([A-G][#b]?)(-?\d)$/.exec(n || ''); if (!m) return null; const nm = FLATS[m[1]] || m[1]; return 12 * (+m[2] + 1) + NAMES.indexOf(nm); };
const BASS_TOP = midi('C#3'), MID_TOP = midi('G5');
const section = (n) => { const k = midi(n); return k <= BASS_TOP ? 'Low' : k <= MID_TOP ? 'Middle' : 'High'; };
const iso = (s) => new Date(APPLE + s * 1000).toISOString();
// Python's round() goes to the even neighbor on an exact .5; match it so both sites show the same numbers.
const rint = (x) => { const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r; };
// Like Python, round the exact binary value (toFixed does), with exact ties going to the even neighbor.
const round = (v, d) => { if (v === null || v === undefined) return null; const f = Math.pow(10, d), x = v * f;
  // an exact tie needs v to be a multiple of 2^-(d+1), which multiplying by a power of two tests exactly
  return Number.isInteger(v * Math.pow(2, d + 1)) && Math.abs(x % 1) === 0.5 ? rint(x) / f : Number(v.toFixed(d)); };
const r1 = (v) => round(v, 1), r2 = (v) => round(v, 2);
const median = (a) => { const v = a.slice().sort((x, y) => x - y); const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
// Neumaier-compensated sum, as Python 3.12+'s sum() does for floats.
const sum = (a) => { let s = 0, c = 0; for (const x of a) { const t = s + x; c += Math.abs(s) >= Math.abs(x) ? (s - t) + x : (x - t) + s; s = t; } return s + c; };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function pianoInfo(name, manufacturer, model) {
  const raw = (name || '').trim();
  const clean = raw;
  let words = clean;
  for (const [bad, good] of Object.entries(MAKE_FIX)) words = words.replace(new RegExp('\\b' + bad + '\\b', 'g'), good);
  let make = null;
  for (const m of MAKES.slice().sort((a, b) => b.length - a.length)) {
    if (new RegExp('\\b' + esc(m) + '\\b', 'i').test(words)) { make = m === 'Shigeru Kawai' ? 'Kawai' : m; break; }
  }
  if (!make && /\bShigeru\b/.test(words)) make = 'Kawai';
  const man = (manufacturer || '').trim();
  if (man) { const hit = MAKES.slice().sort((a, b) => b.length - a.length).filter((m) => new RegExp('\\b' + esc(m) + '\\b', 'i').test(man));
    make = hit.length ? (hit[0] === 'Shigeru Kawai' ? 'Kawai' : hit[0]) : man; }
  const mdl = (model || '').trim();
  if (mdl) words = (man + ' ' + mdl + ' ' + words).trim();
  const kind = GRAND_HINT.test(words) ? 'Grand' : UPRIGHT_HINT.test(words) ? 'Upright' : null;
  return {make: make || 'Other', kind, label: clean || raw};
}

function analyze(d, noRaise = false) {
  const tpts = ((d.tuning || {}).points) || [];
  if (!tpts.length) throw new Error('No calculated tuning in this file yet.');
  const cp = (((d.tuning || {}).concertPitch || {}).frequency) || ((d.concertPitch || {}).frequency) || 440;
  const et = (n) => cp * Math.pow(2, (midi(n) - 69) / 12);
  const cents = (f, n) => 1200 * Math.log2(f / et(n));

  const ihAll = (((d.inharmonicityCurve || {}).points) || []).filter((p) => p.date && midi(p.note));
  const op = d.overpull || {};
  const meas = (d.measuredTuning || []).filter((p) => p.date && (p.frequency || 0) > 0 && midi(p.note));
  if (!meas.length) throw new Error('No readings in this file yet.');

  // sessions
  const stamps = meas.map((p) => ['m', p.date]).concat(ihAll.map((p) => ['i', p.date]), (op.points || []).filter((p) => p.date).map((p) => ['o', p.date]))
    .sort((a, b) => a[1] - b[1]);
  const sessions = [[stamps[0]]];
  for (let i = 1; i < stamps.length; i++) { if (stamps[i][1] - stamps[i - 1][1] > SESSION_SPLIT) sessions.push([]); sessions[sessions.length - 1].push(stamps[i]); }
  const mcount = (s) => s.filter((x) => x[0] === 'm').length;
  const main = sessions.reduce((a, s) => (mcount(s) > mcount(a) ? s : a), sessions[0]);
  const s0 = main[0][1], s1 = main[main.length - 1][1];
  const inside = (t) => s0 - 1 <= t && t <= s1 + 1;
  const staleSessions = sessions.length - 1;

  const ih = ihAll.filter((p) => inside(p.date));
  const ih0 = ih.length ? Math.min(...ih.map((p) => p.date)) : null;
  const ih1 = ih.length ? Math.max(...ih.map((p) => p.date)) : null;
  let raiseStart = op.startDate && inside(op.startDate) ? op.startDate : null;
  const hasStart = raiseStart !== null; // starting pitches were saved this session (Pitch Raise was started)

  const readings = meas.filter((p) => inside(p.date)).sort((a, b) => a.date - b.date);
  const afterIh = readings.filter((p) => ih1 === null || p.date > ih1 + 1);
  let passStart = afterIh.length ? afterIh[0].date : null, raiseReadings = [];
  if (raiseStart && afterIh.length) {
    const rs = afterIh.filter((p) => p.date >= raiseStart - 1);
    passStart = rs.length ? rs[0].date : passStart;
    for (let i = 1; i < Math.ceil(rs.length / 2); i++) if (rs[i].date - rs[i - 1].date > 480) { passStart = rs[i].date; break; }
    raiseReadings = rs.filter((p) => p.date < passStart);
    // Pitch Raise started only to save the starting pitches, then ended without a raise pass: a normal tuning.
    if (noRaise || passStart - raiseStart < MIN_RAISE) { raiseStart = null; passStart = afterIh[0].date; raiseReadings = []; }
  }
  const final = afterIh.filter((p) => passStart !== null && p.date >= passStart);
  const finalByNote = {}; final.forEach((p) => { finalByNote[p.note] = p; });

  // notes
  const before = {}; if (hasStart) (op.points || []).forEach((p) => { if (p.frequency) before[p.note] = p.frequency; });
  const notes = [];
  for (const p of tpts) {
    const n = p.note; if (midi(n) === null) continue;
    const target = cents(p.frequency, n);
    let start = n in before ? cents(before[n], n) : null;
    if (start !== null && Math.abs(start - target) > 200) start = null;
    const f = finalByNote[n], fin = f ? cents(f.frequency, n) : null;
    notes.push({note: n, section: section(n), start: r1(start), target: r1(target), final: r1(fin), off: fin !== null ? r1(fin - target) : null});
  }
  notes.forEach((r) => { r.misread = r.off !== null && Math.abs(r.off) >= MISREAD; });

  // accuracy
  const accOf = (rows) => {
    const bad = rows.filter((r) => r.misread).map((r) => r.note);
    const ok = rows.filter((r) => r.off !== null && !r.misread), off = ok.map((r) => r.off);
    if (!off.length) return {measured: 0, skipped: rows.length - bad.length, misread: bad.length, misread_notes: bad};
    const worst = ok.reduce((a, r) => (Math.abs(r.off) > Math.abs(a.off) ? r : a));
    const w1 = off.filter((v) => Math.abs(v) <= 1).length, w2 = off.filter((v) => Math.abs(v) <= 2).length;
    return {measured: off.length, skipped: rows.length - off.length - bad.length, misread: bad.length, misread_notes: bad, w1, w2, p1: rint(100 * w1 / off.length), p2: rint(100 * w2 / off.length),
      mean_abs: r2(sum(off.map(Math.abs)) / off.length), rms: r2(Math.sqrt(sum(off.map((v) => v * v)) / off.length)),
      lean: r2(sum(off) / off.length), max: r1(Math.abs(worst.off)), max_note: worst.note};
  };
  const acc = accOf(notes), accSec = {};
  SECTIONS.forEach((s) => { accSec[s] = accOf(notes.filter((r) => r.section === s)); });

  // arrival
  const arrOf = (rows) => {
    const st = rows.filter((r) => r.start !== null).map((r) => r.start - r.target);
    if (!st.length) return null;
    return {n: st.length, mean: r1(sum(st) / st.length), mean_abs: r1(sum(st.map(Math.abs)) / st.length),
      flat10: st.filter((v) => v < -10).length, sharp10: st.filter((v) => v > 10).length,
      within5: st.filter((v) => Math.abs(v) <= 5).length, worst: r1(st.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)))};
  };
  const a4 = notes.find((r) => r.note === 'A4');
  const arr = arrOf(notes);
  if (arr) {
    arr.a4 = a4 && a4.start !== null ? a4.start : null;
    arr.sec = {}; SECTIONS.forEach((s) => { arr.sec[s] = arrOf(notes.filter((r) => r.section === s)); });
  }

  // time
  const gaps = final.slice(1).map((p, i) => p.date - final[i].date);
  const normal = gaps.filter((g) => g <= BREAK);
  const med = normal.length ? median(normal) : 30.0;
  const perNote = [], breaks = [];
  final.forEach((p, i) => {
    let secs = med, brk = false;
    if (i > 0) {
      const g = p.date - final[i - 1].date; brk = g > BREAK; secs = brk ? med : g;
      if (brk) breaks.push({from: final[i - 1].date, to: p.date, minutes: r1((g - med) / 60), where: 'during tuning, before ' + p.note});
    }
    perNote.push({note: p.note, section: section(p.note), order: i + 1, secs: round(secs, 1), at: p.date, after_break: brk});
  });
  const fineSecs = sum(perNote.map((x) => x.secs));
  const tuneStart = raiseStart || passStart;
  let setup = 0.0;
  if (ih1 !== null && tuneStart !== null && tuneStart > ih1) {
    const g = tuneStart - ih1;
    if (g > BREAK) breaks.unshift({from: ih1, to: tuneStart, minutes: r1(g / 60), where: 'between measuring and tuning'});
    else if (!raiseStart) setup = Math.max(0, g - (perNote.length ? med : 0));
  }
  const ihSecs = ih0 !== null ? ih1 - ih0 : 0.0;
  let raiseSecs = raiseStart && passStart && passStart > raiseStart + 60 ? passStart - raiseStart : 0.0;
  if (raiseSecs && perNote.length) raiseSecs = Math.max(0, raiseSecs - perNote[0].secs);

  const secRows = [];
  SECTIONS.forEach((s) => {
    const xs = perNote.filter((x) => x.section === s);
    if (xs.length) { const tot = sum(xs.map((x) => x.secs));
      secRows.push({section: s, notes: xs.length, minutes: r1(tot / 60), spn: rint(tot / xs.length), from: xs[0].at, to: xs[xs.length - 1].at}); }
  });
  const runs = [];
  perNote.forEach((x) => {
    if (!runs.length || runs[runs.length - 1].section !== x.section) runs.push({section: x.section, from: x.at - x.secs, to: x.at, notes: 0});
    runs[runs.length - 1].to = x.at; runs[runs.length - 1].notes++;
  });
  const segs = [];
  if (ih0 !== null) segs.push({phase: 'Measure', from: ih0, to: ih1});
  if (raiseSecs) segs.push({phase: 'Pitch adjustment', from: raiseStart, to: passStart});
  runs.forEach((r) => segs.push({phase: r.section, from: r.from, to: r.to}));
  const clock = s1 - s0;
  const active = Math.min(ihSecs + setup + raiseSecs + fineSecs, clock);
  const time = {t0: s0, t1: s1, clock: r1(clock / 60), active: r1(active / 60), measure: r1(ihSecs / 60), raise: r1(raiseSecs / 60),
    fine: r1(fineSecs / 60), setup: r1(setup / 60), breaks: r1(sum(breaks.map((b) => b.minutes))), median_note: round(med, 1),
    spn: perNote.length ? rint(fineSecs / perNote.length) : null};

  // inharmonicity
  const wound = midi(op.highestWoundStringNote), bridge = midi(op.highestBassBridgeNote);
  const ihr = ihAll.filter((p) => (p.inharmonicity || 0) > 0).map((p) => ({note: p.note, B: p.inharmonicity,
    string: wound === null ? null : (midi(p.note) <= wound ? 'wound' : 'plain'),
    bridge: bridge === null ? null : (midi(p.note) <= bridge ? 'bass' : 'treble')})).sort((a, b) => midi(a.note) - midi(b.note));
  let ihf = null;
  if (ihr.length > 4) {
    const mn = ihr.reduce((a, x) => (x.B < a.B ? x : a));
    const low = ihr.filter((x) => midi(x.note) < midi(mn.note));
    const bassTop = low.length ? low.reduce((a, x) => (x.B > a.B ? x : a)) : null;
    const pair = (k) => { for (let i = 1; i < ihr.length; i++) if (ihr[i - 1][k] && ihr[i][k] && ihr[i - 1][k] !== ihr[i][k]) return [ihr[i - 1], ihr[i]]; return null; };
    const odd = [];
    ihr.forEach((x, i) => {
      const nb = [i ? ihr[i - 1] : null, i + 1 < ihr.length ? ihr[i + 1] : null].filter((y) => y && y.string === x.string && y.bridge === x.bridge);
      if (nb.length) { const q = x.B / Math.exp(sum(nb.map((y) => Math.log(y.B))) / nb.length); if (q > 1.4 || q < 1 / 1.4) odd.push(x.note); }
    });
    const by = {}; ihr.forEach((x) => { by[x.note] = x; });
    const lo = notes[0], hi = notes[notes.length - 1];
    ihf = {min: mn, bass_top: bassTop, ratio: bassTop ? r1(bassTop.B / mn.B) : null, br: pair('bridge'), wd: pair('string'),
      oct: by.C4 && by.C7 ? r1(Math.pow(by.C7.B / by.C4.B, 1 / 3)) : null, odd, lo, hi, range: r1(hi.target - lo.target),
      b_a4: by.A4 ? r2(by.A4.B * 1e4) : null};
  }

  // overtones
  const spectrum = [], partials = [];
  const raw = ((d.partialDistribution || {}).intensities) || [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const n = raw[i], amps = raw[i + 1];
    if (midi(n) === null || !Array.isArray(amps)) continue;
    let a = amps.slice(0, PARTIALS_SHOWN).map((x) => Math.max(0, +(x || 0)));
    const top = a.length ? Math.max(...a) : 0; if (top <= 0) continue;
    a = a.map((x) => x / top);
    spectrum.push({note: n, section: section(n), amps: a.map((x) => round(x, 3)), bright: round(sum(a.map((x, k) => (k + 1) * x)) / sum(a), 2)});
  }
  spectrum.sort((a, b) => midi(a.note) - midi(b.note));
  for (const p of ihAll) {
    const B = p.inharmonicity || 0, offs = p.offsets || [];
    const xs = []; offs.forEach((v, i) => { if (v !== null && v !== undefined && i + 1 <= FIT_PARTIALS) xs.push([i + 1, v]); });
    if (B <= 0 || xs.length < 3) continue;
    const pred = (k) => 600 * Math.log2((1 + B * k * k) / (1 + B));
    const c = sum(xs.map(([k, v]) => v - pred(k))) / xs.length;
    const res = xs.map(([k, v]) => v - c - pred(k));
    const allp = []; offs.forEach((v, i) => { if (v !== null && v !== undefined) allp.push([i + 1, v]); });
    let wi = 0; res.forEach((r, i) => { if (Math.abs(r) > Math.abs(res[wi])) wi = i; });
    partials.push({note: p.note, section: section(p.note), B, fit: r2(Math.sqrt(sum(res.map((r) => r * r)) / res.length)), used: xs.length,
      pts: allp.map(([k, v]) => ({n: k, meas: r2(v - c), pred: r2(pred(k)), in_fit: k <= FIT_PARTIALS})), worst: xs[wi][0]});
  }
  partials.sort((a, b) => midi(a.note) - midi(b.note));
  const tone = {};
  SECTIONS.forEach((s) => { const v = spectrum.filter((x) => x.section === s).map((x) => x.bright); tone[s] = v.length ? r2(median(v)) : null; });
  const fits = partials.map((x) => x.fit); tone.fit = fits.length ? r2(median(fits)) : null;

  // Pianoscope's fitted inharmonicity curve: ln B = max(yB + sB*midi, yT + sT*midi)
  const prm = ((d.inharmonicityCurve || {}).parameters) || {};
  let ihFit = [], ihm = null;
  if (['sB', 'sT', 'yB', 'yT'].every((k) => typeof prm[k] === 'number') && prm.sT !== prm.sB) {
    const lnb = (k) => Math.max(prm.yB + prm.sB * k, prm.yT + prm.sT * k);
    ihFit = notes.map((x) => ({note: x.note, B: Math.exp(lnb(midi(x.note)))}));
    const cross = (prm.yB - prm.yT) / (prm.sT - prm.sB);
    const loK = midi(notes[0].note), hiK = midi(notes[notes.length - 1].note);
    const ck = Math.min(Math.max(Math.floor(cross + 0.5), loK), hiK), bmin = Math.exp(lnb(cross));
    ihm = {treble_growth: r2(Math.exp(12 * prm.sT)), cross_note: NAMES[((ck % 12) + 12) % 12] + (Math.floor(ck / 12) - 1),
      b_min: r2(bmin * 1e4), bass_rise: r1(Math.exp(lnb(loK)) / bmin), b_top: r1(Math.exp(lnb(hiK)) * 1e4)};
  }
  const switching = ({entireRange: 'Whole range', chromaticDown: 'Chromatic down', chromaticUp: 'Chromatic up'})[d.noteSwitchingMode] || d.noteSwitchingMode || null;
  let scale = null;
  if (['highestWoundStringNote', 'highestBassBridgeNote', 'highestNoteBelowTrebleStrut1'].some((k) => op[k] !== null && op[k] !== undefined))
    scale = {wound: op.highestWoundStringNote ?? null, bridge: op.highestBassBridgeNote ?? null, strut: op.highestNoteBelowTrebleStrut1 ?? null,
      overpull: op.adjustment ?? null, plain_limit: op.plainStringsLimit ?? null, wound_limit: op.woundStringsLimit ?? null};
  const info = pianoInfo(d.name, d.manufacturer, d.model);
  return {name: info.label, raw_name: (d.name || '').trim(), identifier: d.identifier || '', make: info.make, kind: info.kind,
    serial: d.serialNumber || '', style: (d.tuningStyle || {}).name || '', cp, date: iso(s0), pitch_raise: !!raiseSecs, stale_sessions: staleSessions,
    notes, acc, acc_sec: accSec, arr, time, breaks, sections: secRows, segs, per_note: perNote, ih: ihr, ihf, spectrum, partials, tone,
    ih_fit: ihFit, ihm, switching, scale, model: (d.model || '').trim(),
    raise_readings: raiseReadings.length, ...serialOf(d)};
}

function summary(R) {
  const t = R.time, a = R.acc, s = {}; R.sections.forEach((x) => { s[x.section] = x; });
  const f = R.ihf || {}, g = (k, f2) => (s[k] || {})[f2] ?? null;
  return {name: R.name, make: R.make, kind: R.kind, date: R.date, pitch_raise: R.pitch_raise, clock: t.clock, active: t.active,
    breaks: t.breaks, measure: t.measure, raise: t.raise, fine: t.fine, spn: t.spn,
    spn_bass: g('Low', 'spn'), spn_mid: g('Middle', 'spn'), spn_treble: g('High', 'spn'),
    min_bass: g('Low', 'minutes'), min_mid: g('Middle', 'minutes'), min_treble: g('High', 'minutes'),
    measured: a.measured || 0, mean_abs: a.mean_abs ?? null, rms: a.rms ?? null, p1: a.p1 ?? null, p2: a.p2 ?? null, lean: a.lean ?? null, max: a.max ?? null,
    miss_bass: R.acc_sec.Low.mean_abs ?? null, miss_mid: R.acc_sec.Middle.mean_abs ?? null, miss_treble: R.acc_sec.High.mean_abs ?? null,
    arrival: (R.arr || {}).mean ?? null, stretch: f.range ?? null, stretch_lo: (f.lo || {}).target ?? null, stretch_hi: (f.hi || {}).target ?? null,
    b_a4: f.b_a4 ?? null, style: R.style, bright_bass: R.tone.Low, bright_mid: R.tone.Middle, bright_treble: R.tone.High, partial_fit: R.tone.fit, switching: R.switching,
    treble_growth: (R.ihm || {}).treble_growth ?? null, bass_rise: (R.ihm || {}).bass_rise ?? null, cross_note: (R.ihm || {}).cross_note ?? null, b_min: (R.ihm || {}).b_min ?? null,
    arrival_abs: (R.arr || {}).mean_abs ?? null, arr_bass: arrSec(R, 'Low'), arr_mid: arrSec(R, 'Middle'), arr_treble: arrSec(R, 'High'),
    serial: R.serial, serial_keys: R.serial_keys,
    offs: Object.fromEntries(R.notes.filter((r) => r.off !== null && !r.misread).map((r) => [r.note, r.off])),
    starts: Object.fromEntries(R.notes.filter((r) => r.start !== null).map((r) => [r.note, r1(r.start - r.target)]))};
}
const arrSec = (R, s) => (((R.arr || {}).sec || {})[s] || {}).mean ?? null;
// The piano's serial (see serial_of in pianoscope_analysis.py).
function serialOf(d) {
  const field = (d.serialNumber || '').split(/\s+/).filter(Boolean).join(' ');
  const toks = (d.name || '').split(/\s+/).filter((t) => (t.match(/\d/g) || []).length >= 4);
  const tok = toks.length ? toks[toks.length - 1] : '';
  const keys = [...new Set([field, tok].map((x) => x.replace(/\D/g, '')).filter((k) => k.length >= 4))].sort();
  return {serial: field || tok || null, serial_keys: keys};
}

// Medians the tuning page compares against .
const CMP_KEYS = ['active', 'spn', 'spn_bass', 'spn_mid', 'spn_treble', 'mean_abs', 'p2', 'stretch', 'raise', 'fine', 'bright_bass', 'bright_mid', 'bright_treble', 'partial_fit', 'treble_growth', 'bass_rise', 'b_min'];
function medians(rows) {
  const out = {};
  CMP_KEYS.forEach((k) => { const v = rows.map((r) => r[k]).filter((x) => x !== null && x !== undefined); out[k] = v.length ? r2(median(v)) : null; });
  return out;
}

root.PSA = {analyze, summary, medians, pianoInfo, midi, section, BREAK, MISREAD, CMP_KEYS};
})(typeof window !== 'undefined' ? window : globalThis);
