/*
 * compare-app.js — UI for "Compare electricity data with property tax".
 * Author: Sudeep Kumar · github.com/zennnez/tax
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const Core = window.TaxCore, Exp = window.TaxExport;

  const ROLES = {
    tax: { label: 'Property tax', idName: 'UPIC No.', idKind: 'tax_id', idLabel: 'UPIC number' },
    elec: { label: 'Electricity', idName: 'CA NUMBER', idKind: 'elec_id', idLabel: 'CA number' },
  };
  const state = { tax: null, elec: null, result: null, view: 'matches', busy: false };

  /* ---------- small helpers ---------- */
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const k in (attrs || {})) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    }
    kids.flat().forEach((c) => { if (c !== null && c !== undefined) n.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return n;
  }
  const fmt = (n) => Number(n).toLocaleString('en-IN');
  const plural = (n, one, many) => fmt(n) + ' ' + (n === 1 ? one : many);
  const lines = (id) => $(id).value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const show = (node, on) => { node.hidden = !on; };

  function showError(msg) { $('error').textContent = msg; show($('error'), !!msg); }
  function showNotice(msg) { $('notice').textContent = msg || ''; show($('notice'), !!msg); }
  function setStatus(msg) { $('status').textContent = msg; }

  /* ---------- reading files ---------- */
  async function readWorkbook(file) {
    const buf = await file.arrayBuffer();
    if (!window.XLSX) throw new Error('The spreadsheet reader did not load. Check your connection and reload the page.');
    return window.XLSX.read(buf, { type: 'array', cellDates: true });
  }
  function sheetToTable(wb, sheetName) {
    const ws = wb.Sheets[sheetName];
    const grid = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true, blankrows: false });
    if (!grid.length) return { headers: [], rows: [] };
    const seen = new Map();
    const headers = grid[0].map((h, i) => {
      let name = String(h === '' ? 'Column ' + (i + 1) : h).trim();
      const n = (seen.get(name) || 0) + 1; seen.set(name, n);
      return n > 1 ? name + '_' + n : name;
    });
    const rows = grid.slice(1).map((r) => { const o = {}; headers.forEach((h, i) => { o[h] = r[i] === undefined ? '' : r[i]; }); return o; });
    return { headers, rows };
  }

  async function loadFile(role, file) {
    const info = $('info-' + role);
    info.textContent = 'Reading ' + file.name + '…';
    showError('');
    try {
      const wb = await readWorkbook(file);
      state[role] = { name: file.name, wb, sheet: wb.SheetNames[0], table: null, map: {} };
      selectSheet(role, wb.SheetNames[0]);
      const sel = $('sheetsel-' + role);
      sel.replaceChildren(...wb.SheetNames.map((s) => el('option', { value: s, text: s })));
      show($('sheet-' + role), wb.SheetNames.length > 1);
    } catch (e) {
      state[role] = null;
      info.textContent = '';
      show($('map-' + role), false);
      $('parcel-' + role).classList.remove('loaded');
      showError('Could not read ' + file.name + '. ' + (e.message || e) + '\nUse an .xlsx, .xls or .csv file with the column names in the first row.');
    }
    refreshRun();
  }

  function selectSheet(role, sheet) {
    const s = state[role];
    s.sheet = sheet;
    s.table = sheetToTable(s.wb, sheet);
    const t = s.table;
    $('info-' + role).replaceChildren(s.name, el('br'), el('small', { text: plural(t.rows.length, 'row', 'rows') + ', ' + plural(t.headers.length, 'column', 'columns') }));
    $('parcel-' + role).classList.add('loaded');
    s.map = {
      address: Core.guessColumn(t.headers, 'address'), ward: Core.guessColumn(t.headers, 'ward'),
      owner: Core.guessColumn(t.headers, 'owner'), colony: Core.guessColumn(t.headers, 'colony'),
      id: Core.guessColumn(t.headers, ROLES[role].idKind),
    };
    renderMap(role);
  }

  function renderMap(role) {
    const s = state[role], box = $('map-' + role);
    const fields = [
      ['address', 'Property address', true], ['ward', 'Ward', true],
      ['id', ROLES[role].idLabel, false], ['owner', 'Owner name', false], ['colony', 'Colony', false],
    ];
    box.replaceChildren(...fields.map(([key, label, req]) => {
      const id = `map-${role}-${key}`;
      const sel = el('select', { id, 'data-role': role, 'data-key': key },
        el('option', { value: '', text: req ? 'Choose a column' : 'None' }),
        s.table.headers.map((h) => el('option', { value: h, text: h })));
      sel.value = s.map[key] || '';
      sel.addEventListener('change', () => { s.map[key] = sel.value; refreshRun(); });
      return el('div', { class: 'field' }, el('label', { for: id }, label, req ? el('span', { class: 'req', text: ' *' }) : null), sel);
    }));
    show(box, true);
  }

  /* ---------- run gating ---------- */
  function anchorValue() { return document.querySelector('input[name="anchor"]:checked').value; }
  function missing() {
    const out = [];
    for (const role of ['tax', 'elec']) {
      const s = state[role];
      if (!s) { out.push(ROLES[role].label + ' file'); continue; }
      if (!s.map.address) out.push(ROLES[role].label + ' address column');
      if (!s.map.ward) out.push(ROLES[role].label + ' ward column');
    }
    const a = anchorValue();
    if (a === 'tax' && state.tax && !state.tax.map.id) out.push('UPIC column');
    if (a === 'elec' && state.elec && !state.elec.map.id) out.push('CA number column');
    return out;
  }
  function refreshRun() {
    const m = missing();
    $('run').disabled = state.busy || m.length > 0;
    if (!state.busy) setStatus(m.length ? 'Still needed: ' + m.join(', ') + '.' : 'Ready.');
  }

  /* ---------- matching ---------- */
  function collectOpts() {
    const num = (id, d, lo, hi) => { const v = parseFloat($(id).value); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
    return {
      threshold: num('threshold', 20, 0, 100), topN: Math.round(num('topn', 5, 1, 50)),
      anchor: anchorValue(), includeUnmatched: $('unmatched').checked, fillColony: $('fillcolony').checked,
      showScores: $('showscores').checked,
      wardsUnion: lines('wardsunion').map((l) => l.split(',').map((x) => Core.normalizeAddress(x, true)).filter(Boolean)).filter((g) => g.length > 1),
      hide: lines('cols-hide'), front: lines('cols-front'), back: lines('cols-back'),
    };
  }

  function runWorkers(ctx, onProgress) {
    const P1 = ctx.prepT.recs, P2 = ctx.prepE.recs, jobs = ctx.plan.jobs;
    const shards = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2)));
    return new Promise((resolve, reject) => {
      let workers = [];
      const parts = [];
      let finished = 0;
      const cleanup = () => workers.forEach((w) => w.terminate());
      try {
        for (let k = 0; k < shards; k++) {
          const w = new Worker('../assets/js/worker.js');
          workers.push(w);
          w.onmessage = (e) => {
            const m = e.data;
            if (m.type === 'progress') onProgress(m.n);
            else if (m.type === 'error') { cleanup(); reject(new Error(m.message)); }
            else if (m.type === 'done') { parts.push(m.results); if (++finished === shards) { cleanup(); resolve(parts); } }
          };
          w.onerror = (e) => { cleanup(); reject(new Error(e.message || 'Worker failed to start')); };
          w.postMessage({ P1, P2, jobs, opts: ctx.opts, shard: k, shards });
        }
      } catch (err) { cleanup(); reject(err); }
    }).then((parts) => jobs.map((_, ji) => parts.flatMap((p) => p[ji])));
  }

  // Fallback when workers are unavailable (for example the page opened from a file): same maths, in slices
  async function runInSlices(ctx, onProgress) {
    const P1 = ctx.prepT.recs, P2 = ctx.prepE.recs, jobs = ctx.plan.jobs, K = 24;
    const results = jobs.map(() => []);
    for (let k = 0; k < K; k++) {
      for (let ji = 0; ji < jobs.length; ji++) {
        let n = 0;
        results[ji].push(...Core.matchJob(P1, P2, jobs[ji], ctx.opts, k, K, () => { n++; }));
        onProgress(n);
      }
      await new Promise((r) => setTimeout(r, 0));
    }
    return results;
  }

  async function run() {
    if (state.busy) return;
    showError(''); showNotice('');
    show($('results'), false);
    state.busy = true; $('run').disabled = true;
    const bar = $('bar'), fill = bar.firstElementChild;
    show(bar, true); fill.style.width = '2%';
    try {
      setStatus('Preparing…');
      await new Promise((r) => setTimeout(r, 30));
      const opts = collectOpts();
      const tax = Core.canonicalize(state.tax.table, state.tax.map, 'UPIC No.');
      const elec = Core.canonicalize(state.elec.table, state.elec.map, 'CA NUMBER');
      const ctx = Core.plan(tax, elec, opts);

      if (!ctx.plan.jobs.length) {
        const w = (P) => Array.from(new Set(P.flatMap((r) => r.wardTokens))).slice(0, 12).join(', ') || 'none found';
        throw new Error('No ward appears in both files, so there is nothing to compare.\nWards in the property tax file: ' + w(ctx.prepT.recs) +
          '\nWards in the electricity file: ' + w(ctx.prepE.recs) + '\nCheck the ward columns above, or list equivalent wards under Advanced.');
      }
      const total = ctx.plan.jobs.reduce((s, j) => s + j.d1.length, 0);
      let done = 0;
      const onProgress = (n) => { done += n; fill.style.width = Math.min(98, 4 + (done / total) * 94) + '%'; setStatus('Matching… ' + fmt(Math.min(done, total)) + ' of ' + fmt(total) + ' property records'); };
      setStatus('Matching… 0 of ' + fmt(total) + ' property records');

      let results, fallback = false;
      try { results = await runWorkers(ctx, onProgress); }
      catch (e) { fallback = true; done = 0; results = await runInSlices(ctx, onProgress); }

      const out = Core.finish(ctx, results);
      out.anchor = opts.anchor;
      state.result = out; state.view = 'matches'; state.limit = 0;
      fill.style.width = '100%';
      setStatus('Done.');
      renderResults(out);
      const notes = [];
      if (fallback) notes.push('Background workers were not available, so matching ran on the main thread. This is slower but the results are the same.');
      const cf = out.stats.colonyFilled;
      if (cf.tax || cf.elec) notes.push('Colony was filled from the address for ' + [cf.tax ? plural(cf.tax, 'property tax row', 'property tax rows') : '', cf.elec ? plural(cf.elec, 'electricity row', 'electricity rows') : ''].filter(Boolean).join(' and ') + '.');
      showNotice(notes.join('\n'));
    } catch (e) {
      console.error(e);
      setStatus('Stopped.');
      showError((e.validation ? 'Some required columns are missing.\n' : '') + (e.message || String(e)));
    } finally {
      state.busy = false; refreshRun();
      setTimeout(() => show(bar, false), 600);
    }
  }

  /* ---------- results ---------- */
  function band(v) { const n = Number(v); return n >= 80 ? 'hi' : n >= 60 ? '' : n >= 40 ? 'lo' : 'po'; }

  function renderResults(out) {
    const s = out.stats;
    show($('results'), true);
    $('lead').textContent = s.pairs
      ? `${plural(s.taxMatched, 'property tax record', 'property tax records')} matched to ${plural(s.elecMatched, 'electricity connection', 'electricity connections')}.`
      : 'No matches at this score. Try a lower score or more candidates.';
    const facts = [
      ['Compared', `${fmt(s.taxUsed)} property tax rows and ${fmt(s.elecUsed)} electricity rows`],
      ['Wards in both files', s.wards.join(', ') || 'none'],
      ['Candidate pairs', fmt(s.pairs) + ' in ' + plural(s.clusters, 'group', 'groups')],
      ['No match found', `${fmt(s.taxUnmatched)} property tax, ${fmt(s.elecUnmatched)} electricity`],
      ['Left out', fmt(s.excluded) + ' rows (see the Excluded tab)'],
    ];
    if (s.wardFixed) facts.push(['Ward corrected from address', fmt(s.wardFixed) + ' rows']);
    $('facts').replaceChildren(...facts.map(([k, v]) => el('li', {}, k + ': ', el('b', { text: v }))));
    renderTabs(out);
    renderView();
    $('results').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  function renderTabs(out) {
    const un = out.rows.filter((r) => !r._matched);
    const tabs = [
      ['matches', 'Matches (' + fmt(out.clusterOrder.length) + ')'],
      ['unmatched', 'No match (' + fmt(un.length) + ')'],
      ['excluded', 'Excluded (' + fmt(out.excluded.length) + ')'],
      ['summary', 'Summary'],
    ];
    $('tabs').replaceChildren(...tabs.map(([k, label]) => el('button', {
      type: 'button', role: 'tab', 'aria-selected': String(state.view === k), 'data-view': k, text: label,
      onclick: () => { state.view = k; renderTabs(out); renderView(); },
    })));
    show($('finder'), state.view === 'matches' || state.view === 'unmatched');
  }

  const LIMIT = 60;
  function renderView() {
    const out = state.result, v = $('view'), q = $('find').value.trim().toLowerCase();
    if (!out) return;
    const hit = (obj) => !q || Object.values(obj).some((x) => String(x ?? '').toLowerCase().includes(q));

    if (state.view === 'matches') {
      const by = new Map();
      out.rows.forEach((r) => { if (r._matched) { if (!by.has(r.cluster_id)) by.set(r.cluster_id, []); by.get(r.cluster_id).push(r); } });
      const groups = out.clusterOrder.map((c) => by.get(c)).filter((g) => !q || g.some(hit));
      const shown = groups.slice(0, state.limit || LIMIT);
      v.replaceChildren(el('p', { class: 'more', text: 'Best match marks the highest-scoring candidate for each property tax record.' }), ...shown.map(clusterCard));
      if (!groups.length) v.append(el('p', { class: 'more', text: q ? 'Nothing matches that search.' : 'No groups to show.' }));
      if (groups.length > shown.length) {
        v.append(el('p', { class: 'more' }, `Showing ${fmt(shown.length)} of ${fmt(groups.length)} groups. `,
          el('button', { class: 'linkbtn', type: 'button', onclick: () => { state.limit = (state.limit || LIMIT) + 100; renderView(); }, text: 'Show 100 more' }),
          ' The Excel file has all of them.'));
      }
    } else if (state.view === 'unmatched') {
      const rows = out.rows.filter((r) => !r._matched && hit(r));
      const cols = ['UPIC No.', 'CA NUMBER', 'Owner Name_tax', 'Property Address_tax', 'Owner Name_elec', 'Property Address_elec', 'Ward_tax', 'Ward_elec'].filter((c) => out.columns.includes(c));
      v.replaceChildren(table(cols, rows.slice(0, 200)));
      if (rows.length > 200) v.append(el('p', { class: 'more', text: `Showing 200 of ${fmt(rows.length)}. The Excel file has all of them.` }));
      if (!rows.length) v.append(el('p', { class: 'more', text: 'Every row found a candidate, or this output option is off.' }));
    } else if (state.view === 'excluded') {
      v.replaceChildren(out.excluded.length ? table(Object.keys(out.excluded[0]), out.excluded.slice(0, 300)) : el('p', { class: 'more', text: 'No rows were left out.' }));
      if (out.excluded.length > 300) v.append(el('p', { class: 'more', text: `Showing 300 of ${fmt(out.excluded.length)}.` }));
    } else {
      v.replaceChildren(out.summary.length ? table(Object.keys(out.summary[0]), out.summary.slice(0, 300)) : el('p', { class: 'more', text: 'No groups yet.' }));
    }
  }

  function table(cols, rows) {
    return el('div', { class: 'tablewrap' }, el('table', {},
      el('thead', {}, el('tr', {}, cols.map((c) => el('th', { scope: 'col', text: c })))),
      el('tbody', {}, rows.map((r) => el('tr', {}, cols.map((c) => el('td', { text: r[c] === undefined || r[c] === null ? '' : String(r[c]) })))))));
  }

  function clusterCard(rows) {
    const first = rows[0], best = Math.max(...rows.map((r) => r['Match %']));
    const byElec = state.result.anchor !== 'tax';
    const title = byElec ? 'CA ' + first['CA NUMBER'] : 'UPIC ' + (first['UPIC No.'] ?? first.cluster_id);
    return el('article', { class: 'cluster' },
      el('header', {}, title, el('span', { text: plural(rows.length, 'candidate', 'candidates') }), el('span', { class: 'best', text: 'Best score ' + best })),
      rows.map((r) => el('div', { class: 'pair' },
        el('div', { class: 'side-t' }, r['Property Address_tax'] ?? '', el('small', { text: [r['UPIC No.'], r['Owner Name_tax'], r['Ward_tax']].filter(Boolean).join(' · ') })),
        el('div', { class: 'side-e' }, r['Property Address_elec'] ?? '', el('small', { text: [r['CA NUMBER'], r['Owner Name_elec'], r['Ward_elec']].filter(Boolean).join(' · ') })),
        el('div', { class: 'score' }, el('span', { class: 'chip ' + band(r['Match %']), text: String(r['Match %']) }), r['Best Match'] ? el('span', { class: 'badge', title: 'Highest-scoring candidate for this property tax record', text: 'Best match' }) : null))));
  }

  /* ---------- download ---------- */
  async function download() {
    const btn = $('download'), st = $('dlstatus');
    btn.disabled = true; st.textContent = 'Building the workbook…';
    try {
      if (!window.ExcelJS) throw new Error('The Excel writer did not load. Reload the page and try again.');
      await new Promise((r) => setTimeout(r, 20));
      const wb = Exp.buildWorkbook(window.ExcelJS, state.result);
      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const a = el('a', { href: URL.createObjectURL(blob), download: 'tax_electricity_matched_' + new Date().toISOString().slice(0, 10) + '.xlsx' });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      st.textContent = 'Downloaded.';
    } catch (e) {
      console.error(e);
      st.textContent = '';
      showError('Could not build the Excel file. ' + (e.message || e));
    } finally { btn.disabled = false; }
  }

  /* ---------- wiring ---------- */
  function setColumnLists() {
    $('cols-hide').value = Core.DEFAULT_HIDE.join('\n');
    $('cols-front').value = Core.DEFAULT_FRONT.join('\n');
    $('cols-back').value = Core.DEFAULT_BACK.join('\n');
  }

  async function loadSample(role) {
    const url = '../samples/' + (role === 'tax' ? 'sample_property_tax.xlsx' : 'sample_electricity.xlsx');
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const blob = await res.blob();
      await loadFile(role, new File([blob], url.split('/').pop()));
    } catch (e) {
      showError('The sample file could not be loaded. ' + (location.protocol === 'file:' ? 'Open the site from a web server or GitHub Pages instead of the file system.' : String(e.message || e)));
    }
  }

  function init() {
    setColumnLists();
    for (const role of ['tax', 'elec']) {
      const input = $('file-' + role), parcel = $('parcel-' + role), lbl = $('lbl-' + role);
      input.addEventListener('change', () => { if (input.files[0]) loadFile(role, input.files[0]); input.value = ''; });
      lbl.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
      ['dragenter', 'dragover'].forEach((ev) => parcel.addEventListener(ev, (e) => { e.preventDefault(); parcel.classList.add('drag'); }));
      ['dragleave', 'drop'].forEach((ev) => parcel.addEventListener(ev, (e) => { e.preventDefault(); parcel.classList.remove('drag'); }));
      parcel.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) loadFile(role, f); });
      $('sheetsel-' + role).addEventListener('change', (e) => { selectSheet(role, e.target.value); refreshRun(); });
    }
    document.querySelectorAll('[data-sample]').forEach((b) => b.addEventListener('click', () => loadSample(b.dataset.sample)));
    document.querySelectorAll('input[name="anchor"]').forEach((r) => r.addEventListener('change', refreshRun));
    $('reset-cols').addEventListener('click', setColumnLists);
    $('run').addEventListener('click', run);
    $('download').addEventListener('click', download);
    $('find').addEventListener('input', () => { state.limit = LIMIT; renderView(); });
    refreshRun();
  }
  init();
})();
