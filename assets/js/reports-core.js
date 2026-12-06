/*
 * reports-core.js — Pure JS port of report.py (A12 management reports & B5 daily reports).
 * Works in browser and Node (tests). No DOM.
 * Author: Sudeep Kumar · github.com/zennnez/tax
 */
(function (root) {
  'use strict';
  const AC = (typeof module !== 'undefined' && module.exports) ? require('./atr-core.js') : root.AtrCore;
  const AT = (typeof module !== 'undefined' && module.exports) ? require('./atr-tools.js') : root.AtrTools;

  const isNull = (v) => v === null || v === undefined || (typeof v === 'number' && isNaN(v));
  const strVal = (v) => (isNull(v) ? '' : v instanceof AC.PyDate ? v.fmt('iso') : String(v)).trim();
  const numVal = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
  const round2 = (v) => Math.round(v * 100) / 100;
  const normWard = (v) => {
    const s = strVal(v);
    if (!s || ['nan', 'none', ''].includes(s.toLowerCase())) return 'Unknown';
    return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const PROPERTY_TYPE_MAPPING = {
    'AGRICULTURAL': 'Agricultural',
    'BEAUTY SALOON/ PARLOUR': 'Commercial',
    'BUILDER FLAT / FLOOR': 'Residential',
    'COMMERCIAL GENERAL / OTHER NON-RESIDENTIAL / OTHER COMMERCIAL PURPOSES HAVING COVERED AREA ABOVE THAN OF 150 SQ.MTRS': 'Commercial',
    'COMMERCIAL GENERAL / OTHER NON-RESIDENTIAL/ OTHER COMMERCIAL PURPOSES HAVING COVERED AREA 139.5 SQ.MTRS AND ABOVE': 'Commercial',
    'COMMERCIAL GENERAL / OTHER NON-RESIDENTIAL/ OTHER COMMERCIAL PURPOSES HAVING COVERED AREA 139.5 SQ.MTRS AND ABOVE FOR UNIFIED MCD FROM 2022-2023': 'Commercial',
    'COMMERCIAL GENERAL / OTHER NON-RESIDENTIAL/OTHER COMMERCIAL PURPOSES HAVING COVERED AREA LESS THAN OF 139.5 SQ.MTRS': 'Commercial',
    'COMMERCIAL GENERAL / OTHER NON-RESIDENTIAL/OTHER COMMERCIAL PURPOSES HAVING COVERED AREA LESS THAN OF 139.5 SQ.MTRS FOR UNIFIED MCD FROM 2022-2023': 'Commercial',
    'COMMERCIAL GENERAL / OTHER NON-RESIDENTIAL/OTHER COMMERCIAL PURPOSES HAVING COVERED AREA LESS THAN OF 150 SQ.MTRS': 'Commercial',
    'COMMERCIAL SPECIAL': 'Commercial',
    'COMMUNITY CENTER': 'Community Center',
    'COMMUNITY CENTER (HAVING COVERED AREA LESS THAN 139.5 SQ.MTR) FOR UNIFIED MCD FROM 2022-2023': 'Community Center',
    'COMPANY/CORPORATION PREMISES BEING USED AS TRANSIT RESIDENCE TOTALLY FOR ITS EMPLOYEES WITHOUT ANY CHARGE': 'Commercial',
    'CONVENIENT SHOPPING CENTER (HAVING COVERED AREA 139.5 SQ.MTR AND ABOVE) FOR UNIFIED MCD FROM 2022-2023': 'Commercial',
    'CONVENIENT SHOPPING CENTER (HAVING COVERED AREA LESS THAN 150 SQ.MTR)': 'Commercial',
    'EXEMPTED PROPERTIES TYPE NON RESIDENTIAL': 'Exempted',
    'EXEMPTED PROPERTIES TYPE RESIDENTIAL': 'Exempted',
    'FARM HOUSE RESIDENTIAL': 'Residential',
    'GUEST HOUSES': 'PG',
    'GUEST HOUSES/INNS/LODGES/PAYING GUEST HOUSES(PG)': 'PG',
    'INDUSTRIAL - VACANT': 'Industrial',
    'INDUSTRIAL (NOTIFIED INDL.AREA)-SELF OCCUPIED/TENANTED': 'Industrial',
    'INDUSTRIAL (OTHER THAN NOTIFIED INDL. AREA) SELF OCCUPIED / TENANTED MORE THAN 139.5 SQ MT': 'Industrial',
    'INDUSTRIAL- BUILDING NOT IN INDUSTRIAL USE- HAVING AREA MORE THAN 150 SQ.MTRS': 'Industrial',
    'INDUSTRIAL LIGHT INDUSTRIAL': 'Industrial',
    'INDUSTRIAL UNITS/ INDUSTRIAL AREA-SELF OCCUPIED / TENANTED': 'Industrial',
    'INDUSTRIAL(OTHER THAN NOTIFIED INDL. AREA)SELF OCCUPIED / TENANTED LESS THAN 139.5 SQ MT': 'Industrial',
    'INDUSTRIAL-SELFOCCUPIED / TENANTED FOR UNIFIED MCD FROM 2022-2023': 'Industrial',
    'INSTITUTION MEDICAL': 'Hospital',
    'INSTITUTIONAL EDUCATIONAL': 'School',
    'LOCAL SHOPPING CENTER (HAVING COVERED AREA 150 SQ.MTR AND ABOVE)': 'Commercial',
    'LOCAL SHOPPING CENTER (HAVING COVERED AREA LESS THAN 150 SQ.MTR)': 'Commercial',
    'LOCAL SHOPPING CENTER / COMMERICAL SHOPPING CENTER': 'Commercial',
    'NHCC(NON HIERARCHICAL COMMERCIAL CENTRE)': 'Commercial',
    'RESIDENTIAL DDA FLATS': 'Residential',
    'RESIDENTIAL DDA JANTA FLATS': 'Residential',
    'RESIDENTIAL GROUP HOUSING': 'Residential',
    'RESIDENTIAL PLOTTED': 'Residential',
    'SHOPS 139.5 SQ. MTRS AND ABOVE FOR UNIFIED MCD FROM 2022-2023': 'Commercial',
    'SHOPS LESS THAN 139.5 SQ. MTRS FOR UNIFIED MCD FROM 2022-2023': 'Commercial',
    'UNSTARRED HOTELS/ INN 139.5 SQ. MTRS AND ABOVE FOR UNIFIED MCD FROM 2022-2023': 'Hotel',
    'UNSTARRED HOTELS/ INN LESS THAN 139.5 SQ. MTRS FOR UNIFIED MCD FROM 2022-2023': 'Hotel',
  };

  function mapPropertyType(val, enableMap) {
    const s = strVal(val);
    if (!s || ['None', 'Unknown', 'nan', 'null'].includes(s)) return 'Unknown';
    const u = s.toUpperCase();
    if (enableMap === false) return u;
    return PROPERTY_TYPE_MAPPING[u] || u;
  }

  function normalizeNoticeCategory(val) {
    const x = strVal(val).toUpperCase();
    if (!x) return x;
    if (x.includes('REMINDER') && (x.includes('123 A/B') || x.includes('123 AB') || x.includes('123AB'))) return 'Reminder 123AB';
    if (x.includes('REMINDER') && (x.includes('123 D') || x.includes('123D'))) return 'Reminder 123D';
    if (x.includes('DEMAND NOTICE')) return 'Demand Notice';
    if (x.includes('123 A/B') || x.includes('123 AB') || x.includes('123AB')) return '123AB';
    if (x.includes('123 D') || x.includes('123D')) return '123D';
    if (x.includes('175')) return '175';
    return x;
  }

  function catPriority(cat) {
    const c = strVal(cat).toUpperCase();
    if (c.includes('123D')) return 1;
    if (c.includes('123AB') || c.includes('123 A/B')) return 2;
    if (c.includes('175')) return 3;
    if (c.includes('DEMAND')) return 4;
    return 10;
  }

  function extractRowAmount(row, cols) {
    const cands = ['Tax Received', 'Tax Paid', 'Amount', 'Samriddhi 22-23', 'Suniyo 25-26', 'Suniyo 26-27'];
    for (const c of cands) {
      if ((cols ? cols.includes(c) : c in row) && !isNull(row[c]) && row[c] !== '') return numVal(row[c]);
    }
    const sunCol = (cols || Object.keys(row)).find((c) => /^Suniyo \d{2}-\d{2}$/.test(c));
    if (sunCol) return numVal(row[sunCol]);
    return 0;
  }

  function normalizeTable(tbl, enableMap) {
    if (!tbl || !tbl.rows) return { cols: [], rows: [] };
    const cols = tbl.cols.slice();
    if (!cols.includes('Ward')) cols.push('Ward');
    if (!cols.includes('Property Type')) cols.push('Property Type');
    if (!cols.includes('Amount')) cols.push('Amount');
    const rows = tbl.rows.map((r) => {
      const o = Object.assign({}, r);
      o.Ward = normWard(o.Ward);
      o['Property Type'] = mapPropertyType(o['Property Type'], enableMap);
      o.Amount = extractRowAmount(o, cols);
      if ('UPIC No.' in o) o['UPIC No.'] = strVal(o['UPIC No.']).toUpperCase();
      return o;
    });
    return { cols, rows };
  }

  function parseFlexibleDate(v) {
    if (v instanceof AC.PyDate) return v;
    if (typeof v === 'number' && !isNaN(v) && v > 59) {
      const ms = Date.UTC(1899, 11, 30) + Math.round(v * 86400000);
      const d = new Date(ms);
      return new AC.PyDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
    const s = strVal(v);
    if (!s) return null;
    if (/^\d{4,5}$/.test(s)) {
      const n = parseInt(s, 10);
      if (n > 59 && n < 100000) {
        const ms = Date.UTC(1899, 11, 30) + n * 86400000;
        const d = new Date(ms);
        return new AC.PyDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
      }
    }
    return AC.parseMixedDayfirst(s, true);
  }

  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function monthPeriodKey(d) { return d.y * 100 + d.m; }
  function monthLabel(d) { return `${MONTHS_SHORT[d.m - 1]}-${String(d.y).slice(2)}`; }

  function detectDateCol(cols) {
    const cands = ['Tax Paid on Date', 'Tax Paid Date', 'Receipt Date', 'Payment Initiated Date', 'Payment Date', 'Submitted Date', 'submitted_date', 'Issue Date', 'Due Date', 'Notice Date', 'Date'];
    for (const c of cands) if (cols.includes(c)) return c;
    return cols.find((c) => /date/i.test(c)) || null;
  }

  function uniqCount(rows, col) {
    const s = new Set();
    for (const r of rows) {
      const v = strVal(r[col]);
      if (v && v !== 'nan' && v !== 'None') s.add(v);
    }
    return s.size;
  }

  function sumCol(rows, col) {
    let t = 0;
    for (const r of rows) t += numVal(r[col]);
    return round2(t);
  }

  function groupMap(rows, keyFn) {
    const m = new Map();
    for (const r of rows) {
      const k = keyFn(r);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    }
    return m;
  }

  // ---- build_monthly_tax (report.py L1130) ----
  function buildMonthlyTax(tbl) {
    if (!tbl || !tbl.rows.length) return { cols: ['Ward', 'Subtotal Count', 'Subtotal Amount'], rows: [] };
    const t = normalizeTable(tbl);
    const cands = ['Tax Paid on Date', 'submitted_date', 'Submitted Date'].filter((c) => t.cols.includes(c));
    const det = detectDateCol(t.cols);
    if (det && !cands.includes(det)) cands.push(det);
    if (!cands.length) return { cols: ['Ward', 'Subtotal Count', 'Subtotal Amount'], rows: [] };

    const withDate = [];
    const periodToLabel = new Map();
    for (const r of t.rows) {
      let dt = null;
      for (const c of cands) { dt = parseFlexibleDate(r[c]); if (dt) break; }
      if (!dt) continue;
      const pk = monthPeriodKey(dt);
      periodToLabel.set(pk, monthLabel(dt));
      withDate.push(Object.assign({}, r, { __pk: pk }));
    }
    const periods = [...periodToLabel.keys()].sort((a, b) => b - a);
    const labels = periods.map((p) => periodToLabel.get(p));
    const cols = ['Ward', 'Subtotal Count', 'Subtotal Amount'];
    for (const m of labels) cols.push(`${m} Count`, `${m} Amount`);

    const byWard = groupMap(withDate, (r) => r.Ward);
    const rows = [];
    for (const w of [...byWard.keys()].sort()) {
      const wr = byWard.get(w);
      const o = { Ward: w, 'Subtotal Count': uniqCount(wr, 'UPIC No.'), 'Subtotal Amount': sumCol(wr, 'Amount') };
      for (let i = 0; i < periods.length; i++) {
        const mr = wr.filter((x) => x.__pk === periods[i]);
        o[`${labels[i]} Count`] = uniqCount(mr, 'UPIC No.');
        o[`${labels[i]} Amount`] = sumCol(mr, 'Amount');
      }
      rows.push(o);
    }
    const gt = { Ward: 'GRAND TOTAL' };
    for (const c of cols.slice(1)) gt[c] = c.endsWith('Count') ? rows.reduce((s, r) => s + r[c], 0) : round2(rows.reduce((s, r) => s + r[c], 0));
    rows.push(gt);
    return { cols, rows };
  }

  function buildMonthlyTaxSumTables(r1, r2) {
    if ((!r1 || !r1.rows.length) && (!r2 || !r2.rows.length)) return { cols: [], rows: [] };
    const mSet = new Set();
    const parseMonths = (r) => (r && r.cols ? r.cols.filter((c) => c.endsWith(' Count') && c !== 'Subtotal Count').map((c) => c.slice(0, -6)) : []);
    parseMonths(r1).forEach((m) => mSet.add(m));
    parseMonths(r2).forEach((m) => mSet.add(m));
    const mKey = (s) => {
      const [mon, yr] = s.split('-');
      const mi = MONTHS_SHORT.indexOf(mon);
      return mi >= 0 ? (2000 + parseInt(yr, 10)) * 100 + (mi + 1) : 0;
    };
    const months = [...mSet].sort((a, b) => mKey(b) - mKey(a));
    const wards = new Set();
    const addWards = (r) => (r ? r.rows.filter((x) => !/grand total/i.test(x.Ward)).forEach((x) => wards.add(x.Ward)) : null);
    addWards(r1); addWards(r2);
    const cols = ['Ward', 'Subtotal Count', 'Subtotal Amount'];
    months.forEach((m) => cols.push(`${m} Count`, `${m} Amount`));

    const rows = [];
    for (const w of [...wards].sort()) {
      const g1 = r1 ? r1.rows.filter((x) => x.Ward === w) : [];
      const g2 = r2 ? r2.rows.filter((x) => x.Ward === w) : [];
      const sumField = (arr, col) => arr.reduce((s, x) => s + numVal(x[col]), 0);
      const o = {
        Ward: w,
        'Subtotal Count': sumField(g1, 'Subtotal Count') + sumField(g2, 'Subtotal Count'),
        'Subtotal Amount': round2(sumField(g1, 'Subtotal Amount') + sumField(g2, 'Subtotal Amount')),
      };
      for (const m of months) {
        o[`${m} Count`] = sumField(g1, `${m} Count`) + sumField(g2, `${m} Count`);
        o[`${m} Amount`] = round2(sumField(g1, `${m} Amount`) + sumField(g2, `${m} Amount`));
      }
      rows.push(o);
    }
    const gt = { Ward: 'Grand Total' };
    for (const c of cols.slice(1)) gt[c] = c.endsWith('Count') ? rows.reduce((s, r) => s + r[c], 0) : round2(rows.reduce((s, r) => s + r[c], 0));
    rows.push(gt);
    return { cols, rows };
  }

  // ---- build_monthly_notice & build_monthly_notice_recovery ----
  function buildMonthlyNotice(noticeRows) {
    if (!noticeRows || !noticeRows.length) return { cols: ['Ward', 'Notice Category', 'TOTAL'], rows: [] };
    const periodToLabel = new Map();
    const valid = [];
    const dateCands = ['Issue Date', 'DEMAND NOTICE', '123D', '123AB', '175', 'Reminder 123D', 'Reminder 123AB', 'Deficiency', 'NOC'];
    for (const r of noticeRows) {
      let dt = parseFlexibleDate(r['Issue Date']);
      if (!dt) for (const dc of dateCands) { dt = parseFlexibleDate(r[dc]); if (dt) break; }
      if (!dt) continue;
      const pk = monthPeriodKey(dt);
      periodToLabel.set(pk, monthLabel(dt));
      valid.push(Object.assign({}, r, {
        Ward: normWard(r.Ward),
        __cat: normalizeNoticeCategory(r['Notice Category'] || 'Unknown'),
        __pk: pk,
      }));
    }
    const periods = [...periodToLabel.keys()].sort((a, b) => b - a);
    const labels = periods.map((p) => periodToLabel.get(p));
    const cols = ['Ward', 'Notice Category', 'TOTAL'].concat(labels);

    const rows = [];
    const byWard = groupMap(valid, (r) => r.Ward);
    for (const w of [...byWard.keys()].sort()) {
      const byCat = groupMap(byWard.get(w), (r) => r.__cat);
      for (const cat of [...byCat.keys()].sort()) {
        const grp = byCat.get(cat);
        const noCol = grp.some((x) => strVal(x['Notice No'])) ? 'Notice No' : 'UPIC No.';
        const o = { Ward: w, 'Notice Category': cat, TOTAL: uniqCount(grp, noCol) };
        for (let i = 0; i < periods.length; i++) {
          o[labels[i]] = uniqCount(grp.filter((x) => x.__pk === periods[i]), noCol);
        }
        rows.push(o);
      }
    }
    const baseLen = rows.length;
    const byCatAll = groupMap(rows.slice(0, baseLen), (r) => r['Notice Category']);
    for (const [cat, grp] of byCatAll.entries()) {
      const o = { Ward: `${cat} TOTAL`, 'Notice Category': 'ALL', TOTAL: grp.reduce((s, x) => s + x.TOTAL, 0) };
      for (const m of labels) o[m] = grp.reduce((s, x) => s + x[m], 0);
      rows.push(o);
    }
    const gt = { Ward: 'GRAND TOTAL', 'Notice Category': 'ALL', TOTAL: rows.slice(0, baseLen).reduce((s, x) => s + x.TOTAL, 0) };
    for (const m of labels) gt[m] = rows.slice(0, baseLen).reduce((s, x) => s + x[m], 0);
    rows.push(gt);
    return { cols, rows, periods, labels };
  }

  function buildMonthlyNoticeRecovery(noticeUnionRows, mRows) {
    const mn = buildMonthlyNotice(noticeUnionRows);
    if (!mn.rows.length) return { summary: mn, detail: { cols: [], rows: [] } };
    const monthCols = mn.labels || [];
    const taxRec = mRows.filter((r) => /(20-21|21-22|22-23|23-24|24-25|25-26|26-27)/.test(r.Source));
    const tRecWithPk = [];
    const recPeriodMap = new Map();
    for (const r of taxRec) {
      const dt = parseFlexibleDate(r['Tax Paid on Date']) || parseFlexibleDate(r.submitted_date) || parseFlexibleDate(r['Submitted Date']);
      if (!dt) continue;
      const pk = monthPeriodKey(dt);
      recPeriodMap.set(pk, monthLabel(dt));
      tRecWithPk.push(Object.assign({}, r, { __pk: pk, __cat: normalizeNoticeCategory(r['Consolidated Category']) }));
    }
    const cols = ['Ward', 'Notice Category', 'TOTAL'];
    monthCols.forEach((m) => cols.push(`${m} Issued`, `${m} Recovered Count`, `${m} Recovered Amount`));

    const base = mn.rows.filter((r) => !String(r.Ward).includes('TOTAL') && !String(r['Notice Category']).includes('TOTAL'));
    const outRows = [];
    for (const r of base) {
      const o = { Ward: r.Ward, 'Notice Category': r['Notice Category'], TOTAL: r.TOTAL };
      const sub = tRecWithPk.filter((x) => x.Ward === r.Ward && x.__cat === r['Notice Category']);
      for (let i = 0; i < monthCols.length; i++) {
        const ml = monthCols[i];
        const pk = mn.periods[i];
        const mSub = sub.filter((x) => x.__pk === pk);
        o[`${ml} Issued`] = r[ml];
        o[`${ml} Recovered Count`] = uniqCount(mSub, 'UPIC No.');
        o[`${ml} Recovered Amount`] = sumCol(mSub, 'Amount');
      }
      outRows.push(o);
    }
    const numCols = cols.slice(2);
    const wardTotals = [];
    for (const [w, gw] of groupMap(outRows, (x) => x.Ward).entries()) {
      const o = { Ward: `${w} TOTAL`, 'Notice Category': 'ALL' };
      numCols.forEach((c) => { o[c] = round2(gw.reduce((s, x) => s + numVal(x[c]), 0)); });
      wardTotals.push(o);
    }
    const catTotals = [];
    for (const [cat, gc] of groupMap(outRows, (x) => x['Notice Category']).entries()) {
      const o = { Ward: 'ALL', 'Notice Category': `${cat} TOTAL` };
      numCols.forEach((c) => { o[c] = round2(gc.reduce((s, x) => s + numVal(x[c]), 0)); });
      catTotals.push(o);
    }
    const gt = { Ward: 'GRAND TOTAL', 'Notice Category': 'ALL' };
    numCols.forEach((c) => { gt[c] = round2(outRows.reduce((s, x) => s + numVal(x[c]), 0)); });

    const detailCols = tRecWithPk.length ? Object.keys(tRecWithPk[0]).filter((c) => !c.startsWith('__')) : [];
    return {
      summary: { cols, rows: outRows.concat(wardTotals, catTotals, [gt]) },
      detail: { cols: detailCols, rows: tRecWithPk },
    };
  }

  // ---- generate_grouped_report (report.py L106) ----
  function generateGroupedReport(rows, groupCols, noticeYears) {
    if (!rows || !rows.length) return { cols: [], rows: [] };
    const nYears = noticeYears || ['22-23', '23-24', '24-25', '25-26'];
    const calcStats = (grp, lbls) => {
      const o = Object.assign({}, lbls, { Count: uniqCount(grp, 'UPIC No.'), Amount: sumCol(grp, 'Amount') });
      for (const ny of nYears) {
        const col = `Notice No ${ny}`;
        o[`Notices ${ny}`] = grp.some((x) => col in x) ? uniqCount(grp, col) : 0;
      }
      return o;
    };
    const out = [];
    if (groupCols.length === 3) {
      const [c1, c2, c3] = groupCols;
      for (const [v1, g1] of [...groupMap(rows, (r) => strVal(r[c1]) || 'Unknown').entries()].sort()) {
        for (const [v2, g2] of [...groupMap(g1, (r) => strVal(r[c2]) || 'No Notice').entries()].sort()) {
          for (const [v3, g3] of [...groupMap(g2, (r) => strVal(r[c3]) || 'Unknown').entries()].sort()) {
            out.push(calcStats(g3, { [c1]: v1, [c2]: v2, [c3]: v3 }));
          }
          out.push(calcStats(g2, { [c1]: v1, [c2]: `${v2} SUB-TOTAL`, [c3]: 'ALL' }));
        }
        out.push(calcStats(g1, { [c1]: `${v1} TOTAL`, [c2]: 'ALL', [c3]: 'ALL' }));
      }
    } else if (groupCols.length === 2) {
      const [c1, c2] = groupCols;
      for (const [v1, g1] of [...groupMap(rows, (r) => strVal(r[c1]) || 'Unknown').entries()].sort()) {
        for (const [v2, g2] of [...groupMap(g1, (r) => strVal(r[c2]) || 'Unknown').entries()].sort()) {
          out.push(calcStats(g2, { [c1]: v1, [c2]: v2 }));
        }
        out.push(calcStats(g1, { [c1]: `${v1} TOTAL`, [c2]: 'ALL' }));
      }
    }
    const gtLbl = {};
    groupCols.forEach((c, i) => { gtLbl[c] = i === 0 ? 'GRAND TOTAL' : 'ALL'; });
    out.push(calcStats(rows, gtLbl));
    const cols = out.length ? Object.keys(out[0]) : [];
    return { cols, rows: out };
  }

  // ---- Main Management Report Suite (report.py generate_report L2311) ----
  function generateReport(inputs) {
    // inputs: { taxFiles: [{ name, kind, ext, aoa }], noticeFiles: [{ name, fy, aoa }], targetsAoa?, gtlAoa?, wardList? }
    const wardList = inputs.wardList || [];
    const taxDict = {};
    const taxByYear = {};
    const stdYears = ['20-21', '21-22', '22-23', '23-24', '24-25', '25-26', '26-27'];
    let amnestyTbl = null, suniyoTbl = null, suniyoName = '';

    for (const f of inputs.taxFiles || []) {
      const ext = f.ext || (f.name && f.name.split('.').pop().toLowerCase()) || 'csv';
      let kind = f.kind;
      if (!kind) {
        if (/amnesty|samriddhi/i.test(f.name)) kind = 'samriddhi';
        else if (/suniyo/i.test(f.name)) kind = 'suniyo';
        else kind = ext === 'xlsx' ? 'xlsx' : 'csv';
      }
      const proc = AC.processTaxFile(f.aoa, kind, ext, wardList);
      // Deduplicate by UPIC No.
      const seen = new Set();
      const dedupRows = [];
      for (const r of proc.rows) {
        const u = strVal(r['UPIC No.']).toUpperCase();
        if (!u || seen.has(u)) continue;
        seen.add(u);
        dedupRows.push(Object.assign({}, r, { 'UPIC No.': u }));
      }
      const tbl = { cols: proc.cols, rows: dedupRows };
      taxDict[f.name] = tbl;
      if (kind === 'samriddhi') amnestyTbl = tbl;
      else if (kind === 'suniyo') { suniyoTbl = tbl; suniyoName = f.name; }
      else {
        const ym = stdYears.find((y) => f.name.includes(y));
        if (ym) taxByYear[ym] = tbl;
      }
    }

    const nYears = ['22-23', '23-24', '24-25', '25-26', '26-27'];
    const noticeFullByYear = {};
    const noticeMasterMap = new Map();
    for (const nf of inputs.noticeFiles || []) {
      let fy = nf.fy;
      if (!fy) {
        const m = String(nf.name || '').match(/(20\d{2}-\d{2}|\d{2}-\d{2})/);
        if (m) fy = m[1].length === 7 ? m[1].slice(2) : m[1];
      }
      if (!fy) continue;
      let t = AC.readFyFile(nf.aoa, fy);
      if (wardList.length && t.cols.includes('Ward')) t = AC.wardFilter(t, wardList).table;
      t.rows.forEach((r) => { r['UPIC No.'] = strVal(r['UPIC No.']).toUpperCase(); });
      noticeFullByYear[fy] = t;

      // Best category per UPIC for this FY
      const bestForFy = new Map();
      for (const r of t.rows) {
        const u = r['UPIC No.'];
        if (!u) continue;
        const p = catPriority(r['Notice Category']);
        const prev = bestForFy.get(u);
        if (!prev || p < prev.prio) bestForFy.set(u, { prio: p, no: r['Notice No'], cat: r['Notice Category'] });
      }
      for (const [u, info] of bestForFy.entries()) {
        if (!noticeMasterMap.has(u)) noticeMasterMap.set(u, { 'UPIC No.': u });
        const rec = noticeMasterMap.get(u);
        rec[`Notice No ${fy}`] = info.no;
        rec[`Notice Category ${fy}`] = info.cat;
      }
    }
    const activeNYears = nYears.filter((ny) => noticeFullByYear[ny]);
    const useNYears = activeNYears.length ? activeNYears : ['22-23', '23-24', '24-25', '25-26'];
    for (const rec of noticeMasterMap.values()) {
      let latest = 'No Notice';
      for (let i = useNYears.length - 1; i >= 0; i--) {
        const c = rec[`Notice Category ${useNYears[i]}`];
        if (strVal(c)) { latest = normalizeNoticeCategory(c); break; }
      }
      rec['Consolidated Category'] = latest;
    }

    const paidUpicsFor = (tbl, longYr) => {
      const s = new Set();
      if (!tbl) return s;
      for (const r of tbl.rows) if (strVal(r['Tax Paid For Year']).includes(longYr)) s.add(r['UPIC No.']);
      return s;
    };
    const u2526 = paidUpicsFor(taxByYear['25-26'], '2025-2026');
    const histYrs = ['20-21', '21-22', '22-23', '23-24', '24-25'];
    const uHist = new Set();
    histYrs.forEach((y) => { if (taxByYear[y]) taxByYear[y].rows.forEach((r) => uHist.add(r['UPIC No.'])); });
    const uAmn = new Set(amnestyTbl ? amnestyTbl.rows.map((r) => r['UPIC No.']) : []);
    const uSun = new Set(suniyoTbl ? suniyoTbl.rows.map((r) => r['UPIC No.']) : []);
    const uAnyHist = new Set([...uHist, ...uAmn]);
    const cnfUpics = new Set([...uAnyHist].filter((u) => !u2526.has(u)));

    const u2425Hist = new Set([
      ...paidUpicsFor(taxByYear['24-25'], '2024-2025'),
      ...paidUpicsFor(taxByYear['25-26'], '2024-2025'),
    ]);
    const nfUpics = new Set([...u2425Hist].filter((u) => !u2526.has(u)));

    const filterBySet = (tbls, uSet) => {
      const seen = new Set(), rows = [], colsSet = new Set();
      for (const t of tbls) {
        if (!t) continue;
        t.cols.forEach((c) => colsSet.add(c));
        for (const r of t.rows) {
          if (uSet.has(r['UPIC No.']) && !seen.has(r['UPIC No.'])) { seen.add(r['UPIC No.']); rows.push(r); }
        }
      }
      return { cols: [...colsSet], rows };
    };
    const tableCnf = filterBySet(histYrs.map((y) => taxByYear[y]).concat([amnestyTbl]), cnfUpics);
    const tableNf = filterBySet([taxByYear['24-25'], taxByYear['25-26']], nfUpics);
    const tableNfSun = filterBySet([suniyoTbl], nfUpics);
    const tableCnfSun = filterBySet([suniyoTbl], cnfUpics);

    const otherThanSun = new Set();
    Object.entries(taxDict).forEach(([fn, t]) => { if (fn !== suniyoName) t.rows.forEach((r) => otherThanSun.add(r['UPIC No.'])); });
    const sunOnlyUpics = new Set([...uSun].filter((u) => !otherThanSun.has(u)));
    const tableSunOnly = filterBySet([suniyoTbl], sunOnlyUpics);

    const nonSchemeUpics = new Set();
    stdYears.forEach((y) => { if (taxByYear[y]) taxByYear[y].rows.forEach((r) => nonSchemeUpics.add(r['UPIC No.'])); });
    const schemeOnlyUpics = new Set([...uAmn, ...uSun].filter((u) => !nonSchemeUpics.has(u)));
    const tableSchemesOnly = filterBySet([amnestyTbl, suniyoTbl], schemeOnlyUpics);

    const otherThanAmn = new Set();
    Object.entries(taxDict).forEach(([fn, t]) => { if (t !== amnestyTbl) t.rows.forEach((r) => otherThanAmn.add(r['UPIC No.'])); });
    const amnOnlyUpics = new Set([...uAmn].filter((u) => !otherThanAmn.has(u)));
    const tableAmnOnly = filterBySet([amnestyTbl], amnOnlyUpics);

    const u2526Files = new Set([
      ...(taxByYear['25-26'] ? taxByYear['25-26'].rows.map((r) => r['UPIC No.']) : []),
      ...uSun,
    ]);
    const newUpics2526 = new Set([...u2526Files].filter((u) => !uAnyHist.has(u)));
    const tableNewUpics = filterBySet([taxByYear['25-26'], suniyoTbl], newUpics2526);

    const sunNoticeUpics = new Set([...uSun].filter((u) => noticeMasterMap.has(u)));
    const tableSunNotice = filterBySet([suniyoTbl], sunNoticeUpics);
    tableSunNotice.rows = tableSunNotice.rows.map((r) => Object.assign({}, r, noticeMasterMap.get(r['UPIC No.']) || {}));
    if (!tableSunNotice.cols.includes('Consolidated Category')) tableSunNotice.cols.push('Consolidated Category');

    // Master m_df
    const mRows = [];
    for (const [fn, t] of Object.entries(taxDict)) {
      const src = t === amnestyTbl ? 'Amnesty' : t === suniyoTbl ? 'Suniyo' : fn;
      const nt = normalizeTable(t);
      for (const r of nt.rows) {
        const nInfo = noticeMasterMap.get(r['UPIC No.']) || { 'Consolidated Category': 'No Notice' };
        mRows.push(Object.assign({}, r, nInfo, { Source: src }));
      }
    }

    // upicMap & issuedByYear
    const upicMap = new Map();
    for (const r of mRows) if (!upicMap.has(r['UPIC No.'])) upicMap.set(r['UPIC No.'], { Ward: r.Ward, 'Property Type': r['Property Type'] });

    const issuedByYear = {};
    for (const ny of useNYears) {
      const base = noticeFullByYear[ny];
      if (!base) { issuedByYear[ny] = []; continue; }
      const seenKey = new Set();
      const rows = [];
      for (const r of base.rows) {
        const u = r['UPIC No.'];
        const uInfo = upicMap.get(u) || {};
        const w = strVal(r.Ward) ? normWard(r.Ward) : (uInfo.Ward || 'Unknown');
        const pt = uInfo['Property Type'] || 'Unknown';
        const cat = normalizeNoticeCategory(r['Notice Category'] || 'Unknown');
        const no = strVal(r['Notice No']);
        const dk = `${w}|${cat}|${no}`;
        if (no && seenKey.has(dk)) continue;
        if (no) seenKey.add(dk);
        rows.push({ 'UPIC No.': u, Ward: w, 'Property Type': pt, [`Notice No ${ny}`]: no, [`Notice Category ${ny}`]: cat });
      }
      issuedByYear[ny] = rows;
    }

    // New UPICs per year & scheme
    const yFiles = ['20-21', '21-22', '22-23', '23-24', '24-25', '25-26'];
    const uSeen = new Set(), nUPerYr = {};
    for (const y of yFiles) {
      if (taxByYear[y]) {
        const cur = new Set(taxByYear[y].rows.map((r) => r['UPIC No.']));
        nUPerYr[y] = new Set([...cur].filter((u) => !uSeen.has(u)));
        cur.forEach((u) => uSeen.add(u));
      }
    }
    const u2023 = new Set();
    ['20-21', '21-22', '22-23'].forEach((y) => { if (taxByYear[y]) taxByYear[y].rows.forEach((r) => u2023.add(r['UPIC No.'])); });
    const nUAmn = new Set([...uAmn].filter((u) => !u2023.has(u)));
    const nUSun = sunOnlyUpics;

    function calcM(grp, lbls) {
      const o = Object.assign({}, lbls, {
        'Total Amount': sumCol(grp, 'Amount'),
        'Unique UPICs': uniqCount(grp, 'UPIC No.'),
        'Total Payments': grp.length,
      });
      for (const y of yFiles) {
        const yg = grp.filter((r) => r.Source.includes(y));
        const yl = `FY ${y}`;
        o[`${yl} Amount`] = sumCol(yg, 'Amount');
        o[`${yl} Payments`] = uniqCount(yg, 'UPIC No.');
        const nSet = nUPerYr[y] || new Set();
        o[`${yl} New UPICs`] = new Set(yg.map((r) => r['UPIC No.']).filter((u) => nSet.has(u))).size;
      }
      const amnG = grp.filter((r) => r.Source === 'Amnesty');
      const sunG = grp.filter((r) => r.Source === 'Suniyo');
      o['Samriddhi Amount'] = sumCol(amnG, 'Amount');
      o['Samriddhi Payments'] = uniqCount(amnG, 'UPIC No.');
      o['Samriddhi New UPICs'] = new Set(amnG.map((r) => r['UPIC No.']).filter((u) => nUAmn.has(u))).size;
      o['Suniyo Amount'] = sumCol(sunG, 'Amount');
      o['Suniyo Payments'] = uniqCount(sunG, 'UPIC No.');
      o['Suniyo New UPICs'] = new Set(sunG.map((r) => r['UPIC No.']).filter((u) => nUSun.has(u))).size;
      o['Scheme Only UPICs'] = new Set(grp.map((r) => r['UPIC No.']).filter((u) => schemeOnlyUpics.has(u))).size;

      const uniqVal = (key) => {
        const s = new Set(grp.map((r) => strVal(r[key])).filter(Boolean));
        return s.size === 1 ? [...s][0] : null;
      };
      const gvW = uniqVal('Ward'), gvPt = uniqVal('Property Type'), gvCat = uniqVal('Consolidated Category');

      for (const ny of ['22-23', '23-24', '24-25', '25-26']) {
        const src = issuedByYear[ny] || [];
        const noCol = `Notice No ${ny}`, catCol = `Notice Category ${ny}`;
        let sf = src;
        if (gvW) sf = sf.filter((x) => x.Ward === gvW);
        if (gvCat) sf = sf.filter((x) => x[catCol] === gvCat);
        if (gvPt) sf = sf.filter((x) => x['Property Type'] === gvPt);
        const issuedSet = new Set(sf.map((x) => x[noCol]).filter(Boolean));
        const issued = issuedSet.size;
        let recovered = 0;
        if (issuedSet.size) {
          const recSet = new Set();
          for (const r of grp) if (r.Amount > 0 && issuedSet.has(strVal(r[noCol]))) recSet.add(strVal(r[noCol]));
          recovered = recSet.size;
        }
        o[`Notices Issued ${ny}`] = issued;
        o[`Notices Recovered ${ny}`] = recovered;
      }
      return o;
    }

    function masterSummary(c1, c2) {
      const out = [];
      for (const [v1, g1] of [...groupMap(mRows, (r) => r[c1]).entries()].sort()) {
        for (const [v2, g2] of [...groupMap(g1, (r) => r[c2]).entries()].sort()) {
          out.push(calcM(g2, { [c1]: v1, [c2]: v2 }));
        }
        out.push(calcM(g1, { [c1]: `${v1} TOTAL`, [c2]: 'ALL' }));
      }
      out.push(calcM(mRows, { [c1]: 'GRAND TOTAL', [c2]: 'ALL' }));
      return { cols: out.length ? Object.keys(out[0]) : [], rows: out };
    }

    const wardPropertySummary = masterSummary('Ward', 'Property Type');
    const propTypeSummary = masterSummary('Property Type', 'Ward');
    const wardNoticeSummary = masterSummary('Ward', 'Consolidated Category');
    const noticeSummary = masterSummary('Consolidated Category', 'Ward');

    // Deep Analysis (DA_PT, DA_NT)
    function deepAnalysis(c1, c2, c3) {
      const out = [];
      for (const [v1, g1] of [...groupMap(mRows, (r) => r[c1]).entries()].sort()) {
        for (const [v2, g2] of [...groupMap(g1, (r) => r[c2]).entries()].sort()) {
          for (const [v3, g3] of [...groupMap(g2, (r) => r[c3]).entries()].sort()) {
            out.push(calcM(g3, { [c1]: v1, [c2]: v2, [c3]: v3 }));
          }
          out.push(calcM(g2, { [c1]: v1, [c2]: v2, [c3]: c2 === 'Consolidated Category' ? 'NTYPE TOTAL' : 'PTYPE TOTAL' }));
        }
        out.push(calcM(g1, { [c1]: v1, [c2]: 'WARD TOTAL', [c3]: 'ALL' }));
      }
      out.push(calcM(mRows, { [c1]: 'GRAND TOTAL', [c2]: 'ALL', [c3]: 'ALL' }));
      return { cols: out.length ? Object.keys(out[0]) : [], rows: out };
    }
    const daPt = deepAnalysis('Ward', 'Property Type', 'Consolidated Category');
    const daNt = deepAnalysis('Ward', 'Consolidated Category', 'Property Type');

    // Recovery Rate
    const recRateRows = [];
    for (const [k, grp] of groupMap(mRows, (r) => `${r.Ward}|${r['Consolidated Category']}|${r['Property Type']}`).entries()) {
      const [ward, cat, pt] = k.split('|');
      const res = calcM(grp, { Ward: ward, 'Notice Category': cat, 'Property Type': pt });
      let issued = 0, rec = 0;
      for (const ny of ['22-23', '23-24', '24-25', '25-26']) {
        issued += res[`Notices Issued ${ny}`] || 0;
        rec += res[`Notices Recovered ${ny}`] || 0;
      }
      const amt = sumCol(grp, 'Amount');
      recRateRows.push({
        Ward: ward, 'Notice Category': cat, 'Property Type': pt,
        Issued: issued, Recovered: rec,
        'Recovery %': issued > 0 ? round2((rec / issued) * 100) : 0,
        'Recovered Amount': amt,
        'Avg Amount per Recovered Notice': rec > 0 ? round2(amt / rec) : 0,
      });
    }
    const rRecoveryRate = {
      cols: ['Ward', 'Notice Category', 'Property Type', 'Issued', 'Recovered', 'Recovery %', 'Recovered Amount', 'Avg Amount per Recovered Notice'],
      rows: recRateRows,
    };

    // Scheme Impact
    const schemeRows = [];
    for (const [k, grp] of groupMap(mRows, (r) => `${r.Ward}|${r['Property Type']}`).entries()) {
      const [ward, pt] = k.split('|');
      const tot = sumCol(grp, 'Amount');
      const metrics = (g, newSet) => {
        const amt = sumCol(g, 'Amount');
        const up = uniqCount(g, 'UPIC No.');
        const pct = tot > 0 ? round2((amt / tot) * 100) : 0;
        const nu = newSet ? new Set(g.map((r) => r['UPIC No.']).filter((u) => newSet.has(u))).size : 0;
        return [up, amt, pct, nu];
      };
      const [su, sa, sp, snu] = metrics(grp.filter((r) => r.Source === 'Amnesty'), nUAmn);
      const [yu, ya, yp, ynu] = metrics(grp.filter((r) => r.Source === 'Suniyo'), nUSun);
      const [ru, ra, rp, rnu] = metrics(grp.filter((r) => r.Source !== 'Amnesty' && r.Source !== 'Suniyo'), null);
      schemeRows.push({
        Ward: ward, 'Property Type': pt,
        'Samriddhi UPICs': su, 'Samriddhi Amount': sa, 'Samriddhi % of Total': sp, 'Samriddhi New UPICs': snu,
        'Suniyo UPICs': yu, 'Suniyo Amount': ya, 'Suniyo % of Total': yp, 'Suniyo New UPICs': ynu,
        'Regular UPICs': ru, 'Regular Amount': ra, 'Regular % of Total': rp, 'Regular New UPICs': rnu,
      });
    }
    const rSchemeImpact = {
      cols: ['Ward', 'Property Type', 'Samriddhi UPICs', 'Samriddhi Amount', 'Samriddhi % of Total', 'Samriddhi New UPICs',
        'Suniyo UPICs', 'Suniyo Amount', 'Suniyo % of Total', 'Suniyo New UPICs',
        'Regular UPICs', 'Regular Amount', 'Regular % of Total', 'Regular New UPICs'],
      rows: schemeRows,
    };

    // Non-Filer Aging
    const upicLastPaid = new Map();
    histYrs.forEach((y) => { if (taxByYear[y]) taxByYear[y].rows.forEach((r) => upicLastPaid.set(r['UPIC No.'], y)); });
    const nfCombined = filterBySet([tableNf, tableCnf], new Set([...nfUpics, ...cnfUpics]));
    const agingMap = new Map();
    for (const r of nfCombined.rows) {
      const lfy = upicLastPaid.get(r['UPIC No.']) || 'Unknown';
      if (!agingMap.has(lfy)) agingMap.set(lfy, { upics: new Set(), amt: 0 });
      const e = agingMap.get(lfy);
      e.upics.add(r['UPIC No.']);
      e.amt += extractRowAmount(r);
    }
    const agingRows = [...agingMap.entries()].map(([lfy, e]) => {
      const age = lfy === 'Unknown' ? 999 : 25 - parseInt(lfy.split('-')[0], 10);
      return { 'Last FY Paid': lfy, 'UPIC Count': e.upics.size, 'Last Recorded Amount': round2(e.amt), 'Years Since Last Payment': age };
    }).sort((a, b) => (b['Years Since Last Payment'] === 999 ? -1 : b['Years Since Last Payment']) - (a['Years Since Last Payment'] === 999 ? -1 : a['Years Since Last Payment']));
    const rNonFilerAging = { cols: ['Last FY Paid', 'UPIC Count', 'Last Recorded Amount', 'Years Since Last Payment'], rows: agingRows };

    // PT Trend & Ward Trend
    const buildTrend = (groupCol, withTotal) => {
      const rows = [];
      for (const [val, grp] of [...groupMap(mRows, (r) => r[groupCol]).entries()].sort()) {
        const o = { [groupCol]: val };
        for (const y of yFiles) {
          const yg = grp.filter((r) => r.Source.includes(y));
          o[`${y} Amount`] = sumCol(yg, 'Amount');
          o[`${y} UPIC Count`] = uniqCount(yg, 'UPIC No.');
        }
        rows.push(o);
      }
      if (withTotal && rows.length) {
        const gt = { [groupCol]: 'GRAND TOTAL' };
        for (const y of yFiles) {
          gt[`${y} Amount`] = round2(rows.reduce((s, r) => s + r[`${y} Amount`], 0));
          gt[`${y} UPIC Count`] = rows.reduce((s, r) => s + r[`${y} UPIC Count`], 0);
        }
        rows.push(gt);
      }
      const cols = [groupCol];
      yFiles.forEach((y) => cols.push(`${y} Amount`, `${y} UPIC Count`));
      return { cols, rows };
    };
    const rPtTrend = buildTrend('Property Type', false);
    const rWardTrend = buildTrend('Ward', true);

    // Ward Notice Trend
    const wntWards = new Set();
    const wntCounts = new Map();
    const ny4 = ['22-23', '23-24', '24-25', '25-26'];
    for (const ny of ny4) {
      for (const [w, g] of groupMap(issuedByYear[ny] || [], (r) => r.Ward).entries()) {
        wntWards.add(w);
        wntCounts.set(`${w}|${ny}`, uniqCount(g, `Notice No ${ny}`));
      }
    }
    const wntRows = [...wntWards].sort().map((w) => {
      const o = { Ward: w };
      let tot = 0;
      for (const ny of ny4) { const c = wntCounts.get(`${w}|${ny}`) || 0; o[`Notices ${ny}`] = c; tot += c; }
      o['Total Notices'] = tot;
      return o;
    });
    if (wntRows.length) {
      const gt = { Ward: 'GRAND TOTAL' };
      ny4.forEach((ny) => { gt[`Notices ${ny}`] = wntRows.reduce((s, r) => s + r[`Notices ${ny}`], 0); });
      gt['Total Notices'] = wntRows.reduce((s, r) => s + r['Total Notices'], 0);
      wntRows.push(gt);
    }
    const rWardNoticeTrend = { cols: ['Ward'].concat(ny4.map((y) => `Notices ${y}`), ['Total Notices']), rows: wntRows };

    // Cumulative Filers
    const cumSeen = new Set(), cumRows = [];
    yFiles.forEach((y, idx) => {
      const t = taxByYear[y];
      const cur = new Set(t ? t.rows.map((r) => r['UPIC No.']) : []);
      const newU = [...cur].filter((u) => !cumSeen.has(u)).length;
      cur.forEach((u) => cumSeen.add(u));
      const prev = idx > 0 ? cumRows[idx - 1] : null;
      const cumG = prev && prev['Cumulative Unique UPICs'] > 0 ? round2(((cumSeen.size - prev['Cumulative Unique UPICs']) / prev['Cumulative Unique UPICs']) * 100) : 0;
      const actG = prev && prev['Active Filers'] > 0 ? round2(((cur.size - prev['Active Filers']) / prev['Active Filers']) * 100) : 0;
      cumRows.push({
        'Financial Year': y, 'Active Filers': cur.size, 'New UPICs': newU,
        'Cumulative Unique UPICs': cumSeen.size, 'Cumulative Growth %': cumG, 'Active Filers YoY %': actG,
      });
    });
    const rCumulativeFilers = {
      cols: ['Financial Year', 'Active Filers', 'New UPICs', 'Cumulative Unique UPICs', 'Cumulative Growth %', 'Active Filers YoY %'],
      rows: cumRows,
    };

    // NF vs CNF Compare
    const nfNorm = normalizeTable(tableNf), cnfNorm = normalizeTable(tableCnf);
    const nfSunNorm = normalizeTable(tableNfSun), cnfSunNorm = normalizeTable(tableCnfSun);
    const aggWard = (tbl) => {
      const m = new Map();
      for (const [w, g] of groupMap(tbl.rows, (r) => r.Ward).entries()) m.set(w, { count: uniqCount(g, 'UPIC No.'), amount: sumCol(g, 'Amount') });
      return m;
    };
    const aNf = aggWard(nfNorm), aCnf = aggWard(cnfNorm), aNfS = aggWard(nfSunNorm), aCnfS = aggWard(cnfSunNorm);
    const countWithNotice = (tbl) => {
      const m = new Map();
      for (const [w, g] of groupMap(tbl.rows, (r) => r.Ward).entries()) {
        const up = new Set(g.map((r) => r['UPIC No.']).filter((u) => {
          const nm = noticeMasterMap.get(u);
          return nm && nm['Consolidated Category'] && nm['Consolidated Category'] !== 'No Notice';
        }));
        m.set(w, up.size);
      }
      return m;
    };
    const nNf = countWithNotice(nfNorm), nCnf = countWithNotice(cnfNorm);
    const cmpWards = [...new Set([...aNf.keys(), ...aCnf.keys(), ...aNfS.keys(), ...aCnfS.keys()])].sort();
    const cmpRows = cmpWards.map((w) => {
      const nf = aNf.get(w) || { count: 0, amount: 0 }, cnf = aCnf.get(w) || { count: 0, amount: 0 };
      const nfs = aNfS.get(w) || { count: 0, amount: 0 }, cnfs = aCnfS.get(w) || { count: 0, amount: 0 };
      return {
        Ward: w,
        'NF Count': nf.count, 'NF Last Paid Amount': nf.amount, 'NF with Notice': nNf.get(w) || 0,
        'NF via Suniyo Count': nfs.count, 'NF via Suniyo Amount': nfs.amount, 'NF Suniyo Recovery %': nf.count > 0 ? round2((nfs.count / nf.count) * 100) : 0,
        'CNF Count': cnf.count, 'CNF Last Paid Amount': cnf.amount, 'CNF with Notice': nCnf.get(w) || 0,
        'CNF via Suniyo Count': cnfs.count, 'CNF via Suniyo Amount': cnfs.amount, 'CNF Suniyo Recovery %': cnf.count > 0 ? round2((cnfs.count / cnf.count) * 100) : 0,
      };
    });
    if (cmpRows.length) {
      const gt = { Ward: 'GRAND TOTAL' };
      ['NF Count', 'NF Last Paid Amount', 'NF with Notice', 'NF via Suniyo Count', 'NF via Suniyo Amount',
        'CNF Count', 'CNF Last Paid Amount', 'CNF with Notice', 'CNF via Suniyo Count', 'CNF via Suniyo Amount'].forEach((c) => {
        gt[c] = round2(cmpRows.reduce((s, r) => s + r[c], 0));
      });
      gt['NF Suniyo Recovery %'] = gt['NF Count'] > 0 ? round2((gt['NF via Suniyo Count'] / gt['NF Count']) * 100) : 0;
      gt['CNF Suniyo Recovery %'] = gt['CNF Count'] > 0 ? round2((gt['CNF via Suniyo Count'] / gt['CNF Count']) * 100) : 0;
      cmpRows.push(gt);
    }
    const rNfCnfCompare = {
      cols: ['Ward', 'NF Count', 'NF Last Paid Amount', 'NF with Notice', 'NF via Suniyo Count', 'NF via Suniyo Amount', 'NF Suniyo Recovery %',
        'CNF Count', 'CNF Last Paid Amount', 'CNF with Notice', 'CNF via Suniyo Count', 'CNF via Suniyo Amount', 'CNF Suniyo Recovery %'],
      rows: cmpRows,
    };

    // Monthly Notice & Monthly Tax
    const noticeUnion = Object.values(noticeFullByYear).flatMap((t) => t.rows);
    const mnRec = buildMonthlyNoticeRecovery(noticeUnion, mRows);
    const rMonthly2526 = buildMonthlyTax(taxByYear['25-26']);
    const rMonthlySuniyo = buildMonthlyTax(suniyoTbl);
    const rMonthlyTax = buildMonthlyTaxSumTables(rMonthly2526, rMonthlySuniyo);

    // Notice PT Matrix (R_Notice_PT_Matrix)
    const ptCatIssued = new Map(), ptCatRec = new Map(), allPts = new Set(), allCats = new Set();
    for (const ny of ny4) {
      for (const r of issuedByYear[ny] || []) {
        const pt = r['Property Type'] || 'Unknown', cat = r[`Notice Category ${ny}`] || 'Unknown', no = r[`Notice No ${ny}`];
        if (!no) continue;
        allPts.add(pt); allCats.add(cat);
        const k = `${pt}|${cat}|${ny}`;
        if (!ptCatIssued.has(k)) ptCatIssued.set(k, new Set());
        ptCatIssued.get(k).add(no);
      }
      const noCol = `Notice No ${ny}`;
      for (const r of mRows) {
        if (r.Amount > 0 && strVal(r[noCol])) {
          const pt = r['Property Type'], cat = normalizeNoticeCategory(r['Consolidated Category']);
          allPts.add(pt); allCats.add(cat);
          const k = `${pt}|${cat}|${ny}`;
          if (!ptCatRec.has(k)) ptCatRec.set(k, new Set());
          ptCatRec.get(k).add(strVal(r[noCol]));
        }
      }
    }
    const nptRows = [];
    for (const pt of [...allPts].sort()) {
      for (const cat of [...allCats].sort()) {
        const o = { 'Property Type': pt, 'Notice Category': cat };
        let totI = 0, totR = 0;
        for (const ny of ny4) {
          const iss = (ptCatIssued.get(`${pt}|${cat}|${ny}`) || new Set()).size;
          const rec = (ptCatRec.get(`${pt}|${cat}|${ny}`) || new Set()).size;
          o[`${ny} Issued`] = iss; o[`${ny} Recovered`] = rec;
          o[`${ny} Recovery %`] = iss > 0 ? round2((rec / iss) * 100) : 0;
          totI += iss; totR += rec;
        }
        o['Total Issued'] = totI; o['Total Recovered'] = totR;
        o['Overall Recovery %'] = totI > 0 ? round2((totR / totI) * 100) : 0;
        if (totI > 0) nptRows.push(o);
      }
    }
    if (nptRows.length) {
      const gt = { 'Property Type': 'GRAND TOTAL', 'Notice Category': 'ALL' };
      for (const ny of ny4) {
        gt[`${ny} Issued`] = nptRows.reduce((s, r) => s + r[`${ny} Issued`], 0);
        gt[`${ny} Recovered`] = nptRows.reduce((s, r) => s + r[`${ny} Recovered`], 0);
        gt[`${ny} Recovery %`] = gt[`${ny} Issued`] > 0 ? round2((gt[`${ny} Recovered`] / gt[`${ny} Issued`]) * 100) : 0;
      }
      gt['Total Issued'] = nptRows.reduce((s, r) => s + r['Total Issued'], 0);
      gt['Total Recovered'] = nptRows.reduce((s, r) => s + r['Total Recovered'], 0);
      gt['Overall Recovery %'] = gt['Total Issued'] > 0 ? round2((gt['Total Recovered'] / gt['Total Issued']) * 100) : 0;
      nptRows.push(gt);
    }
    const rNoticePtMatrix = {
      cols: ['Property Type', 'Notice Category'].concat(ny4.flatMap((ny) => [`${ny} Issued`, `${ny} Recovered`, `${ny} Recovery %`]), ['Total Issued', 'Total Recovered', 'Overall Recovery %']),
      rows: nptRows,
    };

    // NF Notice Breakdown (R_NF_Notice_Breakdown)
    const nfBdAll = [];
    const pushBd = (tbl, lbl) => {
      for (const r of tbl.rows) {
        const nm = noticeMasterMap.get(r['UPIC No.']);
        const cat = normalizeNoticeCategory(nm ? nm['Consolidated Category'] : 'No Notice') || 'No Notice';
        nfBdAll.push({ Type: lbl, Ward: r.Ward, 'Notice Category': cat, 'UPIC No.': r['UPIC No.'], Amount: r.Amount });
      }
    };
    pushBd(nfNorm, 'NF'); pushBd(cnfNorm, 'CNF');
    const nfBdRows = [];
    for (const [k, g] of [...groupMap(nfBdAll, (r) => `${r.Type}|${r.Ward}|${r['Notice Category']}`).entries()].sort()) {
      const [tp, w, cat] = k.split('|');
      nfBdRows.push({ Type: tp, Ward: w, 'Notice Category': cat, 'UPIC Count': uniqCount(g, 'UPIC No.'), 'Last Paid Amount': sumCol(g, 'Amount') });
    }
    if (nfBdRows.length) {
      const subs = [];
      for (const [k, g] of groupMap(nfBdRows, (r) => `${r.Type}|${r.Ward}`).entries()) {
        const [tp, w] = k.split('|');
        subs.push({ Type: tp, Ward: `${w} TOTAL`, 'Notice Category': 'ALL', 'UPIC Count': g.reduce((s, x) => s + x['UPIC Count'], 0), 'Last Paid Amount': round2(g.reduce((s, x) => s + x['Last Paid Amount'], 0)) });
      }
      nfBdRows.push(...subs, { Type: 'ALL', Ward: 'GRAND TOTAL', 'Notice Category': 'ALL', 'UPIC Count': nfBdRows.reduce((s, x) => s + x['UPIC Count'], 0), 'Last Paid Amount': round2(nfBdRows.reduce((s, x) => s + x['Last Paid Amount'], 0)) });
    }
    const rNfNoticeBreakdown = { cols: ['Type', 'Ward', 'Notice Category', 'UPIC Count', 'Last Paid Amount'], rows: nfBdRows };

    // Achievement vs Targets (with YoY deltas, Avg Progress %, Best/Worst Year)
    let rAchievement = { cols: ['Ward', 'Total Target', 'Total Achieved', 'Overall Progress %'], rows: [] };
    if (inputs.targetsAoa || Object.keys(taxByYear).length) {
      const tTbl = inputs.targetsAoa ? AC.tableFromAoa(inputs.targetsAoa, 0) : { cols: [], rows: [] };
      const wardCol = tTbl.cols.find((c) => c.trim().toLowerCase() === 'ward') || tTbl.cols.find((c) => /ward/i.test(c));
      const allAchWards = new Set();
      yFiles.forEach((y) => { if (taxByYear[y]) normalizeTable(taxByYear[y]).rows.forEach((r) => allAchWards.add(r.Ward)); });
      if (wardCol) tTbl.rows.forEach((r) => allAchWards.add(normWard(r[wardCol])));
      const achCols = ['Ward'];
      yFiles.forEach((y) => achCols.push(`Target ${y}`, `Achieved ${y}`, `Progress % ${y}`, `Gap ${y}`));
      for (let i = 1; i < yFiles.length; i++) achCols.push(`Target Δ ${yFiles[i]}`, `Achieved Δ ${yFiles[i]}`);
      achCols.push('Total Target', 'Total Achieved', 'Overall Progress %', 'Avg Progress %', 'Best Year', 'Best Year Progress %', 'Worst Year', 'Worst Year Progress %');

      const achRows = [...allAchWards].sort().map((w) => {
        const o = { Ward: w };
        const tVals = [], aVals = [], pVals = [];
        for (const y of yFiles) {
          const tgtKey = tTbl.cols.find((c) => /target/i.test(c) && c.includes(y));
          let tgt = 0;
          if (tgtKey && wardCol) tgt = tTbl.rows.filter((r) => normWard(r[wardCol]) === w).reduce((s, r) => s + numVal(String(r[tgtKey]).replace(/[^0-9.\-]/g, '')), 0);
          const yrNorm = taxByYear[y] ? normalizeTable(taxByYear[y]).rows.filter((r) => r.Ward === w) : [];
          const ach = sumCol(yrNorm, 'Amount');
          const pct = tgt > 0 ? round2((ach / tgt) * 100) : 0;
          o[`Target ${y}`] = round2(tgt); o[`Achieved ${y}`] = ach;
          o[`Progress % ${y}`] = pct; o[`Gap ${y}`] = round2(tgt - ach);
          tVals.push(tgt); aVals.push(ach); pVals.push(pct);
        }
        for (let i = 1; i < yFiles.length; i++) {
          o[`Target Δ ${yFiles[i]}`] = round2(tVals[i] - tVals[i - 1]);
          o[`Achieved Δ ${yFiles[i]}`] = round2(aVals[i] - aVals[i - 1]);
        }
        const tt = tVals.reduce((s, x) => s + x, 0), ta = aVals.reduce((s, x) => s + x, 0);
        const bestIdx = pVals.reduce((bi, v, idx) => (v > pVals[bi] ? idx : bi), 0);
        const worstIdx = pVals.reduce((wi, v, idx) => (v < pVals[wi] ? idx : wi), 0);
        o['Total Target'] = round2(tt); o['Total Achieved'] = round2(ta);
        o['Overall Progress %'] = tt > 0 ? round2((ta / tt) * 100) : 0;
        o['Avg Progress %'] = pVals.length ? round2(pVals.reduce((s, x) => s + x, 0) / pVals.length) : 0;
        o['Best Year'] = yFiles[bestIdx]; o['Best Year Progress %'] = pVals[bestIdx];
        o['Worst Year'] = yFiles[worstIdx]; o['Worst Year Progress %'] = pVals[worstIdx];
        return o;
      });
      rAchievement = { cols: achCols, rows: achRows };
    }

    // Optional GTL Reports (R_GTL_AT, R_GTL_LEFT, GTL_AT, GTL_LEFT)
    let gtlSheets = [];
    if (inputs.gtlAoa && inputs.gtlAoa.length) {
      const gSrc = AC.tableFromAoa(inputs.gtlAoa, 0);
      if (gSrc.cols.includes('UPIC No.')) {
        const gRows = gSrc.rows.map((r) => Object.assign({}, r, { 'UPIC No.': strVal(r['UPIC No.']).toUpperCase(), Ward: normWard(r.Ward) }));
        const mByUpic = groupMap(mRows, (r) => r['UPIC No.']);
        const gtlAtRows = [], gtlLeftRows = [];
        for (const gr of gRows) {
          const hits = mByUpic.get(gr['UPIC No.']);
          if (hits && hits.length) hits.forEach((mr) => gtlAtRows.push(Object.assign({}, gr, mr)));
          else gtlLeftRows.push(gr);
        }
        const allGtlWards = [...new Set(gRows.map((r) => r.Ward))].sort();
        const rGtlAtRows = [], rGtlLeftRows = [];
        const gtlCols = ['Ward', 'GTL Data', 'Action Taken', 'Remaining', '123D', '123AB', '175'].concat(yFiles.flatMap((y) => [`${y} Count`, `${y} Amount`]));
        for (const w of allGtlWards) {
          const sw = gRows.filter((r) => r.Ward === w), atw = gtlAtRows.filter((r) => r.Ward === w), lw = gtlLeftRows.filter((r) => r.Ward === w);
          const cntNotice = (arr, col) => arr.filter((r) => strVal(r[col]) !== '').length;
          const oAt = { Ward: w, 'GTL Data': uniqCount(sw, 'UPIC No.'), 'Action Taken': uniqCount(atw, 'UPIC No.'), Remaining: uniqCount(lw, 'UPIC No.'), '123D': cntNotice(atw, '123D'), '123AB': cntNotice(atw, '123AB'), '175': cntNotice(atw, '175') };
          const oLeft = { Ward: w, 'GTL Data': oAt['GTL Data'], 'Action Taken': 0, Remaining: oAt.Remaining, '123D': 0, '123AB': 0, '175': 0 };
          for (const y of yFiles) {
            const sub = atw.filter((r) => strVal(r.Source).includes(y));
            oAt[`${y} Count`] = uniqCount(sub, 'UPIC No.'); oAt[`${y} Amount`] = sumCol(sub, 'Amount');
            oLeft[`${y} Count`] = 0; oLeft[`${y} Amount`] = 0;
          }
          rGtlAtRows.push(oAt); rGtlLeftRows.push(oLeft);
        }
        gtlSheets = [
          { name: 'R_GTL_AT', table: { cols: gtlCols, rows: rGtlAtRows } },
          { name: 'R_GTL_LEFT', table: { cols: gtlCols, rows: rGtlLeftRows } },
          { name: 'GTL_AT', table: { cols: gtlAtRows.length ? Object.keys(gtlAtRows[0]) : gSrc.cols, rows: gtlAtRows } },
          { name: 'GTL_LEFT', table: { cols: gSrc.cols, rows: gtlLeftRows } },
        ];
      }
    }

    // Grouped NF/Scheme reports
    const rSuniyoNotice = generateGroupedReport(normalizeTable(tableSunNotice).rows.map((r, i) => Object.assign({}, r, tableSunNotice.rows[i])), ['Ward', 'Consolidated Category', 'Property Type']);
    const rNf2526 = generateGroupedReport(nfNorm.rows, ['Ward', 'Property Type']);
    const rNfSuniyo = generateGroupedReport(nfSunNorm.rows, ['Ward', 'Property Type']);
    const rCnf2526 = generateGroupedReport(cnfNorm.rows, ['Ward', 'Property Type']);
    const rCnfSuniyo = generateGroupedReport(cnfSunNorm.rows, ['Ward', 'Property Type']);
    const rSuniyoOnly = generateGroupedReport(normalizeTable(tableSunOnly).rows, ['Ward', 'Property Type']);
    const rSchemesOnly = generateGroupedReport(normalizeTable(tableSchemesOnly).rows, ['Ward', 'Property Type']);
    const rNewUpics = generateGroupedReport(normalizeTable(tableNewUpics).rows, ['Ward', 'Property Type']);

    const explanationRows = [
      { Sheet: 'WardProperty_Summary', Desc: 'Ward × Property Type recovery, unique UPICs, FY amounts, new UPICs, Samriddhi/Suniyo metrics' },
      { Sheet: 'PropType_Summary', Desc: 'Property Type × Ward recovery summary' },
      { Sheet: 'WardNotice_Summary', Desc: 'Ward × Notice Category payments and notice issued/recovered counts' },
      { Sheet: 'Notice_Summary', Desc: 'Notice Category × Ward summary' },
      { Sheet: 'DA_PT', Desc: 'Deep Analysis: Ward > Property Type > Notice Category' },
      { Sheet: 'DA_NT', Desc: 'Deep Analysis: Ward > Notice Category > Property Type' },
      { Sheet: 'R_MonthlyNotice', Desc: 'Monthly notice issued and recovery count/amount' },
      { Sheet: 'R_Recovery_Rate', Desc: 'Notice recovery rate by Ward / Category / Property Type' },
      { Sheet: 'R_Scheme_Impact', Desc: 'Samriddhi vs Suniyo vs Regular tax impact' },
      { Sheet: 'R_NonFiler_Aging', Desc: 'Non-filers grouped by last FY paid' },
      { Sheet: 'R_PT_Trend', Desc: 'Year-wise collection by Property Type' },
      { Sheet: 'R_Ward_Trend', Desc: 'Year-wise collection by Ward' },
      { Sheet: 'R_Ward_Notice_Trend', Desc: 'Ward-wise notices issued per FY' },
      { Sheet: 'R_NF_CNF_Compare', Desc: 'Ward-wise Non-Filer vs Complete Non-Filer comparison' },
      { Sheet: 'R_Notice_PT_Matrix', Desc: 'Property Type × Notice Category issued, recovered & recovery % matrix' },
      { Sheet: 'R_NF_Notice_Breakdown', Desc: 'NF & CNF breakdown by Ward × Notice Category' },
      { Sheet: 'R_Cumulative_Filers', Desc: 'Year-by-year active and cumulative UPIC growth' },
      { Sheet: 'R_Achievement', Desc: 'Ward-wise target vs achieved collection, YoY deltas, Best/Worst year' },
      { Sheet: 'R_Monthly25-26', Desc: 'Monthly recovery from regular 25-26 tax file' },
      { Sheet: 'R_MonthlySuniyo', Desc: 'Monthly recovery from Suniyo scheme' },
      { Sheet: 'R_MonthlyTax', Desc: 'Combined monthly recovery (regular + Suniyo)' },
    ];

    const sheets = [
      { name: 'Explanation', table: { cols: ['Sheet', 'Desc'], rows: explanationRows } },
      { name: 'WardProperty_Summary', table: wardPropertySummary },
      { name: 'PropType_Summary', table: propTypeSummary },
      { name: 'WardNotice_Summary', table: wardNoticeSummary },
      { name: 'Notice_Summary', table: noticeSummary },
      { name: 'DA_PT', table: daPt },
      { name: 'DA_NT', table: daNt },
      ...gtlSheets,
      { name: 'R_MonthlyNotice', table: mnRec.summary },
      { name: 'MonthlyNotice', table: mnRec.detail },
      { name: 'R_Recovery_Rate', table: rRecoveryRate },
      { name: 'R_Scheme_Impact', table: rSchemeImpact },
      { name: 'R_NonFiler_Aging', table: rNonFilerAging },
      { name: 'R_PT_Trend', table: rPtTrend },
      { name: 'R_Ward_Trend', table: rWardTrend },
      { name: 'R_Ward_Notice_Trend', table: rWardNoticeTrend },
      { name: 'R_NF_CNF_Compare', table: rNfCnfCompare },
      { name: 'R_Notice_PT_Matrix', table: rNoticePtMatrix },
      { name: 'R_NF_Notice_Breakdown', table: rNfNoticeBreakdown },
      { name: 'R_Cumulative_Filers', table: rCumulativeFilers },
      { name: 'R_Achievement', table: rAchievement },
      { name: 'R_Monthly25-26', table: rMonthly2526 },
      { name: 'R_MonthlySuniyo', table: rMonthlySuniyo },
      { name: 'R_MonthlyTax', table: rMonthlyTax },
      { name: 'R_Suniyo_Notice', table: rSuniyoNotice },
      { name: 'Suniyo_Notice', table: tableSunNotice },
      { name: 'R_NF_25-26', table: rNf2526 },
      { name: 'NF_25-26', table: tableNf },
      { name: 'R_NF25_Suniyo', table: rNfSuniyo },
      { name: 'NF_25-26_F_Suniyo', table: tableNfSun },
      { name: 'R_CNF_25-26', table: rCnf2526 },
      { name: 'CNF_25-26', table: tableCnf },
      { name: 'R_CNF25_Suniyo', table: rCnfSuniyo },
      { name: 'CNF_25-26_F_Suniyo', table: tableCnfSun },
      { name: 'R_Suniyo_Only', table: rSuniyoOnly },
      { name: 'Suniyo_Only', table: tableSunOnly },
      { name: 'R_Schemes_Only', table: rSchemesOnly },
      { name: 'Schemes_Only', table: tableSchemesOnly },
      { name: 'R_New_UPICs', table: rNewUpics },
      { name: 'New_UPICs_25-26', table: tableNewUpics },
      { name: 'Samriddhi_Only', table: tableAmnOnly },
    ].filter((s) => s.table && s.table.cols && s.table.cols.length);

    const kpis = {
      totalAmount: sumCol(mRows, 'Amount'),
      uniqueUpics: uniqCount(mRows, 'UPIC No.'),
      totalPayments: mRows.length,
      nonFilers2526: nfUpics.size,
      completeNonFilers: cnfUpics.size,
      newUpics2526: newUpics2526.size,
      sheetsCount: sheets.length,
    };

    return { sheets, kpis };
  }

  // =========================================================================
  // B5: Daily Comparative Report & Daily Suniyo Report (report.py L1851-2309)
  // =========================================================================
  function countNoticesForDaily(noticeAoa, fyShort, opts) {
    opts = opts || {};
    const t = AC.readFyFile(noticeAoa, fyShort);
    const catCol = t.cols.find((c) => /notice category/i.test(c));
    const noCol = t.cols.find((c) => c.trim().toLowerCase() === 'notice no');
    const dateCol = t.cols.find((c) => c.trim().toLowerCase() === 'issue date');
    const k = AT.getNowKolkata();
    const yest = new Date(k.getTime() - 86400000);
    const yesterdayDot = `${String(yest.getDate()).padStart(2, '0')}.${String(yest.getMonth() + 1).padStart(2, '0')}.${yest.getFullYear()}`;
    const counts = { '175': 0, '123A&B': 0, '123D': 0 };
    if (!catCol) return { counts, yesterdayDot };
    const yestKey = yest.getFullYear() * 10000 + (yest.getMonth() + 1) * 100 + yest.getDate();
    const fyStartYear = fyShort ? AT.fyValuesFor(fyShort).startYear : AT.getCurrentFy()[0];
    const startDt = opts.startDate ? parseFlexibleDate(opts.startDate) : new AC.PyDate(fyStartYear, 4, 1);
    const startKey = startDt ? startDt.key() : 0;

    let rows = t.rows;
    if (dateCol) {
      rows = rows.filter((r) => {
        const dt = parseFlexibleDate(r[dateCol]);
        if (!dt) return false;
        const dk = dt.key();
        return opts.increment ? dk === yestKey : (dk >= startKey && dk <= yestKey);
      });
    } else if (opts.increment) {
      rows = [];
    }

    const byCat = { '175': new Set(), '123A&B': new Set(), '123D': new Set() };
    const rawCnt = { '175': 0, '123A&B': 0, '123D': 0 };
    for (const r of rows) {
      const norm = normalizeNoticeCategory(r[catCol]);
      const bucket = norm === '123D' ? '123D' : norm === '123AB' ? '123A&B' : norm === '175' ? '175' : null;
      if (!bucket) continue;
      const no = noCol ? strVal(r[noCol]) : '';
      if (no) byCat[bucket].add(no);
      else rawCnt[bucket]++;
    }
    ['175', '123A&B', '123D'].forEach((b) => { counts[b] = byCat[b].size || rawCnt[b]; });
    return {
      counts,
      yesterdayDot: `${String(yest.getDate()).padStart(2, '0')}.${String(yest.getMonth() + 1).padStart(2, '0')}.${yest.getFullYear()}`,
    };
  }

  async function updateDailyComparativeWorkbook(ExcelJS, templateBuf, taxAoa, noticeAoa, opts) {
    opts = opts || {};
    const fyShort = opts.fyShort || AT.getFyShortLabel();
    let taxAmountCr = 0, totalTaxpayers = 0;
    if (taxAoa && taxAoa.length) {
      const dfTax = AC.processTaxFile(taxAoa, 'csv', 'csv', []);
      const taxCol = dfTax.cols.find((c) => /tax received/i.test(c));
      if (taxCol) {
        const totRs = dfTax.rows.reduce((s, r) => s + numVal(r[taxCol]), 0);
        taxAmountCr = round2(totRs / 1e7);
      }
      totalTaxpayers = dfTax.rows.length;
    }
    const { counts, yesterdayDot } = noticeAoa
      ? countNoticesForDaily(noticeAoa, fyShort, opts)
      : { counts: { '175': 0, '123A&B': 0, '123D': 0 }, yesterdayDot: AT.todayDmyKolkata().replace(/-/g, '.') };

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(templateBuf);
    const intVal = (c) => (typeof c.value === 'number' ? Math.trunc(c.value) : (parseInt(c.value, 10) || 0));

    const ws1 = wb.getWorksheet('Table 1') || wb.worksheets[0];
    if (ws1) {
      ws1.getCell('A1').value = String(ws1.getCell('A1').value || '').replace(/upto\s+\d{1,2}[.\-/]\d{1,2}[.\-/]\d{4}/i, `upto ${yesterdayDot}`);
      ws1.getCell('B6').value = taxAmountCr;
      ws1.getCell('C6').value = totalTaxpayers;
      ws1.getCell('C14').value = opts.increment ? intVal(ws1.getCell('C14')) + counts['175'] : counts['175'];
      ws1.getCell('D14').value = opts.increment ? intVal(ws1.getCell('D14')) + counts['123A&B'] : counts['123A&B'];
      ws1.getCell('E14').value = opts.increment ? intVal(ws1.getCell('E14')) + counts['123D'] : counts['123D'];
    }
    const ws2 = wb.getWorksheet('Notices');
    if (ws2) {
      ws2.getCell('C11').value = opts.increment ? intVal(ws2.getCell('C11')) + counts['175'] : counts['175'];
      ws2.getCell('D11').value = opts.increment ? intVal(ws2.getCell('D11')) + counts['123A&B'] : counts['123A&B'];
      ws2.getCell('E11').value = opts.increment ? intVal(ws2.getCell('E11')) + counts['123D'] : counts['123D'];
    }
    const outBuf = await wb.xlsx.writeBuffer();
    return {
      buffer: outBuf,
      filename: `Comparative clz upto ${yesterdayDot}.xlsx`,
      summary: { taxAmountCr, totalTaxpayers, counts, yesterdayDot },
    };
  }

  async function updateDailySuniyoWorkbook(ExcelJS, templateBuf, noticeAoa, opts) {
    opts = opts || {};
    const fyShort = opts.fyShort || AT.getFyShortLabel();
    const { counts, yesterdayDot } = noticeAoa
      ? countNoticesForDaily(noticeAoa, fyShort, Object.assign({ startDate: '31-05-2025' }, opts))
      : { counts: { '175': 0, '123A&B': 0, '123D': 0 }, yesterdayDot: AT.todayDmyKolkata().replace(/-/g, '.') };

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(templateBuf);
    const ws = wb.getWorksheet('Sheet1') || wb.worksheets[0];
    const intVal = (c) => (typeof c.value === 'number' ? Math.trunc(c.value) : (parseInt(c.value, 10) || 0));
    if (ws) {
      ws.getCell('A1').value = String(ws.getCell('A1').value || '').replace(/upto\s+\d{1,2}[.\-/]\d{1,2}[.\-/]\d{4}/i, `upto ${yesterdayDot}`);
      ws.getCell('D4').value = opts.increment ? intVal(ws.getCell('D4')) + counts['175'] : counts['175'];
      ws.getCell('E4').value = opts.increment ? intVal(ws.getCell('E4')) + counts['123A&B'] : counts['123A&B'];
      ws.getCell('F4').value = opts.increment ? intVal(ws.getCell('F4')) + counts['123D'] : counts['123D'];
    }
    const outBuf = await wb.xlsx.writeBuffer();
    return {
      buffer: outBuf,
      filename: `advisory Of Civil Line Zone upto ${yesterdayDot}.xlsx`,
      summary: { counts, yesterdayDot },
    };
  }

  const api = {
    PROPERTY_TYPE_MAPPING, mapPropertyType, normalizeNoticeCategory,
    buildMonthlyTax, buildMonthlyTaxSumTables, buildMonthlyNotice, buildMonthlyNoticeRecovery,
    generateGroupedReport, generateReport,
    updateDailyComparativeWorkbook, updateDailySuniyoWorkbook,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ReportsCore = api;
})(typeof self !== 'undefined' ? self : this);
