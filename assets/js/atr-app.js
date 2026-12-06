/* atr-app.js — UI for the ATR build chain (tax, notices, geotag, ATR). Author: Sudeep Kumar */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const A = window.AtrCore;
  const state = { files: { tax: [], notice: [], geo: [], atr: [], old: null }, res: {} };
  const KINDS = [['xlsx', 'Yearly tax download'], ['samriddhi', 'Samriddhi (amnesty) file'], ['suniyo', 'Suniyo file'], ['tax_hq', 'HQ tax file']];

  const wardList = () => ($('wards').value || '').split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
  const extOf = (n) => (n.split('.').pop() || '').toLowerCase();
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function fyFromName(n) { const m = n.match(/(?:20)?(\d\d)\s*[-_]\s*(?:20)?(\d\d)/); return m ? `${m[1]}-${m[2]}` : null; }
  function showError(step, msg) { const e = $('e-' + step); e.hidden = !msg; e.innerHTML = msg ? '<strong>' + esc(msg.title) + '</strong>' + esc(msg.body || '') : ''; }
  const fail = (step, title, e) => { showError(step, { title, body: (e && e.message) || String(e) }); $('s-' + step).textContent = ''; };

  async function readFile(file) {
    let buf;
    try { buf = await file.arrayBuffer(); } catch (e) { throw new Error('Could not open ' + file.name + '. Add it again.'); }
    try { return A.readWorkbook(window.XLSX, buf); } catch (e) { throw new Error(file.name + ' is not a spreadsheet this page can read (' + e.message + ').'); }
  }
  const tick = () => new Promise((r) => setTimeout(r, 15));

  function listFiles(step) {
    const el = $('l-' + step), fs = state.files[step];
    if (step === 'tax') {
      el.innerHTML = fs.map((f, i) => `<div style="margin:6px 0">${esc(f.file.name)} <small><select data-i="${i}" aria-label="File type for ${esc(f.file.name)}">${KINDS.map((k) => `<option value="${k[0]}"${k[0] === f.kind ? ' selected' : ''}>${k[1]}</option>`).join('')}</select></small></div>`).join('');
      el.querySelectorAll('select').forEach((s) => s.addEventListener('change', () => { fs[+s.dataset.i].kind = s.value; }));
    } else if (step === 'notice' || step === 'geo') {
      el.innerHTML = fs.map((f) => `<div>${esc(f.file.name)} <small>${f.sam ? 'Samriddhi status' : f.fy ? 'year ' + f.fy : 'year not found in the name'}</small></div>`).join('');
    } else el.innerHTML = fs.map((f) => `<div>${esc(f.file.name)} <small>${esc(f.role || '')}</small></div>`).join('');
    $('r-' + step).disabled = !fs.length && step !== 'atr';
    if (step === 'atr') refreshAtr();
  }

  function pick(step, files) {
    const arr = [...files];
    if (!arr.length) return;
    if (step === 'tax') state.files.tax = arr.map((file) => ({ file, kind: /amnesty|samri/i.test(file.name) ? 'samriddhi' : /suniyo/i.test(file.name) ? 'suniyo' : /hq/i.test(file.name) ? 'tax_hq' : 'xlsx' }));
    else if (step === 'notice') state.files.notice = arr.map((file) => ({ file, sam: /samri/i.test(file.name), fy: /samri/i.test(file.name) ? null : fyFromName(file.name) }));
    else if (step === 'geo') state.files.geo = arr.map((file) => ({ file, fy: fyFromName(file.name) }));
    else if (step === 'atr') {
      state.files.atr = arr.map((file) => ({ file, role: /notice/i.test(file.name) ? 'notices' : /geo/i.test(file.name) ? 'geotag' : /tax/i.test(file.name) ? 'tax' : '' }));
    }
    showError(step, null);
    listFiles(step);
  }
  function refreshAtr() {
    const have = state.res.tax && state.res.notice && state.res.geo;
    const up = state.files.atr.length >= 3;
    $('r-atr').disabled = !(have || up);
    $('s-atr').textContent = have || up ? '' : 'Finish steps 1 to 3, or choose the three merged files.';
  }

  function summary(step, t, extra, name, extraSheets) {
    const o = $('o-' + step);
    o.innerHTML = `<div class="summary"><p class="lead">${esc(extra.lead)}</p><ul class="facts">${extra.facts.map((f) => `<li>${esc(f[0])} <b>${esc(f[1])}</b></li>`).join('')}</ul><div class="dl"><button class="btn primary" type="button">Download ${esc(name)}</button><span class="status" role="status" aria-live="polite"></span></div></div>`;
    const btn = o.querySelector('button'), st = o.querySelector('.status');
    btn.addEventListener('click', async () => {
      btn.disabled = true; st.textContent = 'Preparing the file…';
      try {
        const blob = await window.AtrExport.toBlob(window.ExcelJS, t, extraSheets);
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
        st.textContent = 'Downloaded.';
      } catch (e) { st.textContent = 'The Excel file could not be built: ' + e.message; }
      btn.disabled = false;
    });
  }
  const skippedText = (sk) => (sk && sk.length ? sk.map((s) => s.name + ': ' + s.reason).join('\n') : '');
  async function wrap(step, label, fn) {
    const btn = $('r-' + step); btn.disabled = true; showError(step, null); $('o-' + step).innerHTML = '';
    $('s-' + step).textContent = 'Working…'; await tick();
    try { await fn(); } catch (e) { fail(step, label, e); }
    btn.disabled = step === 'atr' ? !(state.res.tax && state.res.notice && state.res.geo) && state.files.atr.length < 3 : !state.files[step].length;
  }

  async function runTax() {
    await wrap('tax', 'The tax files could not be merged.', async () => {
      const files = [];
      for (const f of state.files.tax) {
        const wb = await readFile(f.file);
        files.push({ name: f.file.name, kind: f.kind, ext: extOf(f.file.name), aoa: wb.aoa() });
      }
      const r = A.mergeTax(files, { wardList: wardList() });
      state.res.tax = r.table; $('s-tax').textContent = 'Done.';
      const sk = skippedText(r.skipped);
      if (sk) { const e = $('e-tax'); e.hidden = false; e.className = 'msg info'; e.innerHTML = '<strong>Some files were skipped</strong>' + esc(sk); }
      summary('tax', r.table, { lead: `${r.table.rows.length.toLocaleString()} properties from ${files.length - r.skipped.length} files.`, facts: [['Properties', r.table.rows.length.toLocaleString()], ['Columns', r.table.cols.length]] }, 'tax.xlsx');
      refreshAtr();
    });
  }
  async function runNotice() {
    await wrap('notice', 'The notices could not be merged.', async () => {
      const fy = []; let sam = null; const unnamed = [];
      for (const f of state.files.notice) {
        const wb = await readFile(f.file);
        if (f.sam) sam = wb.aoa(); else if (f.fy) fy.push({ fy: f.fy, aoa: wb.aoa() }); else unnamed.push(f.file.name);
      }
      if (unnamed.length) throw new Error('Could not find the year in: ' + unnamed.join(', ') + '. Rename them like 2024-25.xlsx.');
      const r = A.mergeNotices(fy, sam, { wardList: wardList(), fixIsoSwap: $('fixiso').checked });
      state.res.notice = r.table; $('s-notice').textContent = 'Done.';
      const sk = skippedText(r.skipped);
      if (sk) { const e = $('e-notice'); e.hidden = false; e.className = 'msg info'; e.innerHTML = '<strong>Some files were skipped</strong>' + esc(sk); }
      summary('notice', r.table, { lead: `${r.table.rows.length.toLocaleString()} properties with notices.`, facts: [['Properties', r.table.rows.length.toLocaleString()], ['Files', fy.length + (sam ? 1 : 0)]] }, 'notices.xlsx');
      refreshAtr();
    });
  }
  async function runGeo() {
    await wrap('geo', 'The geotag files could not be merged.', async () => {
      const fy = []; const unnamed = [];
      for (const f of state.files.geo) { const wb = await readFile(f.file); if (f.fy) fy.push({ fy: f.fy, aoa: wb.aoa() }); else unnamed.push(f.file.name); }
      if (unnamed.length) throw new Error('Could not find the year in: ' + unnamed.join(', ') + '. Rename them like 24-25.xlsx.');
      const r = A.mergeGeotag(fy, { wardList: wardList() });
      state.res.geo = r.table; $('s-geo').textContent = 'Done.';
      const sk = skippedText(r.skipped);
      if (sk) { const e = $('e-geo'); e.hidden = false; e.className = 'msg info'; e.innerHTML = '<strong>Some files were skipped</strong>' + esc(sk); }
      summary('geo', r.table, { lead: `${r.table.rows.length.toLocaleString()} geotag records.`, facts: [['Records', r.table.rows.length.toLocaleString()]] }, 'geotag.xlsx');
      refreshAtr();
    });
  }
  async function runAtr() {
    await wrap('atr', 'The ATR could not be built.', async () => {
      let tax = state.res.tax, notice = state.res.notice, geo = state.res.geo;
      if (state.files.atr.length >= 3) {
        const got = {};
        for (const f of state.files.atr) {
          const wb = await readFile(f.file);
          const aoa = wb.aoa(wb.sheetNames.includes('merged') ? 'merged' : undefined);
          const t = A.tableFromAoa(aoa, 0);
          const role = f.role || (t.cols.includes('Notice Category') ? 'notices' : t.cols.includes('Latitude') && !t.cols.includes('Total') ? 'geotag' : 'tax');
          got[role] = t;
        }
        if (!got.tax || !got.notices || !got.geotag) throw new Error('Choose one merged tax file, one notices file and one geotag file (name them tax, notices and geotag).');
        tax = got.tax; notice = got.notices; geo = got.geotag;
      }
      if (!tax || !notice || !geo) throw new Error('Run steps 1 to 3 first, or choose the three merged files.');
      let old = null;
      if (state.files.old) { const wb = await readFile(state.files.old); old = A.tableFromAoa(wb.aoa(), 0); }
      const r = A.mergeAtr(tax, notice, geo, old, { wardList: wardList(), latestGeotagDate: $('latestgeo').checked });
      $('s-atr').textContent = 'Done.';
      const facts = [['Properties', r.table.rows.length.toLocaleString()], ['Columns', r.table.cols.length]];
      if (old) facts.push(['Values carried over from the old ATR', r.carried.toLocaleString()]);
      if (r.duplicates.length) facts.push(['Rows sharing a UPIC', r.duplicates.length]);
      if (r.notes.length) { const e = $('e-atr'); e.hidden = false; e.className = 'msg info'; e.innerHTML = '<strong>Note</strong>' + esc(r.notes.join('\n')); }
      summary('atr', r.table, { lead: `${r.table.rows.length.toLocaleString()} properties in the ATR.`, facts }, 'atr.xlsx', r.duplicates.length ? [{ name: 'Duplicates', table: { cols: r.table.cols, rows: r.duplicates } }] : []);
    });
  }

  for (const s of ['tax', 'notice', 'geo', 'atr']) {
    $('f-' + s).addEventListener('change', (e) => { pick(s, e.target.files); });
    const lbl = document.querySelector(`label[for="f-${s}"]`);
    lbl.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('f-' + s).click(); } });
  }
  $('f-old').addEventListener('change', (e) => { const f = e.target.files[0]; state.files.old = f || null; $('l-old').textContent = f ? f.name : ''; });
  $('r-tax').addEventListener('click', runTax);
  $('r-notice').addEventListener('click', runNotice);
  $('r-geo').addEventListener('click', runGeo);
  $('r-atr').addEventListener('click', runAtr);
  refreshAtr();
})();
