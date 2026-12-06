/*
 * atr-export.js — ExcelJS writer for ATR tables, diff highlights, PTR year/scheme coloring,
 * multi-sheet workbooks, and A9 multi-level merged summary reports.
 * Port of ExcelFormatter & ExcelBase.save_to_excel (excel.py L528-1246).
 * Author: Sudeep Kumar · github.com/zennnez/tax
 */
(function (root) {
  'use strict';
  const W = {
    'S. No.': 8, 'S No.': 8, 'UPIC No.': 18, 'AutoGen No.': 15, 'AutoGen Date': 12,
    'Owner Name': 25, 'Property Address': 40, Colony: 20, Ward: 12, Ward23: 12, Ward24: 12, Ward26: 12,
    'Mobile No.': 15, 'Mobile No': 15, 'UPIC Count': 10, 'Property Type': 15, 'Total Area(sq m)': 15,
    'Occupancy Factor': 15, 'Use Factor': 12, 'Scheme Type': 15, Floor: 8, UAV: 12, 'Covered Area': 12,
    Use: 12, Occupancy: 12, Age: 8, Structure: 12, AV: 12, Variation: 12, FY: 15, 'Notice No': 20,
    'Notice Category': 18, '123D': 12, '123AB': 12, '175': 12, 'Reminder 123D': 15,
    'Reminder 123AB': 15, 'DEMAND NOTICE': 15, 'REMINDER DEMAND NOTICE': 20, Deficiency: 12, NOC: 12,
    'Status Description': 30, 'Under Filer': 15, 'Non-Filer Year': 15, 'NonFiler Year': 15,
    'Suo-Moto': 12, 'Suo-Moto AV': 12, 'Show Cause': 12, '156': 10, '138': 10, Warrant: 12,
    'Samriddhi 22-23': 15, 'Suniyo 25-26': 15, 'Suniyo 26-27': 15, Total: 12, Total_hq: 12,
    Latitude: 12, Longitude: 12, 'GeoTagging Date': 15, 'Tax Paid on Date': 15, 'Tax Paid Count': 12,
    'Tax Paid Dates List': 20, 'Receipt No.': 15, '2024-25': 10, Commercial: 12,
    'Commercial Count': 12, Residential: 12, 'Residential Count': 12, 'Notice Year': 12,
    Data: 10, 'Avg Tax': 14, 'Change Date': 14,
  };
  for (let y = 2004; y <= 2026; y++) {
    const sh = String(y).slice(2) + '-' + String(y + 1).slice(2);
    W[sh] = 10;
    W[y + '-' + String(y + 1).slice(2)] = 10;
    W[sh + '_hq'] = 12;
  }
  const PTR_FIELDS = ['F', 'UAV', 'CA', 'UF', 'SF', 'OF', 'AF', 'AV'];
  const PTR_COLORS = {
    '20': 'FFE6F3FF', '21': 'FFCCE7FF', '22': 'FFB3DBFF', '23': 'FF99CFFF', '24': 'FF80C3FF', '25': 'FF66B7FF', '26': 'FF4DABFF',
    'SU_20-21': 'FFE6F7E6', 'SU_21-22': 'FFCCEFCC', 'SU_22-23': 'FFB3E7B3', 'SU_23-24': 'FF99DF99', 'SU_24-25': 'FF80D780', 'SU_25-26': 'FF66CF66', 'SU_26-27': 'FF4DC74D',
    'SM_16-17': 'FFFFF2E6', 'SM_17-18': 'FFFFE5CC', 'SM_18-19': 'FFFFD8B3', 'SM_19-20': 'FFFFCB99', 'SM_20-21': 'FFFFBE80', 'SM_21-22': 'FFFFB166', 'SM_22-23': 'FFFFA44D',
  };
  Object.keys(PTR_COLORS).forEach((k) => PTR_FIELDS.forEach((f) => { W[k + '_' + f] = 10; }));

  const WRAP = new Set([
    'Owner Name', 'Property Address', 'Status Description', 'Colony', 'Notice No', 'FY',
    'Notice Category', '123D', '123AB', '175', 'Reminder 123D', 'Reminder 123AB',
    'DEMAND NOTICE', 'REMINDER DEMAND NOTICE', 'Deficiency', 'NOC', 'Paid_Years',
    'Missing_Years', 'Tax Paid Dates List',
  ]);
  const border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  const DIFF_FILLS = {
    Green: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } },
    Red: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC7CE' } },
    Yellow: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFEB9C' } },
  };

  function ptrFillFor(colName) {
    if (!colName || !colName.includes('_')) return null;
    const parts = colName.split('_');
    const prefix = parts[0];
    let argb = null;
    if (/^\d{2}$/.test(prefix)) argb = PTR_COLORS[prefix];
    else if ((prefix === 'SU' || prefix === 'SM') && parts.length > 1) argb = PTR_COLORS[prefix + '_' + parts[1]];
    return argb ? { type: 'pattern', pattern: 'solid', fgColor: { argb } } : null;
  }

  function addTableSheet(wb, name, t, opts) {
    opts = opts || {};
    const safeName = String(name || 'Sheet1').replace(/[\\/?*\[\]:]/g, '_').slice(0, 31) || 'Sheet1';
    const ws = wb.addWorksheet(safeName, { views: [{ state: 'frozen', ySplit: 1 }] });
    const cols = t.cols || [];
    if (!cols.length) return ws;
    const hdr = ws.addRow(cols);
    hdr.height = 30;
    hdr.eachCell((c) => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: opts.headerColor || 'FF16365C' } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = border;
    });
    const wide = cols.map((c) => {
      if (W[c]) return W[c];
      let m = String(c).length;
      for (let i = 0; i < Math.min(t.rows.length, 500); i++) {
        const v = t.rows[i][c];
        if (v !== '' && v != null) m = Math.max(m, String(v).length);
      }
      return Math.min(m + 3, 50);
    });
    cols.forEach((_, i) => { ws.getColumn(i + 1).width = wide[i]; });

    const ptrFills = opts.ptrColoring !== false ? cols.map(ptrFillFor) : cols.map(() => null);
    const hl = opts.highlights || null;

    t.rows.forEach((r, idx) => {
      const rIdx = idx + 2;
      const vals = cols.map((c) => {
        const v = r[c];
        if (v === '' || v == null || (typeof v === 'number' && isNaN(v))) return null;
        if (v && typeof v === 'object' && 'y' in v) return new Date(Date.UTC(v.y, v.m - 1, v.d, v.H || 0, v.M || 0, v.S || 0));
        return v;
      });
      const row = ws.addRow(vals);
      const rowHl = hl ? (hl.get(rIdx + '|UPIC No.') || null) : null;
      row.eachCell({ includeEmpty: true }, (c, i) => {
        c.border = border;
        const colName = cols[i - 1];
        if (WRAP.has(colName)) c.alignment = { wrapText: true, vertical: 'top' };
        if (c.value instanceof Date) c.numFmt = 'yyyy-mm-dd';
        if (hl) {
          const cellHl = hl.get(rIdx + '|' + colName);
          if (cellHl && DIFF_FILLS[cellHl]) c.fill = DIFF_FILLS[cellHl];
          else if ((rowHl === 'Green' || rowHl === 'Red') && DIFF_FILLS[rowHl]) c.fill = DIFF_FILLS[rowHl];
        } else if (ptrFills[i - 1]) {
          c.fill = ptrFills[i - 1];
        }
      });
    });

    if (t.rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };

    if (opts.diffLegend) {
      const lr = t.rows.length + 3;
      const title = ws.getCell(lr, 1);
      title.value = 'Color Legend:';
      title.font = { bold: true, size: 12 };
      const items = [
        ['Green', 'New entries or values not present in yesterday'],
        ['Red', 'Deleted entries or missing values in today'],
        ['Yellow', 'Changed values from yesterday to today'],
      ];
      items.forEach(([k, desc], i) => {
        const c1 = ws.getCell(lr + 1 + i, 1);
        c1.value = k;
        c1.fill = DIFF_FILLS[k];
        c1.border = border;
        const c2 = ws.getCell(lr + 1 + i, 2);
        c2.value = desc;
      });
    }
    return ws;
  }

  /** Returns an ExcelJS workbook. Extra sheets: [{ name, table, opts }]. */
  function buildWorkbook(ExcelJS, table, extra, mainName, mainOpts) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Sudeep Kumar · github.com/zennnez/tax';
    addTableSheet(wb, mainName || 'merged', table, mainOpts);
    (extra || []).forEach((e) => addTableSheet(wb, e.name, e.table, e.opts));
    return wb;
  }

  /** Multi-sheet workbook from [{ name, table, opts }]. */
  function buildMultiSheetWorkbook(ExcelJS, sheets) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Sudeep Kumar · github.com/zennnez/tax';
    (sheets || []).forEach((s) => addTableSheet(wb, s.name, s.table, s.opts));
    return wb;
  }

  /** A9 Non-Filer Ward Summary workbook with 3-level merged headers matching _write_summary_excel. */
  function buildSummaryWorkbook(ExcelJS, summaryData) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Sudeep Kumar · github.com/zennnez/tax';
    const ws = wb.addWorksheet('Summary');
    const groups = [
      ['Ward', [['Ward', 1]]],
      ['Commercial', [['Filer 23-24', 2], ['Filed 24-25', 2], ['Remaining', 2], ['Notices', 2]]],
      ['Residential', [['Filer 23-24', 2], ['Filed 24-25', 2], ['Remaining', 2], ['Notices', 2]]],
      ['Total', [['Filer 23-24', 2], ['Filed 24-25', 2], ['Remaining', 2], ['Notices', 2]]],
    ];
    const subCols = ['Ward', 'Count', 'Amount', 'Count', 'Amount', 'Count', 'Amount', 'Done', 'Left',
      'Count', 'Amount', 'Count', 'Amount', 'Count', 'Amount', 'Done', 'Left',
      'Count', 'Amount', 'Count', 'Amount', 'Count', 'Amount', 'Done', 'Left'];
    ws.addRow(new Array(25).fill(''));
    ws.addRow(new Array(25).fill(''));
    ws.addRow(subCols);
    summaryData.forEach((row) => ws.addRow(row));

    ws.mergeCells(1, 1, 3, 1);
    const wc = ws.getCell(1, 1);
    wc.value = 'Ward';
    wc.font = { bold: true };
    wc.alignment = { horizontal: 'center', vertical: 'center' };

    let col = 2;
    const groupBounds = [];
    for (const [grp, subs] of groups.slice(1)) {
      const start = col;
      for (const [, count] of subs) col += count;
      const end = col - 1;
      groupBounds.push([start, end]);
      const c = ws.getCell(1, start);
      c.value = grp;
      c.font = { bold: true };
      c.alignment = { horizontal: 'center', vertical: 'center' };
      if (end > start) ws.mergeCells(1, start, 1, end);
    }
    col = 2;
    const subBounds = [];
    for (const [, subs] of groups.slice(1)) {
      for (const [sub, count] of subs) {
        const start = col, end = col + count - 1;
        subBounds.push([start, end]);
        const c = ws.getCell(2, start);
        c.value = sub;
        c.font = { bold: true };
        c.alignment = { horizontal: 'center', vertical: 'center' };
        if (end > start) ws.mergeCells(2, start, 2, end);
        col += count;
      }
    }
    const maxRow = ws.rowCount;
    const thin = { style: 'thin', color: { argb: 'FF000000' } };
    const thick = { style: 'medium', color: { argb: 'FF000000' } };
    const groupStartSet = new Set(groupBounds.map((x) => x[0]));
    const groupEndSet = new Set(groupBounds.map((x) => x[1]));
    const subStartSet = new Set(subBounds.map((x) => x[0]));
    const subEndSet = new Set(subBounds.map((x) => x[1]));

    for (let r = 1; r <= maxRow; r++) {
      for (let c = 1; c <= 25; c++) {
        const cell = ws.getCell(r, c);
        if (r === 3) {
          cell.font = { bold: true };
          cell.alignment = { horizontal: 'center', vertical: 'center' };
        }
        if (r === maxRow) cell.font = { bold: true };
        const b = { left: thin, right: thin, top: thin, bottom: thin };
        if (c === 1) { b.left = thick; b.right = thick; if (r === 1) b.top = thick; if (r === maxRow) b.bottom = thick; }
        if (groupStartSet.has(c)) b.left = thick;
        if (groupEndSet.has(c)) b.right = thick;
        if (subStartSet.has(c) && b.left === thin) b.left = thick;
        if (subEndSet.has(c) && b.right === thin) b.right = thick;
        if (r === 1) b.top = thick;
        if (r === 3) b.bottom = thick;
        if (r === maxRow) b.bottom = thick;
        cell.border = b;
      }
    }
    ws.getColumn(1).width = 18;
    for (let c = 2; c <= 25; c++) ws.getColumn(c).width = 12;
    return wb;
  }

  async function wbToBlob(wb) {
    const buf = await wb.xlsx.writeBuffer();
    return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  async function toBlob(ExcelJS, table, extra, mainName, mainOpts) {
    return wbToBlob(buildWorkbook(ExcelJS, table, extra, mainName, mainOpts));
  }

  const api = { buildWorkbook, buildMultiSheetWorkbook, buildSummaryWorkbook, addTableSheet, wbToBlob, toBlob };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AtrExport = api;
})(typeof self !== 'undefined' ? self : this);
