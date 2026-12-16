// Tuning Report (mattponio.com/pianoscope): the Pianoscope Data pages from Calliope, run entirely in the
// visitor's browser. Files are read locally and kept in this browser's IndexedDB so averages build up over
// visits; nothing is uploaded anywhere. Views: #/ (list + add files), #/overview, #/t/<key>.
(() => {
'use strict';
const $ = (id) => document.getElementById(id);
const {el} = PS;
const CREDIT = 'Made with the Tuning Report at mattponio.com/pianoscope. Not affiliated with Pianoscope.';

// ---------- storage (IndexedDB: files by tuning key, plus a meta store for piano types and the folder handle)
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((ok, bad) => {
    const r = indexedDB.open('tuning-report', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('files', {keyPath: 'key'}); r.result.createObjectStore('meta'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((ok, bad) => { const t = d.transaction(store, mode); const res = fn(t.objectStore(store)); t.oncomplete = () => ok(res && 'result' in res ? res.result : res); t.onerror = () => bad(t.error); });
}
const allFiles = () => tx('files', 'readonly', (s) => s.getAll());
const putFile = (rec) => tx('files', 'readwrite', (s) => s.put(rec));
const delFile = (key) => tx('files', 'readwrite', (s) => s.delete(key));
const clearAll = async () => { await tx('files', 'readwrite', (s) => s.clear()); await tx('meta', 'readwrite', (s) => s.clear()); };
const getMeta = (k) => tx('meta', 'readonly', (s) => s.get(k));
const setMeta = (k, v) => tx('meta', 'readwrite', (s) => s.put(v, k));

// ---------- analysis cache
let T = null; // {list: [{key, file, R, S}], kinds}
const latest = (d) => { let best = 0; const st = [d]; while (st.length) { const x = st.pop();
  if (Array.isArray(x)) x.forEach((i) => i && typeof i === 'object' && st.push(i));
  else for (const [k, v] of Object.entries(x)) { if (/date/i.test(k) && typeof v === 'number') best = Math.max(best, v); else if (v && typeof v === 'object') st.push(v); } }
  return best; };
async function load() {
  const [recs, kinds] = await Promise.all([allFiles(), getMeta('kinds')]);
  const list = [];
  for (const r of recs) {
    try { const R = PSA.analyze(JSON.parse(r.text)); const k = (kinds || {})[R.identifier || R.raw_name];
      R.kind_set = !!k; if (k) R.kind = k;
      const S = Object.assign(PSA.summary(R), {id: r.key, file: r.file, key: R.identifier || R.raw_name, kind: R.kind, kind_set: R.kind_set});
      list.push({key: r.key, file: r.file, R, S});
    } catch (e) { /* stored files were checked on the way in */ }
  }
  list.sort((a, b) => (a.R.date < b.R.date ? 1 : -1));
  T = {list, kinds: kinds || {}};
  return T;
}

// ---------- adding files
async function addFiles(files) {
  const out = {added: 0, updated: 0, same: 0, skipped: []};
  const recs = Object.fromEntries((await allFiles()).map((r) => [r.key, r]));
  for (const f of files) {
    if (f.name.startsWith('.')) continue;
    let text, d, R;
    try { text = await f.text(); d = JSON.parse(text); } catch (e) { if (/\.pianoscope$/i.test(f.name)) out.skipped.push(f.name + ' (not readable)'); continue; }
    if (!d || typeof d !== 'object' || !('tuning' in d || 'measuredTuning' in d)) { out.skipped.push(f.name + ' (not a Pianoscope file)'); continue; }
    try { R = PSA.analyze(d); } catch (e) { out.skipped.push(f.name.replace(/\.pianoscope$/i, '') + ' (' + e.message.replace(/\.$/, '').toLowerCase() + ')'); continue; }
    const key = (R.identifier || R.raw_name) + '|' + R.date.slice(0, 16);
    const old = recs[key];
    if (old && old.text === text) { out.same++; continue; }
    if (old && latest(JSON.parse(old.text)) >= latest(d)) { out.same++; continue; } // keep the copy with the newer readings
    const rec = {key, file: f.name, text, added: Date.now()};
    await putFile(rec); recs[key] = rec;
    if (old) out.updated++; else out.added++;
  }
  // ask the browser to keep the data (don't wait: Firefox answers only after the visitor clicks its prompt)
  if (out.added || out.updated) { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {} }
  return out;
}
function report(o) {
  const bits = [];
  if (o.added) bits.push(`${o.added} new tuning${o.added > 1 ? 's' : ''} added`);
  if (o.updated) bits.push(`${o.updated} updated with newer readings`);
  if (o.same) bits.push(`${o.same} already saved`);
  if (!bits.length && !o.skipped.length) bits.push('No Pianoscope files found');
  let s = bits.join(', ') + '.';
  if (o.skipped.length) s += ' Skipped: ' + o.skipped.join(', ') + '.';
  return s;
}

// ---------- folder (Chrome and Edge on a computer only; Safari and iPhone don't let web pages open folders)
const canFolder = typeof window.showDirectoryPicker === 'function';
async function readFolder(handle) {
  const files = [];
  async function walk(h, depth) {
    for await (const entry of h.values()) {
      if (entry.kind === 'file' && /\.pianoscope$/i.test(entry.name)) files.push(await entry.getFile());
      else if (entry.kind === 'directory' && depth < 2 && !entry.name.startsWith('.')) await walk(entry, depth + 1);
    }
  }
  await walk(handle, 0);
  return files;
}
async function pickFolder() {
  const h = await window.showDirectoryPicker({id: 'pianoscope', mode: 'read'});
  await setMeta('folder', h);
  return addFiles(await readFolder(h));
}
async function rescanFolder() {
  const h = await getMeta('folder'); if (!h) return pickFolder();
  if ((await h.queryPermission({mode: 'read'})) !== 'granted' && (await h.requestPermission({mode: 'read'})) !== 'granted') throw new Error('Permission to read the folder was not given.');
  return addFiles(await readFolder(h));
}

// ---------- views
function setBar(title, sub, back) {
  $('abt').textContent = title; $('abs').textContent = sub || '';
  $('back').hidden = !back; document.title = title === 'Tuning Report' ? 'Tuning Report' : title + ' · Tuning Report';
}
let note = '';
async function home() {
  setBar('Tuning Report', 'Pianoscope files, read in your browser', false);
  const root = $('root'); root.replaceChildren();
  const {list} = T;
  const intro = el('section', 'card');
  intro.innerHTML = `<div class="card-title" style="margin-bottom:6px">Your tuning statistics from Pianoscope files</div>
    <p class="psub" style="margin:0 0 14px">Add your .pianoscope files to see each tuning's pitch, accuracy, time per note and section, inharmonicity and tone, plus your averages across every tuning. Files are read in this browser and never uploaded.</p>`;
  const drop = el('div', 'drop'); drop.tabIndex = 0; drop.setAttribute('role', 'button');
  drop.innerHTML = `<strong>Add Pianoscope files</strong><span>Drop them here or tap to choose. Pick as many as you like; ones already added are skipped.</span>`;
  const input = el('input'); input.type = 'file'; input.multiple = true; input.hidden = true; // no accept filter: iPhone greys out .pianoscope otherwise
  const msg = el('p', 'note'); msg.setAttribute('role', 'status'); msg.textContent = note; note = '';
  const run = async (fn) => { msg.textContent = 'Reading…'; try { const o = await fn(); note = report(o); await load(); route(); } catch (e) { if (e && e.name === 'AbortError') { msg.textContent = ''; return; } msg.textContent = 'Something went wrong: ' + (e.message || e); } };
  drop.onclick = () => input.click();
  drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } };
  input.onchange = () => { const fs = [...input.files]; input.value = ''; run(() => addFiles(fs)); };
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => run(() => addFiles([...e.dataTransfer.files])));
  intro.append(drop, input);
  if (canFolder) {
    const row = el('div', 'export'); row.style.margin = '12px 0 0';
    const b1 = el('button', 'btn', 'Choose your Pianoscope folder'); b1.type = 'button'; b1.onclick = () => run(pickFolder);
    row.append(b1);
    getMeta('folder').then((h) => { if (h) { const b2 = el('button', 'btn primary', 'Check “' + h.name + '” for new files'); b2.type = 'button'; b2.onclick = () => run(rescanFolder); row.prepend(b2); } });
    intro.append(row);
  }
  intro.append(msg);
  root.append(intro);

  if (!list.length) {
    root.append(el('p', 'note', 'On iPhone, tap "Add Pianoscope files", then Browse, find the Pianoscope folder (On My iPhone or iCloud Drive), tap Select, and select the files. On a computer you can drop files or, in Chrome or Edge, choose the whole folder.'));
    return;
  }
  const ov = el('a', 'card ov'); ov.href = '#/overview';
  ov.innerHTML = `<span class="ov-ic"><svg class="i" viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg></span>
    <span><span class="ov-title">Overview</span><br><span class="ov-sub">Your statistics across all ${list.length} tunings, ${PS.day(list[list.length - 1].R.date)} to ${PS.day(list[0].R.date)}</span></span>
    <svg class="i ov-go" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>`;
  root.append(ov);
  const tools = el('div', 'tools'); const q = el('input', 'input'); q.type = 'search'; q.placeholder = 'Search pianos'; q.setAttribute('aria-label', 'Search pianos');
  tools.append(q); root.append(tools);
  const box = el('div', 'card flush'); root.append(box);
  const draw = () => {
    const s = q.value.trim().toLowerCase(); box.replaceChildren(); let month = null;
    const xs = list.filter((t) => !s || (t.S.name + ' ' + t.S.make + ' ' + (t.S.kind || '')).toLowerCase().includes(s));
    if (!xs.length) { box.append(el('div', 'empty', 'No tunings match.')); return; }
    xs.forEach(({key, S}) => {
      const d = new Date(S.date), mk = d.toLocaleDateString([], {month: 'long', year: 'numeric'});
      if (mk !== month) { month = mk; box.append(el('div', 'month', mk)); }
      const a = el('a', 'row'); a.href = '#/t/' + encodeURIComponent(key);
      a.innerHTML = `<div class="d">${d.toLocaleDateString([], {weekday: 'short'})}<b>${d.getDate()}</b></div>
        <div class="main"><div class="nm">${PS.esc(S.name)}</div><div class="tagrow">${S.kind ? `<span class="tag ${S.kind.toLowerCase()}">${S.kind}</span>` : ''}${S.pitch_raise ? '<span class="tag raise">Pitch adjustment</span>' : ''}</div></div>
        <div class="nums"><div><b>${PS.has(S.active) ? Math.round(S.active) : '—'}</b><span>min</span></div><div class="opt"><b>${PS.has(S.spn) ? S.spn : '—'}</b><span>sec/note</span></div><div><b>${PS.f(S.mean_abs, 2)}</b><span>¢ miss</span></div></div>`;
      box.append(a);
    });
  };
  q.oninput = draw; draw();
  const foot = el('div', 'export'); foot.style.marginTop = '18px';
  const clr = el('button', 'btn', 'Remove all saved tunings'); clr.type = 'button';
  clr.onclick = async () => { if (!confirm('Remove all ' + list.length + ' tunings saved in this browser? Your Pianoscope files are not affected.')) return; await clearAll(); await load(); route(); };
  foot.append(clr); root.append(foot);
  root.append(el('p', 'note', 'Saved only in this browser on this device. Safari can clear site data for pages you haven\'t opened in a while; adding this page to your Home Screen keeps it. You can always add the files again; duplicates are skipped.'));
}
function overview() {
  setBar('Overview', T.list.length + ' tunings', true);
  const root = $('root'); root.replaceChildren();
  if (!T.list.length) { location.hash = '#/'; return; }
  const filters = el('div', 'filters'); const inner = el('div');
  root.append(filters, inner);
  PSV.overview(inner, filters, T.list.map((t) => t.S), {breakMinutes: PSA.BREAK / 60, open: (id) => { location.hash = '#/t/' + encodeURIComponent(id); },
    piano: (k) => { location.hash = '#/p/' + encodeURIComponent(k); }});
}
function piano(key) {
  const rows = T.list.map((t) => t.S), root = $('root'); root.replaceChildren();
  const g = PS.pianoGroups(rows).find((x) => x.key === key);
  if (!g) { setBar('Piano', '', true); root.append(el('div', 'empty', 'No saved tunings for that serial number.')); return; }
  setBar(g.rows[g.rows.length - 1].name, g.rows.length + ' visit' + (g.rows.length > 1 ? 's' : ''), true);
  PSV.piano(root, g.rows, {open: (id) => { location.hash = '#/t/' + encodeURIComponent(id); }});
}
function tuning(key) {
  const t = T.list.find((x) => x.key === key);
  const root = $('root'); root.replaceChildren();
  if (!t) { setBar('Tuning', '', true); root.append(el('div', 'empty', 'That tuning isn’t saved in this browser.')); return; }
  setBar(t.R.name, PS.day(t.R.date), true);
  const rows = T.list.map((x) => x.S), same = rows.filter((r) => r.kind && r.kind === t.R.kind);
  const D = {tuning: t.R, summary: t.S, file: t.file, old_copy: false, all_median: PSA.medians(rows), all_n: rows.length,
    kind_median: same.length > 2 ? PSA.medians(same) : null, kind_n: same.length, break_minutes: PSA.BREAK / 60};
  const g = PS.pianoOf(rows, t.S);
  const pn = g && {n: g.rows.length, idx: g.rows.indexOf(t.S) + 1, href: '#/p/' + encodeURIComponent(g.key)};
  PSV.tuning(root, D, {credit: CREDIT, piano: pn, clientReport: reportDialog, onKind: async (k, kind) => {
    const kinds = Object.assign({}, T.kinds); if (kind) kinds[k] = kind; else delete kinds[k];
    await setMeta('kinds', kinds); await load(); route();
  }});
  const rm = el('button', 'btn', 'Remove this tuning'); rm.type = 'button'; rm.setAttribute('data-html2canvas-ignore', '');
  rm.onclick = async () => { if (!confirm('Remove this tuning from this browser?')) return; await delFile(key); await load(); location.hash = '#/'; };
  const w = el('div', 'export'); w.setAttribute('data-html2canvas-ignore', ''); w.append(rm); root.append(w);
}
// ---------- client report: the technician's own name/contact lines (optional, kept in this browser), then a PDF
async function reportDialog(R) {
  const hd = Object.assign({name: '', lines: []}, (await getMeta('report-header')) || {});
  const back = el('div', 'dlg-back'), box = el('div', 'card dlg');
  box.append(el('h2', '', 'Client report'),
    el('p', 'note', 'A one-page PDF for your client: how close the tuning finished and, when Pianoscope saved the starting pitches, how far out it was when you arrived. Add your business details for the top of the page if you like. They are saved in this browser only.'));
  const name = el('input', 'input'); name.placeholder = 'Business name (optional)'; name.value = hd.name;
  const lines = el('textarea', 'input'); lines.rows = 4; lines.placeholder = 'Address, phone, email or website (optional, one per line)'; lines.value = hd.lines.join('\n');
  const row = el('div', 'dlg-btns'), go = el('button', 'btn primary', 'Make PDF'), no = el('button', 'btn', 'Cancel');
  go.type = no.type = 'button'; row.append(no, go);
  box.append(name, lines, row); back.append(box); document.body.append(back); name.focus();
  const close = () => back.remove();
  no.onclick = close; back.onclick = (e) => { if (e.target === back) close(); };
  go.onclick = async () => {
    const h = {name: name.value.trim(), lines: lines.value.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 5)};
    try { await setMeta('report-header', h); } catch (e) { /* private window: still make the PDF */ }
    const d = new Date(R.date), ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const file = (PSReport.pianoName(R) + ' Piano Report ' + ymd + '.pdf').replace(/[\\/:*?"<>|]+/g, '-');
    const a = document.createElement('a'); a.href = URL.createObjectURL(PSReport.build(R, h).output('blob')); a.download = file;
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    close();
  };
}
function route() {
  const h = location.hash.replace(/^#/, '') || '/';
  PS.tipHide();
  if (h === '/overview') overview();
  else if (h.startsWith('/t/')) tuning(decodeURIComponent(h.slice(3)));
  else if (h.startsWith('/p/')) piano(decodeURIComponent(h.slice(3)));
  else home();
  window.scrollTo(0, 0);
}
$('back').onclick = (e) => { e.preventDefault(); if (history.length > 1) history.back(); else location.hash = '#/'; };
addEventListener('hashchange', route);
if (!window.indexedDB) { $('root').replaceChildren(el('div', 'empty', 'This browser can’t save files for this page.')); return; }
load().then(route).catch((e) => { $('root').replaceChildren(el('div', 'empty', 'Could not open saved tunings: ' + (e.message || e))); });
})();
