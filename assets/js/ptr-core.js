/*
 * ptr-core.js — Pure JS port of B6 (PTR & Passbook calculations & saved-HTML table parser
 * from scrape.py) and B9 (Message sheet preview from whatsapp.py).
 * Works in browser and Node. No DOM required for calculations; HTML parsing uses DOMParser
 * in browser or regex table parser fallback in Node.
 * Author: Sudeep Kumar · github.com/zennnez/tax
 */
(function (root) {
  'use strict';

  const isNull = (v) => v === null || v === undefined || (typeof v === 'number' && isNaN(v));
  const strVal = (v) => (isNull(v) ? '' : String(v)).trim();
  const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

  // =========================================================================
  // B6: PTR & Passbook Helpers (scrape.py L701, L1315, L1530-2300)
  // =========================================================================
  function normalizeYearForColumn(yearText) {
    const s = strVal(yearText);
    const m = s.match(/(20\d{2})\s*-\s*(20\d{2}|\d{2})/);
    if (m) {
      const y1 = m[1];
      const y2 = m[2].length === 2 ? '20' + m[2] : m[2];
      return `${y1}-${y2}`;
    }
    const m2 = s.match(/(20\d{2})/);
    if (m2) {
      const y1 = parseInt(m2[1], 10);
      return `${y1}-${y1 + 1}`;
    }
    return s;
  }

  function normalizeFloorDesignation(floorText) {
    const text = strVal(floorText).toLowerCase();
    if (text.includes('basement') || text.includes('under ground')) return 'b';
    if (text.includes('ground') || text.includes('base')) return '0';
    if (text.includes('first') || text.includes('1st')) return '1';
    if (text.includes('second') || text.includes('2nd')) return '2';
    if (text.includes('third') || text.includes('3rd')) return '3';
    if (text.includes('fourth') || text.includes('4th')) return '4';
    if (text.includes('fifth') || text.includes('5th')) return '5';
    const m = text.match(/(\d+)/);
    return m ? m[1] : '0';
  }

  function cleanFactorValue(value) {
    if (isNull(value) || value === '') return '';
    const f = parseFloat(value);
    if (isNaN(f)) return strVal(value);
    return Number.isInteger(f) ? String(Math.trunc(f)) : String(parseFloat(f.toPrecision(12)));
  }

  function calculateMaxCoveredArea(ptrData) {
    if (!ptrData || !ptrData.floor_data_by_year) return 0;
    let maxArea = 0;
    for (const yearData of Object.values(ptrData.floor_data_by_year)) {
      if (!Array.isArray(yearData)) continue;
      const tot = yearData.reduce((s, item) => s + (parseFloat(item.covered_area) || 0), 0);
      if (tot > maxArea) maxArea = tot;
    }
    return round2(maxArea);
  }

  function calculateAvVariation(ptrData) {
    if (!ptrData) return 0;
    const stdYears = ['2020-2021', '2021-2022', '2022-2023', '2023-2024', '2024-2025', '2025-2026'];
    const avs = [];
    if (ptrData.floor_data_by_year) {
      for (const y of stdYears) {
        const arr = ptrData.floor_data_by_year[y];
        if (!Array.isArray(arr)) continue;
        const tot = arr.reduce((s, item) => s + (parseFloat(item.av) || 0), 0);
        if (tot > 0) avs.push(tot);
      }
    }
    if (!avs.length && Array.isArray(ptrData.summary_floor_data)) {
      const tot = ptrData.summary_floor_data.reduce((s, item) => s + (parseFloat(item.av) || 0), 0);
      if (tot > 0) avs.push(tot);
    }
    if (avs.length >= 2) return round2(Math.max(...avs) - Math.min(...avs));
    return 0;
  }

  function stringifyPtrData(ptrData) {
    const out = {};
    const stdYears = ['2020-2021', '2021-2022', '2022-2023', '2023-2024', '2024-2025', '2025-2026'];
    const sunYears = stdYears.map((y) => 'Suniyo_' + y);
    const samYears = ['2016-2017', '2017-2018', '2018-2019', '2019-2020', '2020-2021', '2021-2022', '2022-2023'].map((y) => 'Samriddhi_' + y);
    const allSchemes = stdYears.concat(sunYears, samYears);
    if (ptrData && ptrData.floor_data_by_year) {
      Object.keys(ptrData.floor_data_by_year).forEach((k) => { if (!allSchemes.includes(k)) allSchemes.push(k); });
    }

    for (const ys of allSchemes) {
      let floorData = [];
      if (ptrData && ptrData.floor_data_by_year && ptrData.floor_data_by_year[ys]) floorData = ptrData.floor_data_by_year[ys];
      else if (stdYears.includes(ys) && ptrData && ptrData.summary_floor_data && !ptrData.floor_data_by_year) floorData = ptrData.summary_floor_data;

      let code;
      if (/^20\d{2}-/.test(ys)) code = ys.split('-')[0].slice(-2);
      else if (ys.startsWith('Suniyo_')) {
        const p = ys.replace('Suniyo_', '').split('-');
        code = p.length === 2 ? `SU_${p[0].slice(-2)}-${p[1].slice(-2)}` : `SU_${p[0]}`;
      } else if (ys.startsWith('Samriddhi_')) {
        const p = ys.replace('Samriddhi_', '').split('-');
        code = p.length === 2 ? `SM_${p[0].slice(-2)}-${p[1].slice(-2)}` : `SM_${p[0]}`;
      } else code = ys.replace(/-/g, '_');

      const fields = ['F', 'UAV', 'CA', 'UF', 'SF', 'OF', 'AF', 'AV'];
      fields.forEach((f) => { out[`${code}_${f}`] = ''; });

      if (Array.isArray(floorData) && floorData.length) {
        out[`${code}_F`] = floorData.map((x) => strVal(x.floor)).join('\n');
        out[`${code}_UAV`] = floorData.map((x) => strVal(x.uav)).join('\n');
        out[`${code}_CA`] = floorData.map((x) => strVal(x.covered_area)).join('\n');
        out[`${code}_UF`] = floorData.map((x) => cleanFactorValue(x.use_factor)).join('\n');
        out[`${code}_SF`] = floorData.map((x) => cleanFactorValue(x.structure_factor)).join('\n');
        out[`${code}_OF`] = floorData.map((x) => cleanFactorValue(x.occupancy_factor)).join('\n');
        out[`${code}_AF`] = floorData.map((x) => cleanFactorValue(x.age_factor)).join('\n');
        out[`${code}_AV`] = floorData.map((x) => strVal(x.av)).join('\n');
      }
    }
    return out;
  }

  function extractTablesFromHtml(html) {
    const stripTags = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
    const tables = [];
    const tblRe = /<table\b([^>]*)>([\s\S]*?)<\/table>/gi;
    let tm;
    while ((tm = tblRe.exec(html)) !== null) {
      const attrs = tm[1];
      const body = tm[2];
      const rows = [];
      const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
      let trm;
      while ((trm = trRe.exec(body)) !== null) {
        const cells = [];
        const tdRe = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
        let tdm;
        while ((tdm = tdRe.exec(trm[1])) !== null) cells.push(stripTags(tdm[1]));
        if (cells.length) rows.push(cells);
      }
      tables.push({ attrs, rows });
    }
    return tables;
  }

  function extractFloorWiseDataFromHtml(html, upicNo) {
    const tables = extractTablesFromHtml(html);
    const floorDataByYear = {};
    const passbookRows = [];

    for (const tbl of tables) {
      if (tbl.rows.length < 2) continue;
      const hdr = tbl.rows[0].map((c) => c.toLowerCase());
      const hdrText = hdr.join(' ');
      if (hdrText.includes('uav') || (hdrText.includes('floor') && hdrText.includes('area'))) {
        const idx = (kw) => hdr.findIndex((h) => h.includes(kw));
        const iYr = idx('year'), iFl = idx('floor'), iUav = idx('uav'), iArea = idx('area');
        const iUse = idx('use'), iStr = idx('struct'), iOcc = idx('occ'), iAge = idx('age'), iAv = idx('annual') >= 0 ? idx('annual') : idx('av');
        for (const r of tbl.rows.slice(1)) {
          if (r.length < 4) continue;
          const yr = iYr >= 0 ? normalizeYearForColumn(r[iYr]) : '2025-2026';
          if (!floorDataByYear[yr]) floorDataByYear[yr] = [];
          floorDataByYear[yr].push({
            floor: normalizeFloorDesignation(iFl >= 0 ? r[iFl] : 'GF'),
            uav: parseFloat(String(iUav >= 0 ? r[iUav] : 0).replace(/,/g, '')) || 0,
            covered_area: parseFloat(String(iArea >= 0 ? r[iArea] : 0).replace(/,/g, '')) || 0,
            use_factor: parseFloat(iUse >= 0 ? r[iUse] : 1) || 1,
            structure_factor: parseFloat(iStr >= 0 ? r[iStr] : 1) || 1,
            occupancy_factor: parseFloat(iOcc >= 0 ? r[iOcc] : 1) || 1,
            age_factor: parseFloat(iAge >= 0 ? r[iAge] : 1) || 1,
            av: parseFloat(String(iAv >= 0 ? r[iAv] : 0).replace(/,/g, '')) || 0,
          });
        }
      } else if (hdrText.includes('receipt') || (hdrText.includes('paid') && hdrText.includes('year'))) {
        const iYr = hdr.findIndex((h) => h.includes('year') || h.includes('fy'));
        const iAmt = hdr.findIndex((h) => h.includes('amount') || h.includes('paid') || h.includes('tax'));
        const iRec = hdr.findIndex((h) => h.includes('receipt'));
        for (const r of tbl.rows.slice(1)) {
          const yr = iYr >= 0 ? normalizeYearForColumn(r[iYr]) : '';
          const amt = iAmt >= 0 ? parseFloat(String(r[iAmt]).replace(/,/g, '')) || 0 : 0;
          if (yr) passbookRows.push({ year: yr, amount: amt, receipt: iRec >= 0 ? r[iRec] : '' });
        }
      }
    }

    const ptrData = { upic_no: strVal(upicNo).toUpperCase(), floor_data_by_year: floorDataByYear };
    const maxArea = calculateMaxCoveredArea(ptrData);
    const avVariation = calculateAvVariation(ptrData);
    const stringified = stringifyPtrData(ptrData);
    return { ptrData, passbookRows, maxCoveredArea: maxArea, avVariation, stringified };
  }

  function validateExtractedDataWithPassbook(ptrData, passbookRows) {
    const ptrYears = Object.keys((ptrData && ptrData.floor_data_by_year) || {}).filter((y) => /^20\d{2}-20\d{2}$/.test(y));
    const paidYears = [...new Set((passbookRows || []).filter((p) => p.amount > 0).map((p) => normalizeYearForColumn(p.year)))];
    const missingInPassbook = ptrYears.filter((y) => !paidYears.includes(y));
    const extraInPassbook = paidYears.filter((y) => !ptrYears.includes(y));
    return {
      ptrYears: ptrYears.sort(),
      paidYears: paidYears.sort(),
      missingInPassbook,
      extraInPassbook,
      isConsistent: missingInPassbook.length === 0,
    };
  }

  // =========================================================================
  // B9: Message Sheet Preview (whatsapp.py L1332, L2179)
  // =========================================================================
  function isAlreadySentStatus(val) {
    const s = strVal(val).toLowerCase();
    if (!s || s.includes('failed')) return false;
    return /\d/.test(s) && /[-:/]/.test(s);
  }

  function renderMessageTemplate(template, row) {
    return String(template || '').replace(/\{([^}]+)\}/g, (_, key) => {
      const k = key.trim();
      if (k in row) return strVal(row[k]);
      const ci = Object.keys(row).find((c) => c.toLowerCase() === k.toLowerCase());
      return ci ? strVal(row[ci]) : '';
    });
  }

  function buildMessagePreview(tbl, opts) {
    opts = opts || {};
    const phoneCol = opts.phoneCol || tbl.cols.find((c) => /phone|mobile|contact/i.test(c)) || 'Mobile No.';
    const msgCol = opts.messageCol || tbl.cols.find((c) => /message|msg|text/i.test(c)) || null;
    const statusCol = opts.statusCol || tbl.cols.find((c) => /status/i.test(c)) || 'Status';
    const template = opts.template || '';

    const rows = tbl.rows.map((r, i) => {
      const phone = strVal(r[phoneCol]).replace(/[^\d+]/g, '');
      const status = strVal(r[statusCol]);
      const alreadySent = isAlreadySentStatus(status);
      const message = template ? renderMessageTemplate(template, r) : (msgCol ? strVal(r[msgCol]) : '');
      const validPhone = phone.length >= 10;
      const state = alreadySent ? 'Already sent (skip)' : !validPhone ? 'Invalid phone' : !message ? 'Empty message' : 'Ready';
      return {
        Row: i + 1,
        UPIC: strVal(r['UPIC No.'] || r.UPIC || ''),
        Phone: phone,
        Message: message,
        Status: status,
        State: state,
      };
    });
    return {
      cols: ['Row', 'UPIC', 'Phone', 'Message', 'Status', 'State'],
      rows,
      stats: {
        total: rows.length,
        ready: rows.filter((x) => x.State === 'Ready').length,
        skipped: rows.filter((x) => x.State === 'Already sent (skip)').length,
        invalid: rows.filter((x) => x.State === 'Invalid phone' || x.State === 'Empty message').length,
      },
    };
  }

  function ensureCols(tbl, newCols) {
    for (const c of newCols) {
      if (!tbl.cols.includes(c)) tbl.cols.push(c);
    }
    for (const r of tbl.rows) {
      for (const c of newCols) {
        if (!(c in r)) r[c] = '';
      }
    }
    return tbl;
  }

  function addPtrColumnsToTable(tbl, startYear = 19, endYear = 26) {
    const suffixes = ['F', 'UAV', 'CA', 'UF', 'SF', 'OF', 'AF', 'AV'];
    const cols = [];
    for (let y = startYear; y <= endYear; y++) {
      const yc = `${y}-${y + 1}`;
      for (const s of suffixes) cols.push(`${yc}_${s}`);
    }
    for (const yc of ['20-21', '21-22', '22-23', '23-24', '24-25', '25-26']) {
      for (const s of suffixes) cols.push(`SU_${yc}_${s}`);
    }
    for (const yc of ['16-17', '17-18', '18-19', '19-20', '20-21', '21-22', '22-23']) {
      for (const s of suffixes) cols.push(`SM_${yc}_${s}`);
    }
    return ensureCols(tbl, cols);
  }

  function addPassbookColumnsToTable(tbl) {
    const cols = [
      'Total_Payments', 'Paid_Years', 'Missing_Years', 'Has_Amnesty_Only',
      'Latest_Original_Year', 'Amnesty_Scheme', 'Amnesty_Receipt',
      'Amnesty_Amount', 'Duplicate_Payments',
    ];
    for (let y = 2020; y <= 2025; y++) {
      cols.push(`Year_${y}_Status`, `Year_${y}_Amount`);
    }
    return ensureCols(tbl, cols);
  }

  const api = {
    normalizeYearForColumn, normalizeFloorDesignation, cleanFactorValue,
    calculateMaxCoveredArea, calculateAvVariation, stringifyPtrData,
    extractFloorWiseDataFromHtml, validateExtractedDataWithPassbook,
    addPtrColumnsToTable, addPassbookColumnsToTable,
    isAlreadySentStatus, renderMessageTemplate, buildMessagePreview,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PtrCore = api;
})(typeof self !== 'undefined' ? self : this);
