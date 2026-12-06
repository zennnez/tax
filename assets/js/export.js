/*
 * export.js — colour-coded Excel output (port of ExcelDedupe.save_fuzzy_merge_excel).
 * Works with ExcelJS in the browser (window.ExcelJS) or in Node (pass the module in).
 * Author: Sudeep Kumar · github.com/zennnez/tax
 */
(function (root) {
  'use strict';

  const CLR = { header: '1F4E79', headerCluster: '4A235A', high: '00B050', med: 'FFEB9C', low: 'FFD7CE', poor: 'FF7C7C', best: 'C6EFCE', none: 'F1F3F5' };
  const PALETTE = ['D4E6F1', 'D5F5E3', 'FEF9E7', 'E8DAEF', 'FDEBD0', 'FDEDEC'];

  // ExcelFormatter.get_column_widths() — substring match on header, first hit wins
  const WIDTHS = [
    ['S. No.', 8], ['UPIC No.', 18], ['AutoGen No.', 15], ['AutoGen Date', 12], ['Owner Name', 25], ['Property Address', 40],
    ['Colony', 20], ['Ward', 12], ['Mobile No.', 15], ['Mobile No', 15], ['UPIC Count', 10], ['Property Type', 15],
    ['Total Area(sq m)', 15], ['Occupancy Factor', 15], ['Use Factor', 12], ['Scheme Type', 15], ['Floor', 8], ['UAV', 12],
    ['Covered Area', 12], ['Use', 12], ['Occupancy', 12], ['Age', 8], ['Structure', 12], ['AV', 12], ['Variation', 12],
    ['FY', 15], ['Notice No', 20], ['Notice Category', 18], ['123D', 12], ['123AB', 12], ['175', 12], ['Reminder 123D', 15],
    ['Reminder 123AB', 15], ['DEMAND NOTICE', 15], ['REMINDER DEMAND NOTICE', 20], ['Deficiency', 12], ['NOC', 12],
    ['Status Description', 30], ['Under Filer', 15], ['Non-Filer Year', 15], ['NonFiler Year', 15], ['Suo-Moto', 12],
    ['Suo-Moto AV', 12], ['Show Cause', 12], ['156', 10], ['138', 10], ['Warrant', 12], ['Samriddhi 22-23', 15],
    ['Suniyo 25-26', 15], ['Suniyo 26-27', 15], ['Total', 12], ['Latitude', 12], ['Longitude', 12], ['GeoTagging Date', 15],
    ['Tax Paid on Date', 15], ['Tax Paid Count', 12], ['Receipt No.', 15],
  ];
  for (let y = 2004; y < 2026; y++) WIDTHS.push([String(y).slice(2) + '-' + String(y + 1).slice(2), 10]);

  const ALIGN = [
    ['cluster_id', 'center'], ['upic no.', 'center'], ['mobile no.', 'center'], ['notice category', 'center'],
    ['ca number', 'center'], ['ward', 'center'], ['match %', 'center'], ['type of connection', 'left'],
    ['colony', 'left'], ['owner name:', 'left'], ['property address', 'left'],
  ];

  const fill = (hex) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + hex } });
  const thin = { style: 'thin', color: { argb: 'FFCCCCCC' } };
  const thick = { style: 'medium', color: { argb: 'FF000000' } };

  function cellValue(v) {
    if (v === undefined || v === null) return null;
    if (typeof v === 'number' && isNaN(v)) return null;
    return v;
  }

  function scoreStyle(v) {
    const n = Number(v);
    if (v === '' || v === null || v === undefined || isNaN(n)) return null;
    if (n >= 80) return { fill: CLR.high, font: { bold: true, color: { argb: 'FFFFFFFF' } } };
    if (n >= 60) return { fill: CLR.med, font: { bold: true } };
    if (n >= 40) return { fill: CLR.low };
    return { fill: CLR.poor };
  }

  function colourClusters(rows, wardKey) {
    const map = new Map(), wardLast = new Map();
    let prev = null;
    for (const r of rows) {
      if (!r._matched || map.has(r.cluster_id)) continue;
      const ward = String(r[wardKey] ?? '');
      const bad = new Set([prev, wardLast.get(ward)]);
      const c = PALETTE.find((x) => !bad.has(x)) || PALETTE[0];
      map.set(r.cluster_id, c); wardLast.set(ward, c); prev = c;
    }
    return map;
  }

  function widthFor(header, values) {
    const h = String(header).toLowerCase();
    for (const [k, w] of WIDTHS) if (h.includes(k.toLowerCase())) return w;
    let max = String(header).length;
    for (const v of values) {
      const s = v === null || v === undefined ? '' : String(v);
      const m = s.includes('\n') ? Math.max(...s.split('\n').map((x) => x.length)) : s.length;
      if (m > max) max = m;
    }
    return Math.min(max + 3, 50);
  }

  function styleHeader(ws, clusterCol) {
    const row = ws.getRow(1);
    row.height = 30;
    row.eachCell((cell, c) => {
      cell.fill = fill(c === clusterCol ? CLR.headerCluster : CLR.header);
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });
  }

  function buildMatchesSheet(wb, result, sheetName) {
    const { columns, rows } = result;
    const ws = wb.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.addRow(columns);
    const wardKey = columns.find((c) => /^ward_tax$/i.test(c)) || columns.find((c) => /ward/i.test(c));
    const colours = colourClusters(rows, wardKey);
    const matchCol = columns.indexOf('Match %') + 1;
    const aligns = columns.map((c) => { const l = c.toLowerCase(); const hit = ALIGN.find(([k]) => l.includes(k)); return hit ? hit[1] : 'center'; });

    rows.forEach((r, ri) => {
      const row = ws.addRow(columns.map((c) => {
        if (c === 'Best Match') return r._matched ? (r[c] ? 'Yes' : 'No') : '';
        return cellValue(r[c]);
      }));
      const base = r._matched ? fill(colours.get(r.cluster_id) || PALETTE[0]) : fill(CLR.none);
      row.eachCell({ includeEmpty: true }, (cell, c) => {
        cell.fill = base;
        cell.border = { top: thin, left: thin, right: thin, bottom: thin };
        cell.alignment = { horizontal: aligns[c - 1], vertical: 'middle', wrapText: aligns[c - 1] !== 'center' || /address|name/i.test(columns[c - 1]) };
      });
      if (matchCol > 0 && r._matched) {
        const cell = row.getCell(matchCol);
        if (r['Best Match']) { cell.fill = fill(CLR.best); cell.font = { bold: true }; }
        else { const st = scoreStyle(r['Match %']); if (st) { cell.fill = fill(st.fill); if (st.font) cell.font = st.font; } }
      }
    });

    // thick rectangle around each cluster block
    let start = 0;
    const lastCol = columns.length;
    const box = (a, b) => {
      for (let c = 1; c <= lastCol; c++) {
        const top = ws.getCell(a + 2, c), bot = ws.getCell(b + 2, c);
        top.border = Object.assign({}, top.border, { top: thick });
        bot.border = Object.assign({}, bot.border, { bottom: thick });
      }
      for (let r = a; r <= b; r++) {
        const l = ws.getCell(r + 2, 1), rt = ws.getCell(r + 2, lastCol);
        l.border = Object.assign({}, l.border, { left: thick });
        rt.border = Object.assign({}, rt.border, { right: thick });
      }
    };
    for (let i = 1; i <= rows.length; i++) {
      const same = i < rows.length && rows[i]._matched && rows[start]._matched && rows[i].cluster_id === rows[start].cluster_id;
      if (!same) { if (rows[start]._matched) box(start, i - 1); start = i; }
    }

    columns.forEach((c, i) => { ws.getColumn(i + 1).width = widthFor(c, rows.slice(0, 500).map((r) => r[c])); });
    styleHeader(ws, columns.indexOf('cluster_id') + 1);
    if (columns.length && rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: columns.length } };
    return ws;
  }

  function buildPlainSheet(wb, name, objs, cols) {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    cols = cols || (objs.length ? Object.keys(objs[0]) : []);
    ws.addRow(cols);
    objs.forEach((o) => ws.addRow(cols.map((c) => cellValue(o[c]))));
    cols.forEach((c, i) => {
      let m = String(c).length;
      for (const o of objs.slice(0, 500)) m = Math.max(m, String(o[c] ?? '').length);
      ws.getColumn(i + 1).width = Math.min(m + 3, 40);
    });
    styleHeader(ws, 0);
    ws.eachRow((row, n) => { if (n > 1) row.eachCell({ includeEmpty: true }, (cell) => { cell.alignment = { vertical: 'middle', wrapText: true }; }); });
    return ws;
  }

  /** result: output of TaxCore.finish(). Returns an ExcelJS workbook. */
  function buildWorkbook(ExcelJS, result, opts) {
    opts = opts || {};
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Sudeep Kumar · github.com/zennnez/tax';
    wb.created = new Date();
    buildMatchesSheet(wb, result, opts.sheetName || 'ElectricityMatches');
    if (result.summary.length) buildPlainSheet(wb, 'Summary', result.summary);
    if (result.excluded.length) buildPlainSheet(wb, 'Excluded', result.excluded);
    return wb;
  }

  const api = { buildWorkbook, CLR, PALETTE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TaxExport = api;
})(typeof self !== 'undefined' ? self : this);
