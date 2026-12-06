/*
 * atr-tools.js — Pure JS ports of ATR analysis, filtering, HQ/Non-Filer, cleanup,
 * validation, and FY helper tools from excel.py, download.py, db_utils.py, db_utils_final.py.
 * Works in browser and Node (tests). No DOM.
 *
 * Covers: A5 (diff_atr), A6 (filter_and_merge), A7 (StolenProcessor),
 *         A8 (find_nonfilers), A9 (process_hq_nonfiler & summary),
 *         A10 (dedupe_property_addresses), A11 (add_colonies),
 *         A14 (FY & filename helpers), B7 (validate_atr_data),
 *         B8 (normalize_excel_dates, clean_ptr_factors, clean_text_columns).
 * Author: Sudeep Kumar · github.com/zennnez/tax
 */
(function (root) {
  'use strict';
  const TC = (typeof module !== 'undefined' && module.exports) ? require('./core.js') : root.TaxCore;
  const AC = (typeof module !== 'undefined' && module.exports) ? require('./atr-core.js') : root.AtrCore;
  const fuzz = TC.fuzz;

  const isNull = (v) => v === null || v === undefined || (typeof v === 'number' && isNaN(v));
  const strVal = (v) => (isNull(v) ? '' : v instanceof AC.PyDate ? v.fmt('iso') : String(v)).trim();
  const isEmpty = (v) => isNull(v) || ['','0','nan','0.0','NaT','None','null'].includes(strVal(v));

  // =========================================================================
  // A14: Financial-Year & Filename Helpers (download.py L35-126, excel.py L322)
  // =========================================================================
  function getNowKolkata(nowDate) {
    const d = nowDate ? new Date(nowDate) : new Date();
    const utcMs = d.getTime() + d.getTimezoneOffset() * 60000;
    return new Date(utcMs + 330 * 60000); // IST +05:30
  }

  function getCurrentFy(nowDate) {
    const k = getNowKolkata(nowDate);
    const y = k.getFullYear(), m = k.getMonth() + 1;
    const start = m >= 4 ? y : y - 1;
    return [start, start + 1];
  }

  function getFyStartDate(nowDate) {
    const [s] = getCurrentFy(nowDate);
    return `01-04-${s}`;
  }

  function getFyShortLabel(nowDate) {
    const [s, e] = getCurrentFy(nowDate);
    return `${String(s).slice(2)}-${String(e).slice(2)}`;
  }

  function getFyMediumLabel(nowDate) {
    const [s, e] = getCurrentFy(nowDate);
    return `${s}-${String(e).slice(2)}`;
  }

  function getFyLongLabel(nowDate) {
    const [s, e] = getCurrentFy(nowDate);
    return `${s}-${e}`;
  }

  function parseFyLabel(fy) {
    const parts = String(fy || '').trim().split('-');
    if (parts.length === 2) {
      const [a, b] = parts;
      if (a.length === 2 && b.length === 2 && /^\d{2}$/.test(a) && /^\d{2}$/.test(b)) {
        const start = 2000 + parseInt(a, 10);
        let end = 2000 + parseInt(b, 10);
        if (end < start) end += 100;
        return [start, end];
      }
      if (a.length === 4 && b.length === 2 && /^\d{4}$/.test(a) && /^\d{2}$/.test(b)) {
        const start = parseInt(a, 10);
        return [start, start + 1];
      }
      if (a.length === 4 && b.length === 4 && /^\d{4}$/.test(a) && /^\d{4}$/.test(b)) {
        return [parseInt(a, 10), parseInt(b, 10)];
      }
    }
    throw new Error(`Cannot parse FY label "${fy}". Use '25-26', '2025-26', or '2025-2026'.`);
  }

  function fyValuesFor(financialYear, nowDate) {
    const [s, e] = financialYear ? parseFyLabel(financialYear) : getCurrentFy(nowDate);
    const fyShort = `${String(s).slice(2)}-${String(e).slice(2)}`;
    const fyMedium = `${s}-${String(e).slice(2)}`;
    const fyLong = `${s}-${e}`;
    return {
      startYear: s, endYear: e,
      startDate: `01-04-${s}`,
      fyShort, fyMedium, fyLong, fyDesc: fyLong,
    };
  }

  function parseStdFilename(filename) {
    const base = String(filename || '').split(/[\\/]/).pop();
    const m = base.match(/^([a-z0-9_]+?)_(\d{2}-\d{2}|\d{4}-\d{2,4})_(\d{2}-\d{2}-\d{4})_(\d{2}-\d{2}-\d{2})\.(csv|xlsx|xls|xlsm)$/i);
    if (!m) return null;
    return { prefix: m[1].toLowerCase(), fy: m[2], date: m[3], time: m[4], ext: m[5].toLowerCase() };
  }

  function todayDmyKolkata(nowDate) {
    const k = getNowKolkata(nowDate);
    const p = (n) => String(n).padStart(2, '0');
    return `${p(k.getDate())}-${p(k.getMonth() + 1)}-${k.getFullYear()}`;
  }

  // =========================================================================
  // A5: Compare Today's ATR with Yesterday's (excel.py L3935-4333)
  // =========================================================================
  const DB_TO_EXCEL_ATR = {
    s_no: 'S. No.', upic_no: 'UPIC No.', owner_name: 'Owner Name', property_address: 'Property Address',
    mobile_no: 'Mobile No.', fy: 'FY', notice_no: 'Notice No', notice_category: 'Notice Category',
    ward: 'Ward', colony: 'Colony', notice_123d: '123D', notice_123ab: '123AB',
    reminder_123d: 'Reminder 123D', reminder_123ab: 'Reminder 123AB', demand_notice: 'DEMAND NOTICE',
    notice_175: '175', reminder_demand_notice: 'REMINDER DEMAND NOTICE', status_description: 'Status Description',
    total_area_sq_m: 'Total Area(sq m)', property_type: 'Property Type', occupancy_factor: 'Occupancy Factor',
    use_factor: 'Use Factor', scheme_type: 'Scheme Type', total: 'Total',
    latitude: 'Latitude', longitude: 'Longitude', geotagging_date: 'GeoTagging Date',
    under_filer: 'Under Filer', non_filer_year: 'Non-Filer Year',
    samriddhi_22_23: 'Samriddhi 22-23', suniyo_25_26: 'Suniyo 25-26', suniyo_26_27: 'Suniyo 26-27',
  };
  for (let y = 2004; y <= 2026; y++) {
    DB_TO_EXCEL_ATR[`year_${y}_${y + 1}`] = `${y}-${y + 1}`;
  }

  function prepareTableForDiff(tbl) {
    const cols = tbl.cols.slice();
    const mapped = new Map();
    for (const [dbCol, exCol] of Object.entries(DB_TO_EXCEL_ATR)) {
      if (cols.includes(dbCol) && !cols.includes(exCol)) mapped.set(dbCol, exCol);
    }
    const extraCols = [...mapped.values()];
    const outCols = cols.concat(extraCols);
    if (!outCols.includes('UPIC No.') && outCols.includes('upic_no')) outCols.push('UPIC No.');
    for (const req of ['UPIC No.', 'Ward', 'Colony', 'Property Address', 'Owner Name']) {
      if (!outCols.includes(req)) outCols.push(req);
    }
    const rows = tbl.rows.map((r) => {
      const o = Object.assign({}, r);
      for (const [dbCol, exCol] of mapped.entries()) o[exCol] = o[dbCol];
      if (!('UPIC No.' in o) && 'upic_no' in o) o['UPIC No.'] = String(o.upic_no || '');
      for (const req of ['UPIC No.', 'Ward', 'Colony', 'Property Address', 'Owner Name']) {
        if (!(req in o) || isNull(o[req])) o[req] = '';
      }
      return o;
    });
    return { cols: outCols, rows };
  }

  function canonicalizeAddress(addressStr) {
    if (!addressStr) return '';
    return AC.aggregateAddresses([String(addressStr)]);
  }

  function diffAtr(todayTbl, yestTbl, opts) {
    opts = opts || {};
    const todayDate = opts.changeDate || todayDmyKolkata();
    const tPrep = prepareTableForDiff(todayTbl);
    const yPrep = prepareTableForDiff(yestTbl);

    const tCols = tPrep.cols.filter((c) => c !== 'S. No.');
    const yCols = yPrep.cols.filter((c) => c !== 'S. No.');
    const allCols = [];
    tCols.forEach((c) => { if (c !== 'UPIC No.' && !allCols.includes(c)) allCols.push(c); });
    yCols.forEach((c) => { if (c !== 'UPIC No.' && !allCols.includes(c)) allCols.push(c); });

    const indexByUpic = (rows) => {
      const m = new Map();
      for (const r of rows) {
        const u = strVal(r['UPIC No.']);
        if (!u) continue;
        if (!m.has(u)) m.set(u, r); // keep first matching Python ~duplicated(keep='first')
      }
      return m;
    };
    const tMap = indexByUpic(tPrep.rows);
    const yMap = indexByUpic(yPrep.rows);
    const allUpics = [...new Set([...tMap.keys(), ...yMap.keys()])].sort();

    const highlights = new Map(); // `${excelRowIdx}|${colName}` -> 'Green'|'Red'|'Yellow'
    const resultRows = [];
    const stats = { added: 0, removed: 0, changed: 0, unchanged: 0, totalToday: tMap.size, totalYesterday: yMap.size };

    for (const upic of allUpics) {
      const tRow = tMap.get(upic);
      const yRow = yMap.get(upic);
      const isNew = !!tRow && !yRow;
      const isDel = !!yRow && !tRow;
      const rIdx = resultRows.length + 2;
      const rowData = { 'UPIC No.': upic };

      if (isDel) {
        stats.removed++;
        for (const col of allCols) {
          const v = yRow[col];
          rowData[col] = isNull(v) ? '' : v;
          highlights.set(`${rIdx}|${col}`, 'Red');
        }
        highlights.set(`${rIdx}|UPIC No.`, 'Red');
        resultRows.push(rowData);
      } else {
        let hasDiff = false;
        for (const col of allCols) {
          const tRaw = tRow[col];
          const yRaw = yRow ? yRow[col] : '';
          const tStr = strVal(tRaw);
          const yStr = strVal(yRaw);
          const tCmp = col === 'Property Address' ? canonicalizeAddress(tStr) : tStr;
          const yCmp = col === 'Property Address' ? canonicalizeAddress(yStr) : yStr;

          if (tCmp === '' && yCmp !== '') {
            rowData[col] = isNull(yRaw) ? '' : yRaw;
            highlights.set(`${rIdx}|${col}`, 'Red');
            hasDiff = true;
          } else if (tCmp !== '' && yCmp === '') {
            rowData[col] = isNull(tRaw) ? '' : tRaw;
            highlights.set(`${rIdx}|${col}`, 'Green');
            hasDiff = true;
          } else if (tCmp !== yCmp) {
            rowData[col] = isNull(tRaw) ? '' : tRaw;
            if (tCmp && yCmp) {
              highlights.set(`${rIdx}|${col}`, 'Yellow');
              hasDiff = true;
            }
          } else {
            rowData[col] = isNull(tRaw) ? '' : tRaw;
          }
        }
        if (isNew) {
          stats.added++;
          for (const col of allCols) highlights.set(`${rIdx}|${col}`, 'Green');
          highlights.set(`${rIdx}|UPIC No.`, 'Green');
          hasDiff = true;
        } else if (hasDiff) {
          stats.changed++;
        } else {
          stats.unchanged++;
        }
        if (hasDiff) resultRows.push(rowData);
      }
    }

    const orderedCols = ['S. No.', 'UPIC No.']
      .concat(tCols.filter((c) => c !== 'UPIC No.' && c !== 'Change Date'))
      .concat(allCols.filter((c) => !tCols.includes(c) && c !== 'UPIC No.' && c !== 'Change Date'))
      .concat(['Change Date']);

    const finalRows = resultRows.map((r, i) => {
      const o = { 'S. No.': i + 1 };
      for (const c of orderedCols) {
        if (c === 'S. No.') continue;
        o[c] = c === 'Change Date' ? (r['Change Date'] || todayDate) : (c in r ? r[c] : '');
      }
      return o;
    });

    return {
      table: { cols: orderedCols, rows: finalRows },
      highlights,
      stats,
    };
  }

  // =========================================================================
  // A6: Filter the ATR by Ward & Merge Manual Entries (excel.py L502, L4452-4589)
  // =========================================================================
  function filterAtrName(wardList) {
    const wl = (wardList || []).map((w) => String(w).trim()).filter(Boolean);
    if (!wl.length) return 'atr_filtered.xlsx';
    return 'atr_' + wl.map((w) => w.toLowerCase().replace(/\s+/g, '_')).join('_') + '.xlsx';
  }

  function prepareFilteredAtr(tbl, wardList) {
    let working = tbl;
    const wl = (wardList || []).map((w) => String(w).trim()).filter(Boolean);
    if (wl.length && tbl.cols.includes('Ward')) {
      working = AC.wardFilter(tbl, wl).table;
    }
    const cols = ['S. No.'].concat(working.cols.filter((c) => c !== 'S. No.'));
    const rows = working.rows.map((r, i) => {
      const o = { 'S. No.': i + 1 };
      for (const c of cols) {
        if (c === 'S. No.') continue;
        const v = r[c];
        o[c] = isNull(v) ? '' : v;
      }
      return o;
    });
    return { cols, rows };
  }

  function filterAndMergeAtr(atrTbl, wardList, oldFilteredTbl) {
    let base = atrTbl;
    const notes = [];
    let carried = 0;
    if (oldFilteredTbl && oldFilteredTbl.rows && oldFilteredTbl.rows.length) {
      const res = AC.preserveColumnValues(base, oldFilteredTbl);
      base = res.table;
      carried = res.carried;
      notes.push(...(res.note || []));
    }
    const filtered = prepareFilteredAtr(base, wardList);
    return {
      table: filtered,
      filename: filterAtrName(wardList),
      carried,
      notes,
    };
  }

  // =========================================================================
  // A7: HQ (Stolen) Payments (excel.py StolenProcessor L5881-6247)
  // =========================================================================
  function buildHqPivot(hqFiles, opts) {
    opts = opts || {};
    const fyShort = opts.fyShort || getFyShortLabel();
    const suniyoCol = opts.suniyoCol || ('Suniyo ' + fyShort);
    const years = AC.YEARS;
    const rawRows = [];

    for (const f of hqFiles || []) {
      const kind = f.kind || (/suniyo/i.test(f.name || '') ? 'suniyo' : 'tax_hq');
      const ext = f.ext || (f.name && f.name.split('.').pop().toLowerCase()) || 'csv';
      const proc = AC.processTaxFile(f.aoa, kind, ext, [], fyShort);
      for (const r of proc.rows) rawRows.push(r);
    }
    if (!rawRows.length) throw new Error('No HQ rows could be loaded.');

    const byUpic = new Map();
    const ensure = (u) => {
      if (!byUpic.has(u)) {
        const o = { 'UPIC No.': u, Total_hq: 0 };
        years.forEach((y) => { o[y] = 0; });
        o[suniyoCol] = 0;
        byUpic.set(u, o);
      }
      return byUpic.get(u);
    };

    for (const r of rawRows) {
      const u = strVal(r['UPIC No.']).toUpperCase();
      if (!u || u === 'NAN') continue;
      const rec = ensure(u);
      const yrFull = strVal(r['Tax Paid For Year']);
      const amt = parseFloat(r['Tax Received']);
      if (yrFull && yrFull.includes('-') && !isNaN(amt) && amt > 0) {
        const s = parseInt(yrFull.split('-')[0], 10);
        if (!isNaN(s)) {
          const sh = `${String(s).slice(2)}-${String(s + 1).slice(2)}`;
          if (years.includes(sh)) rec[sh] += amt;
        }
      }
      const sVal = parseFloat(r[suniyoCol]);
      if (!isNaN(sVal) && sVal > 0) rec[suniyoCol] += sVal;
    }

    const presentYears = years.filter((y) => {
      for (const rec of byUpic.values()) if (rec[y] > 0) return true;
      return false;
    });
    let hasSuniyo = false;
    for (const rec of byUpic.values()) {
      let tot = 0;
      for (const y of presentYears) tot += rec[y];
      tot += rec[suniyoCol] || 0;
      if (rec[suniyoCol] > 0) hasSuniyo = true;
      rec.Total_hq = Math.round(tot * 100) / 100;
    }

    return { byUpic, presentYears, suniyoCol, hasSuniyo };
  }

  function findStolen(atrTbl, hqPivot) {
    const upicSet = hqPivot.byUpic ? new Set(hqPivot.byUpic.keys()) : new Set();
    const rows = atrTbl.rows.filter((r) => upicSet.has(strVal(r['UPIC No.']).toUpperCase()));
    return { cols: atrTbl.cols.slice(), rows };
  }

  function mergeStolen(atrTbl, hqFiles, opts) {
    const pivot = buildHqPivot(hqFiles, opts);
    const hqCols = pivot.presentYears.map((y) => y + '_hq')
      .concat([pivot.suniyoCol + '_hq', 'Total_hq']);
    const cols = atrTbl.cols.slice();
    for (const hc of hqCols) if (!cols.includes(hc)) cols.push(hc);

    let matched = 0, nonzero = 0;
    const rows = atrTbl.rows.map((r) => {
      const o = Object.assign({}, r);
      for (const hc of hqCols) if (!(hc in o)) o[hc] = '';
      const u = strVal(o['UPIC No.']).toUpperCase();
      const hq = pivot.byUpic.get(u);
      if (hq) {
        matched++;
        let rowTot = 0;
        for (const y of pivot.presentYears) {
          if (hq[y] > 0) { o[y + '_hq'] = Math.round(hq[y] * 100) / 100; rowTot += hq[y]; }
        }
        if (pivot.hasSuniyo && hq[pivot.suniyoCol] > 0) {
          o[pivot.suniyoCol + '_hq'] = Math.round(hq[pivot.suniyoCol] * 100) / 100;
          rowTot += hq[pivot.suniyoCol];
        }
        if (rowTot > 0) { o.Total_hq = Math.round(rowTot * 100) / 100; nonzero++; }
      }
      return o;
    });
    const stolen = findStolen({ cols, rows }, pivot);
    return {
      table: { cols, rows },
      stolenTable: stolen,
      stats: { totalAtr: rows.length, hqUpics: pivot.byUpic.size, matched, nonzero },
    };
  }

  // =========================================================================
  // A8: Find Non-Filers (excel.py NonFilerProcessor.find_nonfilers L5675-5879)
  // =========================================================================
  function findNonFilers(atrTbl, opts) {
    opts = opts || {};
    const [fyStart, fyEnd] = opts.fy ? parseFyLabel(opts.fy) : getCurrentFy();
    const curFyShort = `${String(fyStart).slice(2)}-${String(fyEnd).slice(2)}`;
    const prevFyShort = `${String(fyStart - 1).slice(2)}-${String(fyStart).slice(2)}`;
    const cleanAvg = opts.cleanAvg !== false;
    const requireMobile = opts.requireMobile !== false;
    const allYears = AC.YEARS;
    const prevIdx = allYears.indexOf(prevFyShort);
    const histYears = prevIdx >= 0 ? allYears.slice(0, prevIdx + 1) : allYears.filter((y) => y < curFyShort);
    const suniyoCol = `Suniyo ${curFyShort}`;

    let rows = atrTbl.rows.filter((r) => {
      if (atrTbl.cols.includes(curFyShort) && !isEmpty(r[curFyShort])) return false;
      if (atrTbl.cols.includes(suniyoCol) && !isEmpty(r[suniyoCol])) return false;
      if (requireMobile && atrTbl.cols.includes('Mobile No.') && isEmpty(r['Mobile No.'])) return false;
      return true;
    });

    const colsToDrop = new Set([
      'AutoGen No.', 'AutoGen Date', 'Floor', 'UAV', 'Covered Area', 'Use', 'Occupancy', 'Age', 'Structure', 'AV',
      'FY', 'Notice No', 'Notice Category', '123D', '123AB', '175', 'Suo-Moto', 'Suo-Moto AV', 'Show Cause', '156',
      '138', 'Warrant', 'Reminder 123D', 'Reminder 123AB', 'DEMAND NOTICE', 'REMINDER DEMAND NOTICE', 'Status Description',
      'Total Area(sq m)', 'Scheme Type', curFyShort, 'Samriddhi 22-23',
      suniyoCol, 'Suniyo 25-26', 'Suniyo 26-27', 'Total', 'Latitude', 'Longitude',
      'GeoTagging Date', 'Under Filer', 'Non-Filer Year',
    ]);
    const presentHist = histYears.filter((y) => atrTbl.cols.includes(y));
    const histSet = new Set(presentHist);
    const keepHq = new Set([`${curFyShort}_hq`, `Suniyo ${curFyShort}_hq`]);

    let outRows = rows.map((r) => {
      let sum = 0, cnt = 0;
      for (const y of presentHist) {
        const n = parseFloat(r[y]);
        if (!isNaN(n) && n > 0) { sum += n; cnt++; }
      }
      const avg = cnt > 0 ? Math.round((sum / cnt) * 100) / 100 : null;
      const o = Object.assign({}, r, { 'Avg Tax': avg });
      return o;
    });

    if (cleanAvg) outRows = outRows.filter((r) => r['Avg Tax'] !== null);
    outRows.sort((a, b) => {
      if (a['Avg Tax'] === null && b['Avg Tax'] === null) return 0;
      if (a['Avg Tax'] === null) return 1;
      if (b['Avg Tax'] === null) return -1;
      return b['Avg Tax'] - a['Avg Tax'];
    });

    let cols = atrTbl.cols.filter((c) => {
      if (colsToDrop.has(c)) return false;
      if (histSet.has(c)) return false;
      if (c.endsWith('_hq') && !keepHq.has(c)) return false;
      return true;
    });
    const firstHq = cols.findIndex((c) => c.endsWith('_hq'));
    if (firstHq >= 0) cols.splice(firstHq, 0, 'Avg Tax');
    else cols.push('Avg Tax');
    if (!cols.includes('S. No.')) cols.unshift('S. No.');

    const finalRows = outRows.map((r, i) => {
      const o = {};
      for (const c of cols) o[c] = c === 'S. No.' ? i + 1 : (c in r && !isNull(r[c]) ? r[c] : '');
      return o;
    });

    return {
      table: { cols, rows: finalRows },
      fyShort: curFyShort,
      stats: { inputRows: atrTbl.rows.length, nonFilerRows: finalRows.length, histYearsUsed: presentHist.length },
    };
  }

  // =========================================================================
  // A9: HQ Non-Filer Report & Ward Summary (excel.py L4892-5671)
  // =========================================================================
  function parseZoneNonFilerWorkbook(aoa, propType) {
    const tbl = AC.tableFromAoa(aoa, 0);
    const drop = new Set([
      'S No.', 'Filers Financial Year', 'Ownership Category', 'Ownership Type', 'Property Category',
      'Zone', 'Age Factor', 'Occupancy Factor', 'Structure Factor', 'Floor Name With Area Covered',
      'Use Factor', 'Payment Initiated Date', 'Annual Tax value in Rs', 'Property Type', 'Tax Received in Rs2',
    ]);
    return tbl.rows.map((r) => {
      const o = {};
      for (const c of tbl.cols) {
        if (drop.has(c)) continue;
        if (c === 'Tax Received in Rs') o[propType] = r[c];
        else if (c === 'Ward') o.Ward23 = r[c];
        else if (c === 'Mobile No.') o['Mobile No'] = r[c];
        else o[c] = r[c];
      }
      o['Property Type'] = propType;
      if (propType === 'Commercial') o.Data = 'Old';
      return o;
    });
  }

  function parseOnlineTaxForHqNonFiler(aoa, targetFyLong, amountCol, wardCol) {
    // Skip row 0 (title banner), header at row 1 (matching pandas header=None, iloc[1:])
    if (aoa.length < 3) return [];
    const tbl = AC.tableFromAoa(aoa, 1);
    const drop = new Set([
      'Bank Name', 'S No.', 'Owner Name', 'Owner Mobile No.', 'Owner Category', 'Ownership Type',
      'Property Type', 'Zone', 'Age Factor', 'Occupancy Factor', 'Structure Factor', 'Colony',
      'Property Adress', 'Transaction Id',
    ]);
    const out = [];
    for (const r of tbl.rows) {
      if ('Tax Paid For Year' in r && strVal(r['Tax Paid For Year']) !== targetFyLong) continue;
      const o = {};
      for (const c of tbl.cols) {
        if (drop.has(c) || c === 'Tax Paid For Year') continue;
        if (c === 'tax Received' || c === 'Tax Received') o[amountCol] = r[c];
        else if (c === 'Ward') o[wardCol] = r[c];
        else o[c] = r[c];
      }
      out.push(o);
    }
    return out;
  }

  function formatSerialOrDateDmy(v) {
    if (isNull(v) || v === '') return null;
    if (v instanceof AC.PyDate) return v.y > 1990 ? v : null;
    if (typeof v === 'number' && !isNaN(v) && v > 59) {
      const ms = Date.UTC(1899, 11, 30) + Math.round(v * 86400000);
      const d = new Date(ms);
      if (d.getUTCFullYear() > 1990) return new AC.PyDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
    return AC.parseMixedDayfirst(String(v), true);
  }

  function processHqNonFiler(inputs) {
    // inputs: { nonResAoa, resAoa, ot24Aoa, ot25Aoa, ot26Aoa, noticesAoa }
    const frames = [];
    if (inputs.ot24Aoa) frames.push(...parseOnlineTaxForHqNonFiler(inputs.ot24Aoa, '2024-2025', '2024-25', 'Ward24'));
    if (inputs.ot25Aoa) frames.push(...parseOnlineTaxForHqNonFiler(inputs.ot25Aoa, '2024-2025', '2024-25', 'Ward24'));
    if (inputs.ot26Aoa) frames.push(...parseOnlineTaxForHqNonFiler(inputs.ot26Aoa, '2026-2027', '26-27', 'Ward26'));
    if (inputs.nonResAoa) frames.push(...parseZoneNonFilerWorkbook(inputs.nonResAoa, 'Commercial'));
    if (inputs.resAoa) frames.push(...parseZoneNonFilerWorkbook(inputs.resAoa, 'Residential'));
    if (inputs.noticesAoa) {
      const nTbl = AC.tableFromAoa(inputs.noticesAoa, 0);
      const dropN = new Set([
        'S. No.', 'Owner Name', 'Ward', 'Colony', 'Property Address', '123D', '123AB',
        'Reminder 123D', 'Reminder 123AB', 'DEMAND NOTICE', '175', 'REMINDER DEMAND NOTICE',
        'Deficiency', 'NOC', 'Under Filer', 'Status Description',
      ]);
      for (const r of nTbl.rows) {
        const o = {};
        for (const c of nTbl.cols) {
          if (dropN.has(c)) continue;
          if (c === 'FY') o['Notice Year'] = r[c];
          else if (c === 'Non-Filer Year') o['NonFiler Year'] = r[c];
          else o[c] = r[c];
        }
        frames.push(o);
      }
    }

    const byUpic = new Map();
    for (const r of frames) {
      const u = strVal(r['UPIC No.']);
      if (!u) continue;
      if (!byUpic.has(u)) byUpic.set(u, []);
      byUpic.get(u).push(r);
    }

    const joinDistinct = (rows, key) => {
      const s = new Set();
      for (const r of rows) {
        const v = strVal(r[key]);
        if (v) s.add(v);
      }
      return [...s].sort().join('\n');
    };
    const sumNum = (rows, key) => {
      let s = 0;
      for (const r of rows) { const n = parseFloat(r[key]); if (!isNaN(n)) s += n; }
      return Math.round(s * 100) / 100;
    };
    const countNonNull = (rows, key) => rows.filter((r) => !isNull(r[key]) && strVal(r[key]) !== '').length;
    const firstNonNull = (rows, key) => {
      for (const r of rows) if (!isNull(r[key]) && strVal(r[key]) !== '') return r[key];
      return '';
    };

    const grouped = [];
    for (const [upic, rows] of [...byUpic.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) {
      const propType = joinDistinct(rows, 'Property Type').replace(/\r?\n/g, '').trim();
      if (!propType) continue;
      const dates = rows.map((r) => formatSerialOrDateDmy(r['Tax Paid on Date'])).filter(Boolean);
      dates.sort((a, b) => a.key() - b.key());
      const latest = dates.length ? dates[dates.length - 1] : null;
      const latestStr = latest ? latest.fmt('dmy-') : '';
      const otherDates = latest ? dates.filter((d) => d.key() !== latest.key()).map((d) => d.fmt('dmy-')).join(', ') : '';

      const cleanLine = (s) => s.replace(/\r?\n/g, '').trim();
      const rec = {
        'UPIC No.': upic,
        'Owner Name': cleanLine(joinDistinct(rows, 'Owner Name')),
        'Mobile No': firstNonNull(rows, 'Mobile No'),
        Ward23: cleanLine(joinDistinct(rows, 'Ward23')),
        Ward24: cleanLine(joinDistinct(rows, 'Ward24')),
        Colony: cleanLine(joinDistinct(rows, 'Colony')),
        'Property Address': cleanLine(joinDistinct(rows, 'Property Address').replace(/\s+/g, ' ')),
        'Tax Paid on Date': latestStr,
        'Tax Paid Count': countNonNull(rows, 'Tax Paid on Date'),
        'Tax Paid Dates List': otherDates,
        'Receipt No.': cleanLine(joinDistinct(rows, 'Receipt No.')),
        '2024-25': sumNum(rows, '2024-25'),
        'Property Type': propType,
        Commercial: sumNum(rows, 'Commercial'),
        'Commercial Count': countNonNull(rows, 'Commercial'),
        Residential: sumNum(rows, 'Residential'),
        'Residential Count': countNonNull(rows, 'Residential'),
        'Notice No': cleanLine(joinDistinct(rows, 'Notice No')),
        'Notice Category': cleanLine(joinDistinct(rows, 'Notice Category')),
        'Notice Year': cleanLine(joinDistinct(rows, 'Notice Year')),
        'NonFiler Year': cleanLine(joinDistinct(rows, 'NonFiler Year')),
        Data: joinDistinct(rows, 'Data').trim(),
      };
      grouped.push(rec);
    }

    const cols = [
      'S No.', 'UPIC No.', 'Owner Name', 'Mobile No', 'Ward23', 'Ward24', 'Colony', 'Property Address',
      'Tax Paid on Date', 'Tax Paid Count', 'Tax Paid Dates List', 'Receipt No.', '2024-25', 'Property Type',
      'Commercial', 'Commercial Count', 'Residential', 'Residential Count', 'Notice No', 'Notice Category',
      'Notice Year', 'NonFiler Year', 'Data',
    ];
    const finalRows = grouped.map((r, i) => Object.assign({ 'S No.': i + 1 }, r));
    const combinedTable = { cols, rows: finalRows };
    const summary = processHqNonFilerSummary(combinedTable);
    return { combinedTable, summary };
  }

  function processHqNonFilerSummary(combinedTbl) {
    const rows = combinedTbl.rows || [];
    const wards = [...new Set(rows.map((r) => strVal(r.Ward23)).filter(Boolean))].sort();
    const summaryData = [];
    const num = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };

    for (const ward of wards) {
      const wRows = rows.filter((r) => strVal(r.Ward23) === ward);
      const isComm = (r) => strVal(r['Property Type']).includes('Commercial');
      const isRes = (r) => strVal(r['Property Type']) === 'Residential';
      const has24 = (r) => strVal(r.Ward24) !== '';
      const hasNot24 = (r) => strVal(r.Ward24) === '';
      const hasNF24 = (r) => strVal(r['NonFiler Year']).toLowerCase().includes('2024-2025');

      const c23 = wRows.filter(isComm);
      const r23 = wRows.filter(isRes);
      const c24 = c23.filter(has24);
      const r24 = r23.filter(has24);

      const f23cCnt = c23.length, f23cAmt = c23.reduce((s, x) => s + num(x.Commercial), 0);
      const f24cCnt = c24.length, f24cAmt = c24.reduce((s, x) => s + num(x['2024-25']), 0);
      const remCCnt = f23cCnt - f24cCnt, remCAmt = f23cAmt - f24cAmt;
      const notCDone = c23.filter((x) => hasNot24(x) && hasNF24(x)).length;
      const notCLeft = remCCnt - notCDone;

      const f23rCnt = r23.length, f23rAmt = r23.reduce((s, x) => s + num(x.Residential), 0);
      const f24rCnt = r24.length, f24rAmt = r24.reduce((s, x) => s + num(x['2024-25']), 0);
      const remRCnt = f23rCnt - f24rCnt, remRAmt = f23rAmt - f24rAmt;
      const notRDone = r23.filter((x) => hasNot24(x) && hasNF24(x)).length;
      const notRLeft = remRCnt - notRDone;

      const round2 = (x) => Math.round(x * 100) / 100;
      summaryData.push([
        ward,
        f23cCnt, round2(f23cAmt), f24cCnt, round2(f24cAmt), remCCnt, round2(remCAmt), notCDone, notCLeft,
        f23rCnt, round2(f23rAmt), f24rCnt, round2(f24rAmt), remRCnt, round2(remRAmt), notRDone, notRLeft,
        f23cCnt + f23rCnt, round2(f23cAmt + f23rAmt), f24cCnt + f24rCnt, round2(f24cAmt + f24rAmt),
        remCCnt + remRCnt, round2(remCAmt + remRAmt), notCDone + notRDone, notCLeft + notRLeft,
      ]);
    }
    if (summaryData.length) {
      const totals = ['Total'];
      for (let i = 1; i < summaryData[0].length; i++) {
        totals.push(Math.round(summaryData.reduce((s, r) => s + r[i], 0) * 100) / 100);
      }
      summaryData.push(totals);
    }
    return { wards, summaryData };
  }

  // =========================================================================
  // A10: Tidy Duplicate Addresses (excel.py L1735-1850)
  // =========================================================================
  function getNumericTokens(str) {
    const m = String(str || '').match(/\d+/g);
    return m ? new Set(m) : new Set();
  }

  function dedupePropertyAddresses(addressStr, threshold) {
    threshold = threshold == null ? 88 : threshold;
    if (!addressStr || isNull(addressStr)) return '';
    const parts = String(addressStr).split(/[\n;|]+/).map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return '';

    const uniqueParts = [];
    const seen = new Set();
    for (const p of parts) {
      const n = p.toUpperCase();
      if (!seen.has(n)) { seen.add(n); uniqueParts.push(p); }
    }
    if (uniqueParts.length <= 1) return uniqueParts[0] || '';

    const sorted = uniqueParts.slice().sort((a, b) => (b.length - a.length) || (a < b ? -1 : a > b ? 1 : 0));
    const uniqueOut = [];

    for (const addr of sorted) {
      if (!uniqueOut.length) { uniqueOut.push(addr); continue; }
      let bestMatch = null, bestScore = -1;
      for (const cand of uniqueOut) {
        const sc = Math.max(fuzz.tokenSetRatio(addr, cand), fuzz.partialRatio(addr, cand));
        if (sc > bestScore) { bestScore = sc; bestMatch = cand; }
      }
      if (bestMatch) {
        let score = bestScore;
        const aNums = getNumericTokens(addr);
        const mNums = getNumericTokens(bestMatch);
        if (aNums.size && mNums.size) {
          let common = 0;
          for (const t of aNums) if (mNums.has(t)) common++;
          const overlap = (common / Math.min(aNums.size, mNums.size)) * 100;
          if (overlap > 70) score = Math.max(score, overlap);
        }
        if (score >= threshold) continue;
      }
      uniqueOut.push(addr);
    }
    uniqueOut.sort((a, b) => (b.length - a.length) || (a < b ? -1 : a > b ? 1 : 0));
    return uniqueOut.join('\n');
  }

  function dedupeTableAddresses(tbl, colName, threshold) {
    colName = colName || 'Property Address';
    if (!tbl.cols.includes(colName)) throw new Error(`Column "${colName}" not found.`);
    let changed = 0;
    const rows = tbl.rows.map((r) => {
      const before = strVal(r[colName]);
      const after = dedupePropertyAddresses(before, threshold);
      if (before !== after) changed++;
      return Object.assign({}, r, { [colName]: after });
    });
    return { table: { cols: tbl.cols.slice(), rows }, changed, total: rows.length };
  }

  // =========================================================================
  // A11: Add Colonies (excel.py L1523, core.js addColonies)
  // =========================================================================
  function addColoniesToTable(tbl, addrCol, targetCol) {
    addrCol = addrCol || 'Property Address';
    targetCol = targetCol || 'Colony';
    if (!tbl.cols.includes(addrCol)) throw new Error(`Column "${addrCol}" not found.`);
    const mappedRows = addrCol === 'Property Address' ? tbl.rows : tbl.rows.map((r) => Object.assign({}, r, { 'Property Address': r[addrCol] }));
    const res = TC.addColonies({ headers: tbl.cols.slice(), rows: mappedRows });
    const cols = tbl.cols.includes(targetCol) ? tbl.cols.slice() : tbl.cols.concat([targetCol]);
    let filled = 0;
    const rows = tbl.rows.map((orig, i) => {
      const o = Object.assign({}, orig);
      const val = res.rows[i].Colony || '';
      if (!strVal(orig[targetCol]) && val) filled++;
      o[targetCol] = val || strVal(orig[targetCol]);
      return o;
    });
    return { table: { cols, rows }, filled, total: rows.length };
  }

  // =========================================================================
  // B7: ATR Data Quality Check (db_utils.py validate_atr_data L170-212)
  // =========================================================================
  function validateAtrData(tbl) {
    const total = tbl.rows.length;
    const upicCol = tbl.cols.includes('UPIC No.') ? 'UPIC No.' : (tbl.cols.includes('upic_no') ? 'upic_no' : null);
    const wardCol = tbl.cols.includes('Ward') ? 'Ward' : (tbl.cols.includes('ward') ? 'ward' : null);

    let missingUpic = 0, duplicateUpic = 0, invalidAmounts = 0, missingWard = 0;
    const seenUpics = new Set();
    const issueRows = [];

    const numCols = tbl.cols.filter((c) => (
      /^\d{2}-\d{2}$/.test(c) || /^year_\d{4}_\d{4}$/.test(c) ||
      ['Total', 'total', 'Total Area(sq m)', 'total_area_sq_m', 'Samriddhi 22-23', 'samriddhi_22_23',
        'Suniyo 25-26', 'suniyo_25_26', 'Suniyo 26-27'].includes(c)
    ));

    tbl.rows.forEach((r, i) => {
      const rowIssues = [];
      if (upicCol) {
        const u = strVal(r[upicCol]).toUpperCase();
        if (!u || u === 'NAN') { missingUpic++; rowIssues.push('Missing UPIC'); }
        else if (seenUpics.has(u)) { duplicateUpic++; rowIssues.push('Duplicate UPIC'); }
        else seenUpics.add(u);
      }
      if (wardCol) {
        const w = strVal(r[wardCol]);
        if (!w || w === 'NAN') { missingWard++; rowIssues.push('Missing Ward'); }
      }
      for (const nc of numCols) {
        const v = r[nc];
        if (!isNull(v) && v !== '') {
          const n = typeof v === 'number' ? v : parseFloat(String(v));
          if (!isNaN(n) && n < 0) { invalidAmounts++; rowIssues.push(`Negative ${nc}: ${n}`); }
        }
      }
      if (rowIssues.length) {
        issueRows.push({ Row: i + 2, UPIC: upicCol ? strVal(r[upicCol]) : '', Ward: wardCol ? strVal(r[wardCol]) : '', Issues: rowIssues.join('; ') });
      }
    });

    const totalChecks = total * 4;
    const totalIssues = missingUpic + duplicateUpic + invalidAmounts + missingWard;
    const qualityScore = totalChecks > 0 ? Math.max(0, Math.round((100 - (totalIssues / totalChecks) * 100) * 100) / 100) : 100;

    return {
      totalRecords: total,
      missingUpic,
      duplicateUpic,
      invalidAmounts,
      missingWard,
      qualityScore,
      issueRows,
      issuesTable: { cols: ['Row', 'UPIC', 'Ward', 'Issues'], rows: issueRows },
    };
  }

  // =========================================================================
  // B8: Date & Text Clean-up (db_utils_final.py L89-226, excel.py L443, L6252)
  // =========================================================================
  function cleanFactorValue(val) {
    if (isNull(val) || val === '') return val;
    const cleanOne = (s) => {
      if (!s) return s;
      const f = Number(s);
      if (!isNaN(f) && s.trim() !== '') {
        return Number.isInteger(f) ? String(parseInt(s, 10)) : String(parseFloat(f.toPrecision(12)));
      }
      return s;
    };
    const str = String(val);
    if (str.includes('\n')) return str.split('\n').map((l) => cleanOne(l.trim())).join('\n');
    return cleanOne(str.trim());
  }

  function cleanPtrFactors(tbl) {
    const suffixes = ['_UF', '_SF', '_OF', '_AF'];
    const targetCols = tbl.cols.filter((c) => suffixes.some((s) => c.endsWith(s)));
    const rows = tbl.rows.map((r) => {
      const o = Object.assign({}, r);
      for (const c of targetCols) o[c] = cleanFactorValue(o[c]);
      return o;
    });
    return { cols: tbl.cols.slice(), rows, cleanedCols: targetCols.length };
  }

  function toTitleCase(s) {
    return s.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  }

  function cleanTextColumns(tbl, opts) {
    opts = opts || {};
    const target = ['UPIC No.', 'Owner Name', 'Property Address', 'Colony', 'Ward'];
    const present = target.filter((c) => tbl.cols.includes(c));
    const rows = tbl.rows.map((r) => {
      const o = Object.assign({}, r);
      for (const c of present) {
        if (isNull(o[c]) || o[c] === '') continue;
        let s = String(o[c]).replace(/\s+/g, ' ').trim();
        s = s.replace(/,\s*,\s*/g, ', ').replace(/\s*,\s*/g, ', ');
        s = s.replace(/STATE:-DELHI,\s*PIN:-/gi, 'Delhi - ');
        if (c === 'Property Address' && opts.titleCase !== false) s = toTitleCase(s);
        o[c] = s;
      }
      return o;
    });
    return { cols: tbl.cols.slice(), rows, cleanedCols: present.length };
  }

  function normalizeExcelDates(tbl, cols) {
    const dateCols = cols && cols.length ? cols : tbl.cols.filter((c) => {
      if (/date|time|created|updated|submitted|123d|123ab|demand|noc|deficiency|175/i.test(c)) return true;
      for (let i = 0; i < Math.min(tbl.rows.length, 15); i++) {
        const v = tbl.rows[i][c];
        if (v instanceof AC.PyDate) return true;
        if (typeof v === 'string' && /^\d{1,2}[/\-.]\d{1,2}[/\-.]\d{4}/.test(v.trim())) return true;
      }
      return false;
    });
    let fixed = 0;
    const rows = tbl.rows.map((r) => {
      const o = Object.assign({}, r);
      for (const c of dateCols) {
        const v = o[c];
        if (isNull(v) || v === '') continue;
        if (v instanceof AC.PyDate) {
          if (v.y === 1970) {
            // Convert 1970 epoch misread back to Excel date if small serial
            const d = AC.parseMixedDayfirst(v, true);
            if (d) { o[c] = d; fixed++; }
          }
          continue;
        }
        if (typeof v === 'number' && v > 59 && v <= 100000) {
          const ms = Date.UTC(1899, 11, 30) + Math.round(v * 86400000);
          const dt = new Date(ms);
          o[c] = new AC.PyDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
          fixed++;
        } else if (typeof v === 'string') {
          const d = AC.parseMixedDayfirst(v, true);
          if (d) { o[c] = d; fixed++; }
        }
      }
      return o;
    });
    return { cols: tbl.cols.slice(), rows, dateCols, fixed };
  }

  const api = {
    getNowKolkata, getCurrentFy, getFyStartDate, getFyShortLabel, getFyMediumLabel, getFyLongLabel,
    parseFyLabel, fyValuesFor, parseStdFilename, todayDmyKolkata,
    prepareTableForDiff, canonicalizeAddress, diffAtr,
    filterAtrName, prepareFilteredAtr, filterAndMergeAtr,
    buildHqPivot, findStolen, mergeStolen,
    findNonFilers, processHqNonFiler, processHqNonFilerSummary,
    dedupePropertyAddresses, dedupeTableAddresses, addColoniesToTable,
    validateAtrData, cleanFactorValue, cleanPtrFactors, cleanTextColumns, normalizeExcelDates,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AtrTools = api;
})(typeof self !== 'undefined' ? self : this);
