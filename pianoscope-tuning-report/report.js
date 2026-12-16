/* Client report PDF, made in the browser with jsPDF (vector text + chart, nothing uploaded).
   Same content as Calliope's Piano Report (apps/dashboard/pianoscope_client_pdf.py): today's tuning, how far out it
   was on arrival (when starting pitches were saved), and what the numbers can and can't tell you. The header shows
   the technician's own business name and contact lines if they've entered them (saved in this browser only).

   PSReport.build(R, header) -> jsPDF document     R = PSA.analyze() result, header = {name, lines} (both optional)
*/
(() => {
const NOTICE = 5; // cents: roughly where most listeners start to hear a note as out of tune
// Neutral on the website (any technician may send this); Calliope's own report keeps Matt's first-person wording.
const DISCLAIMER = [
  'This data is presented as a general overview, not a scientific measurement of the piano’s starting and ending pitch. ' +
  'The readings come from a tuning app that measures through a phone microphone, which doesn’t always measure the top ' +
  'and bottom octaves reliably and this can skew the data. Some readings are automatically left out if they are clearly ' +
  'a measuring error.'];
const INK = [42, 45, 51], MUTE = [95, 102, 114], RULE = [143, 168, 198], FAINT = [221, 229, 239];
const BLUE = [42, 120, 214], GREY = [185, 194, 204], GRID = [230, 235, 241];
const PW = 612, PH = 792, M = 43, CW = PW - 2 * M;

const centsWords = (c) => { c = Math.abs(c); return c < 1.5 ? 'about one cent' : Math.round(c) + ' cents'; };
const digits = (w) => (w.match(/\d/g) || []).length;

function pianoName(R) {
  const make = R.make !== 'Other' ? (R.make || '') : '';
  if (R.model) return (make + ' ' + R.model).trim();
  let words = (R.name || '').split(/\s+/).filter((w) => w && w !== (R.serial || '') && digits(w) < 4);
  while (words.length > 1 && /^\d{1,2}$/.test(words[words.length - 1])) words.pop(); // "... 2": a second file for the same piano
  const first = make.split(' ')[0];
  if (first && words.includes(first)) words = words.slice(words.indexOf(first));
  return words.join(' ') || R.name;
}

function build(R, header) {
  const pdf = new window.jspdf.jsPDF({unit: 'pt', format: 'letter'});
  const hd = header || {};
  const day = new Date(R.date).toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric'});
  const piano = pianoName(R);
  pdf.setProperties({title: 'Piano Report ' + day, author: hd.name || '', creator: 'Tuning Report (mattponio.com/pianoscope)'});
  let y;
  const color = (c) => { pdf.setTextColor(...c); };
  const font = (f, st, sz) => { pdf.setFont(f, st); pdf.setFontSize(sz); };

  // Rich paragraph: **bold** segments, word-wrapped to width; returns the new y.
  function para(text, x, yy, width, size, lead, col, opts = {}) {
    const words = [];
    text.split(/(\*\*[^*]+\*\*)/).forEach((seg) => {
      const bold = seg.startsWith('**');
      (bold ? seg.slice(2, -2) : seg).split(/(\s+)/).forEach((w) => { if (w) words.push({w, bold}); });
    });
    const lines = [[]]; let lw = 0;
    // letter by letter: getTextWidth kerns pairs like "Yo" but text() draws unkerned, so whole-word widths run short
    const width_of = (t) => { font('helvetica', t.bold ? 'bold' : 'normal', size); return [...t.w].reduce((a, ch) => a + pdf.getTextWidth(ch), 0); };
    const spaceW = width_of({w: ' ', bold: false});
    words.forEach((t) => {
      const isSpace = /^\s+$/.test(t.w), tw = t.width = isSpace ? spaceW : width_of(t);
      if (!isSpace && lw + tw > width && lines[lines.length - 1].length) { lines.push([]); lw = 0; }
      if (isSpace && !lines[lines.length - 1].length) return;
      lines[lines.length - 1].push(t); lw += tw;
    });
    if (opts.measure) return lines.length * lead;
    lines.forEach((ln) => {
      while (ln.length && /^\s+$/.test(ln[ln.length - 1].w)) ln.pop();
      let xx = x; // words placed at their measured widths; spaces only advance
      ln.forEach((t) => { if (!/^\s+$/.test(t.w)) { font('helvetica', t.bold ? 'bold' : 'normal', size); color(col); pdf.text(t.w, xx, yy); } xx += t.width; });
      yy += lead;
    });
    return yy;
  }
  const H = (t) => { font('times', 'bold', 14); color(INK); pdf.text(t, M, y); y += 16; };
  const body = (t) => { y = para(t, M, y, CW, 9.5, 13.5, INK) + 4; };

  // ---- header (left: the technician's business, if entered; right: title + date)
  font('times', 'bold', 30); color(INK); pdf.text('Piano Report', PW - M, M + 22, {align: 'right'});
  font('times', 'normal', 12); color(MUTE); pdf.text(day, PW - M, M + 40, {align: 'right'});
  let hy = M + 16;
  if (hd.name) { font('times', 'bold', 18); color(INK); pdf.text(pdf.splitTextToSize(hd.name, 300)[0], M, hy); hy += 16; }
  font('helvetica', 'normal', 8.5); color(MUTE);
  (hd.lines || []).filter((l) => l.trim()).slice(0, 5).forEach((l) => { pdf.text(pdf.splitTextToSize(l, 300)[0], M, hy); hy += 11.5; });
  y = Math.max(hy, M + 56) + 12;

  // ---- piano facts, two pairs to a row
  const meta = [['Piano', piano]];
  if (R.serial) meta.push(['Serial', R.serial]);
  if (R.kind) meta.push(['Type', R.kind]);
  meta.push(['Tuned to', 'A' + R.cp]);
  pdf.setDrawColor(...RULE); pdf.setLineWidth(0.75); pdf.line(M, y, PW - M, y);
  for (let i = 0; i < meta.length; i += 2) {
    [meta[i], meta[i + 1]].forEach((p, j) => {
      if (!p) return; const x = M + j * CW / 2;
      font('helvetica', 'normal', 8); color(MUTE); pdf.text(p[0], x + 4, y + 13);
      font('helvetica', 'normal', 9); color(INK); pdf.text(pdf.splitTextToSize(String(p[1]), CW / 2 - 70)[0], x + 62, y + 13);
    });
    y += 19; pdf.setDrawColor(...FAINT); pdf.setLineWidth(0.5); pdf.line(M, y, PW - M, y);
  }
  y += 26;

  const A = R.acc || {}, arr = R.arr, notes = R.notes || [];
  // ---- today's tuning
  const pitch = 'A' + R.cp + (R.cp === 440 ? ', the standard concert pitch' : '');
  H('Today’s tuning');
  if (A.measured) {
    y = para(`Your piano was tuned to ${pitch}. When I finished, **${A.p2}% of the notes** measured were within 2 cents of their target, ` +
      `and the average note was within **${A.mean_abs.toFixed(1)} cents**.`, M, y, CW, 11, 16, INK) + 4;
    body(`A cent is one hundredth of a half step. Most people start to hear a single note as out of tune at around ${NOTICE} cents, ` +
      'and differences of a cent or two are below what the ear can pick out in music.');
  } else y = para(`Your piano was tuned to ${pitch}.`, M, y, CW, 11, 16, INK) + 4;

  // ---- arrival (only when Pianoscope saved the starting pitches) or just the finish
  y += 12;
  if (arr) {
    const secs = ['Low', 'Middle', 'High'].map((s) => [s, (arr.sec || {})[s]]).filter((x) => x[1]);
    const flat = arr.mean < 0, far = Math.round(100 * (arr.flat10 + arr.sharp10) / arr.n);
    let t = `When I arrived, the piano was on average **${centsWords(arr.mean)} ${flat ? 'flat' : 'sharp'}**, and ${far}% of the notes were more than 10 cents off.`;
    if (secs.length > 1 && flat) { const w = secs.reduce((a, b) => (b[1].mean < a[1].mean ? b : a)); t += ` The ${w[0].toLowerCase()} part of the keyboard had dropped the most, about ${centsWords(w[1].mean)}.`; }
    if (R.pitch_raise) t += ` Because it was that far ${flat ? 'below' : 'above'} pitch, I first brought every string ${flat ? 'up' : 'down'} close to pitch (a pitch adjustment) and then fine-tuned it, so the tuning will be stable.`;
    H('How it was when I arrived'); body(t);
    legend([['Before tuning', GREY, 'bar'], ['After tuning', BLUE, 'dot']]);
    chart(notes, true, 115);
    font('helvetica', 'normal', 8.5); color(MUTE); pdf.text('One bar per note, lowest on the left. 0 is the target pitch.', M, y + 2); y += 14;
  } else if (A.measured) {
    font('helvetica', 'normal', 8.5); color(MUTE); pdf.text('How close each note finished, in cents from its target. 0 is perfect.', M, y); y += 8;
    chart(notes, false, 108); y += 6;
  }

  // ---- what the numbers can and can't tell you
  y += 14;
  const need = 30 + DISCLAIMER.reduce((a, t) => a + para(t, M, 0, CW, 9.5, 13.5, INK, {measure: true}) + 4, 0);
  if (y + need > PH - 70) { pdf.addPage(); y = M + 10; }
  H('About these measurements'); DISCLAIMER.forEach(body);
  y += 14; font('times', 'bold', 12); color(INK); pdf.text('Thank you!', PW / 2, y, {align: 'center'});

  // ---- footers
  const n = pdf.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    pdf.setPage(p); font('helvetica', 'normal', 8); color(MUTE);
    if (hd.name) pdf.text(hd.name, M, PH - 36);
    pdf.text(`Page ${p} of ${n}`, PW - M, PH - 36, {align: 'right'});
  }
  return pdf;

  function legend(items) {
    let x = M;
    items.forEach(([label, col, kind]) => {
      pdf.setFillColor(...col);
      if (kind === 'dot') pdf.circle(x + 4, y - 3, 3, 'F'); else pdf.rect(x, y - 7, 8, 8, 'F');
      font('helvetica', 'normal', 8); color(MUTE); pdf.text(label, x + 13, y);
      x += 13 + pdf.getTextWidth(label) + 18;
    });
    y += 8;
  }
  function chart(rows, startKey, h) {
    const l = 30, b = 17, t = 6, w = CW, pw = w - l - 4, ph = h - b - t, top0 = y;
    const vals = rows.filter((n) => n.off != null && !n.misread).map((n) => n.off);
    if (startKey) rows.forEach((n) => { if (n.start != null) vals.push(n.start - n.target); });
    const hi = Math.max(3, ...vals.map(Math.abs));
    const step = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => hi / s <= 4) || 100;
    let top = step * Math.ceil(hi / step);
    const lo = (!startKey || Math.min(0, ...vals) < 0) ? -top : 0;
    if (startKey && Math.max(0, ...vals) <= step) top = step;
    const Y = (v) => top0 + t + (top - v) / (top - lo) * ph;
    for (let v = lo; v <= top + 1e-9; v += step) {
      pdf.setDrawColor(...(v ? GRID : GREY)); pdf.setLineWidth(v ? 0.6 : 0.9); pdf.line(M + l, Y(v), M + l + pw, Y(v));
      font('helvetica', 'normal', 7); color(MUTE); pdf.text((v > 0 ? '+' : '') + v + '¢', M + l - 5, Y(v) + 2.5, {align: 'right'});
    }
    const bw = pw / rows.length;
    rows.forEach((r, i) => {
      const x = M + l + i * bw;
      if (/^C\d/.test(r.note)) { font('helvetica', 'normal', 7); color(MUTE); pdf.text(r.note, x + bw / 2, top0 + h - 3, {align: 'center'}); }
      if (startKey) {
        if (r.start != null) { const s = r.start - r.target; pdf.setFillColor(...GREY); pdf.rect(x + bw * 0.15, Math.min(Y(0), Y(s)), bw * 0.7, Math.abs(Y(s) - Y(0)), 'F'); }
        if (r.off != null && !r.misread) { pdf.setFillColor(...BLUE); pdf.setDrawColor(255, 255, 255); pdf.setLineWidth(0.4); pdf.circle(x + bw / 2, Y(r.off), Math.max(1.3, Math.min(2.2, bw * 0.35)), 'FD'); }
      } else if (r.off != null && !r.misread) {
        pdf.setFillColor(...BLUE); pdf.rect(x + bw * 0.15, Math.min(Y(0), Y(r.off)), bw * 0.7, Math.max(0.6, Math.abs(Y(r.off) - Y(0))), 'F');
      }
    });
    y = top0 + h + 4;
  }
}

window.PSReport = {build, pianoName};
})();
