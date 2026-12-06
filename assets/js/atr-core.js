/*
 * atr-core.js — client-side port of the ATR merge chain in excel.py:
 *   TaxProcessor.merge_tax, NoticeProcessor.merge_notices,
 *   GeotagProcessor.merge_geotag, ATRProcessor.merge_atr / preserve_column_values,
 *   plus ExcelBase.aggregate_* and ExcelDedupe.dedupe_property_addresses.
 *
 * Pure logic, no DOM. Works in the page and in Node (tests).
 * A table is { cols: string[], rows: object[] }; a blank cell is null or ''.
 * Quirks of the original are kept on purpose (see the "QUIRK" comments) so
 * the output matches the Python module cell for cell.
 */
(function (root) {
  'use strict';
  const TC = (typeof module !== 'undefined' && module.exports) ? require('./core.js') : root.TaxCore;
  const fuzz = TC.fuzz;

  // ---------------------------------------------------------------- basics
  const PY_WS = new RegExp('[\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]+');
  const PY_WS_G = new RegExp(PY_WS.source, 'g');
  const pad = (n, w) => String(n).padStart(w || 2, '0');
  const isNull = (v) => v === null || v === undefined || (typeof v === 'number' && isNaN(v));
  const pyStrip = (s) => s.replace(new RegExp('^' + PY_WS.source), '').replace(new RegExp(PY_WS.source + '$'), '');
  const pySplitWs = (s) => s.split(PY_WS).filter(Boolean);
  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\\-]/g, '\\$&');

  /** A date read from a sheet or parsed from text. Time-zone free. */
  class PyDate {
    constructor(y, m, d, H, M, S) { this.y = y; this.m = m; this.d = d; this.H = H || 0; this.M = M || 0; this.S = S || 0; }
    toString() { return `${pad(this.y, 4)}-${pad(this.m)}-${pad(this.d)} ${pad(this.H)}:${pad(this.M)}:${pad(this.S)}`; }
    fmt(f) {
      return f === 'dmy-' ? `${pad(this.d)}-${pad(this.m)}-${pad(this.y, 4)}`
        : f === 'dmy/' ? `${pad(this.d)}/${pad(this.m)}/${pad(this.y, 4)}`
        : `${pad(this.y, 4)}-${pad(this.m)}-${pad(this.d)}`;
    }
    key() { return this.y * 10000 + this.m * 100 + this.d; }
  }
  const validDate = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mkDate = (y, m, d, H, M, S) => (validDate(y, m, d) ? new PyDate(y, m, d, H, M, S) : null);

  // ---------------------------------------------------------------- reading
  /** Read workbook bytes (xlsx / xls / csv). Returns { sheetNames, aoa(name) }. */
  function readWorkbook(XLSX, buf) {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    const binary = (u8[0] === 0x50 && u8[1] === 0x4b) || (u8[0] === 0xd0 && u8[1] === 0xcf);
    let wb;
    if (binary) wb = XLSX.read(u8, { type: 'array', cellNF: true, cellDates: false });
    else {
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(u8); }
      catch (e) { text = new TextDecoder('windows-1252').decode(u8); }
      wb = XLSX.read(text.replace(/^﻿/, ''), { type: 'string', cellNF: true, cellDates: false });
    }
    const cache = {};
    return {
      sheetNames: wb.SheetNames.slice(),
      aoa(name) {
        const key = name == null ? wb.SheetNames[0] : name;
        if (cache[key]) return cache[key];
        const ws = wb.Sheets[key];
        if (!ws) throw new Error('Sheet "' + key + '" not found');
        cache[key] = sheetToAoa(XLSX, ws);
        return cache[key];
      },
    };
  }

  function sheetToAoa(XLSX, ws) {
    if (!ws['!ref']) return [];
    const r = XLSX.utils.decode_range(ws['!ref']);
    const out = [];
    for (let R = r.s.r; R <= r.e.r; R++) {
      const row = new Array(r.e.c - r.s.c + 1).fill(null);
      for (let C = r.s.c; C <= r.e.c; C++) {
        const c = ws[XLSX.utils.encode_cell({ r: R, c: C })];
        if (!c) continue;
        let v = null;
        if (c.t === 'n') {
          if (c.z && XLSX.SSF.is_date(c.z) && c.v > 0) {
            const p = XLSX.SSF.parse_date_code(c.v);
            v = p ? new PyDate(p.y, p.m, p.d, p.H, p.M, Math.round(p.S)) : c.v;
          } else v = c.v;
        } else if (c.t === 'd') {
          const d = c.v; v = new PyDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds());
        } else if (c.t === 's') v = c.v;
        else if (c.t === 'b') v = !!c.v;
        out.push; row[C - r.s.c] = v;
      }
      out.push(row);
    }
    return out;
  }

  /** pandas.read_excel(header=h): header names, "Unnamed: n", ".1" suffixes, all-empty rows kept. */
  function tableFromAoa(aoa, h) {
    h = h || 0;
    if (aoa.length <= h) return { cols: [], rows: [], floatCols: new Set() };
    const hdr = aoa[h];
    const width = Math.max(hdr.length, ...aoa.slice(h + 1).map((r) => r.length), 0);
    const cols = [], seen = new Map();
    for (let i = 0; i < width; i++) {
      let name = isNull(hdr[i]) || hdr[i] === '' ? 'Unnamed: ' + i : String(hdr[i] instanceof PyDate ? hdr[i].toString() : hdr[i]);
      if (seen.has(name)) { const n = seen.get(name); seen.set(name, n + 1); name = name + '.' + (n + 1); } else seen.set(name, 0);
      cols.push(name);
    }
    const rows = aoa.slice(h + 1).map((r) => { const o = {}; cols.forEach((c, i) => { o[c] = r[i] === undefined ? null : r[i]; }); return o; });
    return { cols, rows, floatCols: floatColumns(cols, rows) };
  }

  /** Columns pandas would hold as float64 (numbers only, with blanks or fractions). */
  function floatColumns(cols, rows) {
    const set = new Set();
    for (const c of cols) {
      let nums = 0, other = 0, nulls = 0, frac = false;
      for (const r of rows) {
        const v = r[c];
        if (isNull(v) || v === '') nulls++;
        else if (typeof v === 'number') { nums++; if (!Number.isInteger(v)) frac = true; }
        else other++;
      }
      if (nums && !other && (nulls || frac)) set.add(c);
    }
    return set;
  }

  /** str(value) as pandas would show it; null for NaN. */
  function pyStr(v, isFloat) {
    if (isNull(v)) return null;
    if (v instanceof PyDate) return v.toString();
    if (typeof v === 'boolean') return v ? 'True' : 'False';
    if (typeof v === 'number') return (isFloat && Number.isInteger(v)) ? v + '.0' : String(v);
    return String(v);
  }
  const normText = (v) => (v === null || v === undefined ? '' : String(v).trim().replace(PY_WS_G, ' ').trim());

  // ---------------------------------------------------------------- ExcelBase
  function wardFilter(tbl, wardList) {
    if (!tbl.cols.includes('Ward')) throw new Error('No "Ward" column in this file');
    const rows = [];
    for (const r of tbl.rows) {
      const w = isNull(r.Ward) ? '' : String(r.Ward);
      for (const piece of w.split('\n')) rows.push(Object.assign({}, r, { Ward: pyStrip(piece) }));
    }
    const all = [...new Set(rows.map((r) => r.Ward).filter((w) => w !== ''))];
    let out = rows;
    if (wardList && wardList.length) {
      const re = new RegExp(wardList.map(escapeRe).join('|'), 'i');
      out = rows.filter((r) => re.test(r.Ward));
    }
    return { table: { cols: tbl.cols, rows: out, floatCols: tbl.floatCols }, allWards: all };
  }

  function aggregateTextValues(values) {
    const seen = new Set(), res = [];
    for (const v of values) {
      if (isNull(v)) continue;
      const s = pyStrip(String(v));
      if (s && s !== '0' && s !== 'nan') {
        const n = s.toUpperCase().replace(PY_WS_G, '');
        if (!seen.has(n)) { seen.add(n); res.push(s); }
      }
    }
    return res.join('\n');
  }

  const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  function dedupeAddresses(addr, threshold) {
    threshold = threshold == null ? 88 : threshold;
    if (isNull(addr) || addr === '') return '';
    const parts = String(addr).split('\n').filter((p) => pyStrip(p)).map((p) => TC.normalizeAddress(p, false));
    if (!parts.length) return '';
    const uniq = [], seen = new Set();
    for (const p of parts) { const n = pyStrip(p).toUpperCase(); if (n && !seen.has(n)) { seen.add(n); uniq.push(p); } }
    if (uniq.length <= 1) return uniq[0] || '';
    const sorted = uniq.slice().sort((a, b) => (b.length - a.length) || cmpStr(a, b));
    const kept = [];
    const nums = (s) => new Set(s.match(/\d+/g) || []);
    for (const a of sorted) {
      if (!kept.length) { kept.push(a); continue; }
      let best = null, bs = -1;
      for (const k of kept) {
        const s = Math.max(fuzz.tokenSetRatio(a, k), fuzz.partialRatio(a, k));
        if (s > bs) { bs = s; best = k; }
      }
      let score = bs;
      const an = nums(a), mn = nums(best);
      if (an.size && mn.size) {
        let common = 0; for (const x of an) if (mn.has(x)) common++;
        const ov = (common / Math.min(an.size, mn.size)) * 100;
        if (ov > 70) score = Math.max(score, ov);
      }
      if (score >= threshold) continue;
      kept.push(a);
    }
    kept.sort((a, b) => (b.length - a.length) || cmpStr(a, b));
    return kept.join('\n');
  }

  function aggregateAddresses(values) {
    const list = [];
    for (const v of values) {
      if (isNull(v)) continue;
      const s = pyStrip(String(v));
      if (s && s !== '0' && s !== 'nan') list.push(s);
    }
    return list.length ? dedupeAddresses(list.join('\n')) : '';
  }

  function toNumeric(v) {
    if (typeof v === 'number') return isNaN(v) ? null : v;
    if (isNull(v)) return null;
    const s = String(v).trim();
    return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s) ? Number(s) : null;
  }

  function groupBy(rows, key) {
    const m = new Map();
    rows.forEach((r, i) => { const k = r[key]; if (!m.has(k)) m.set(k, []); m.get(k).push(i); });
    return [...m.keys()].sort(cmpStr).map((k) => [k, m.get(k)]);
  }

  // ---------------------------------------------------------------- FY labels
  function currentFyShort(now) {
    // India time, regardless of the device's zone
    const ist = new Date((now || new Date()).getTime() + 5.5 * 3600 * 1000);
    const y = ist.getUTCMonth() + 1 >= 4 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
    return `${String(y).slice(2)}-${String(y + 1).slice(2)}`;
  }
  const YEARS = []; for (let y = 2004; y <= 2026; y++) YEARS.push(`${String(y).slice(2)}-${String(y + 1).slice(2)}`);

  // ---------------------------------------------------------------- A1 merge_tax
  const TAX_RENAME = {
    Contact: 'Mobile No.', UPIC: 'UPIC No.', Address: 'Property Address', 'Amnesty Scheme': 'Scheme Type',
    'tax Received': 'Tax Received', 'Owner Mobile No.': 'Mobile No.', 'Property Adress': 'Property Address',
    'Tax Paid for Year': 'Tax Paid For Year',
  };
  const headerRowFor = (kind, ext) => (kind === 'xlsx' || kind === 'csv' || kind === 'tax_hq' ? 1 : kind === 'suniyo' ? (ext === 'csv' ? 0 : 1) : 0);

  /** TaxProcessor.process_tax_file on already-read cells. */
  function processTaxFile(aoa, kind, ext, wardList, suniyoLabel) {
    const t = tableFromAoa(aoa, headerRowFor(kind, ext));
    let rows = t.rows.filter((r) => t.cols.some((c) => !isNull(r[c]) && r[c] !== ''));
    // clean column names
    const map = {};
    const cols = t.cols.map((c) => { const n = pyStrip(c.replace(PY_WS_G, ' ')); map[c] = n; return n; });
    const fl = new Set([...t.floatCols].map((c) => map[c]));
    rows = rows.map((r) => { const o = {}; t.cols.forEach((c) => { o[map[c]] = r[c]; }); return o; });
    const rename = Object.assign({}, TAX_RENAME);
    if (kind === 'samriddhi') rename['Tax Paid'] = 'Samriddhi 22-23';
    else if (kind === 'suniyo') rename['Tax Paid'] = 'Suniyo ' + (suniyoLabel || currentFyShort());
    let cur = cols.slice();
    for (const [from, to] of Object.entries(rename)) {
      if (to && cur.includes(from)) {
        cur = cur.map((c) => (c === from ? to : c));
        rows.forEach((r) => { r[to] = r[from]; delete r[from]; });
        if (fl.has(from)) { fl.delete(from); fl.add(to); }
      }
    }
    // stringify like pandas, then Mobile No. clean-up
    rows.forEach((r) => { for (const c of cur) r[c] = pyStr(r[c], fl.has(c)); });
    if (cur.includes('Mobile No.')) {
      rows.forEach((r) => {
        let m = r['Mobile No.'] === null ? 'nan' : r['Mobile No.'];
        m = m.replace(/\.0+$/, '').replace(/e\+.*$/, '');
        r['Mobile No.'] = pyStrip(m);
      });
    }
    const f = wardFilter({ cols: cur, rows, floatCols: new Set() }, wardList);
    f.table.rows.forEach((r) => { for (const c of cur) r[c] = normText(r[c]); });
    return f.table;
  }

  /**
   * files: [{ name, kind, ext, aoa }]. Returns { table, warnings, skipped }.
   * opts: { wardList, suniyoLabel }
   */
  function mergeTax(files, opts) {
    opts = opts || {};
    const warnings = [], skipped = [];
    const parts = [];
    for (const f of files) {
      try { parts.push(processTaxFile(f.aoa, f.kind, f.ext, opts.wardList, opts.suniyoLabel)); }
      catch (e) { skipped.push({ name: f.name, reason: e.message }); }
    }
    if (!parts.length) throw new Error('None of the tax files could be read.' + (skipped[0] ? ' ' + skipped[0].reason : ''));
    // concat: union of columns in order of first appearance
    const cols = [];
    parts.forEach((p) => p.cols.forEach((c) => { if (!cols.includes(c)) cols.push(c); }));
    const rows = [];
    parts.forEach((p) => p.rows.forEach((r) => { const o = {}; cols.forEach((c) => { o[c] = c in r ? r[c] : null; }); rows.push(o); }));
    if (!cols.includes('UPIC No.') || !cols.includes('Tax Paid For Year')) {
      throw new Error('Missing required columns: UPIC No. / Tax Paid For Year');
    }
    rows.forEach((r) => {
      r['UPIC No.'] = pyStrip(r['UPIC No.'] === null ? 'nan' : String(r['UPIC No.'])).toUpperCase();
      r['Tax Paid For Year'] = pyStrip(r['Tax Paid For Year'] === null ? 'nan' : String(r['Tax Paid For Year']));
    });
    const schemeAll = ['Samriddhi 22-23'].concat(cols.filter((c) => /^Suniyo \d\d-\d\d$/.test(c)).sort());
    const numCols = ['Tax Received'].concat(schemeAll);
    rows.forEach((r) => numCols.forEach((c) => { if (cols.includes(c)) r[c] = toNumeric(r[c]) || 0; }));
    // year columns from "Tax Paid For Year"
    rows.forEach((r) => {
      YEARS.forEach((y) => { r[y] = 0; });
      const yf = r['Tax Paid For Year'], amt = r['Tax Received'] || 0;
      if (yf && yf.includes('-')) {
        const s = parseInt(yf.split('-')[0], 10);
        if (/^\s*[+-]?\d+\s*$/.test(yf.split('-')[0])) {
          const ys = `${String(s).slice(2)}-${String(s + 1).slice(2)}`;
          if (YEARS.includes(ys) && amt > 0) r[ys] = amt;
        }
      }
    });
    const textCols = ['Owner Name', 'Property Address', 'Colony', 'Ward', 'Mobile No.', 'Scheme Type', 'Property Type',
      'Total Area(sq m)', 'Occupancy Factor', 'Use Factor'].filter((c) => cols.includes(c));
    const schemeCols = schemeAll.filter((c) => cols.includes(c));
    const out = [];
    for (const [upic, idx] of groupBy(rows, 'UPIC No.')) {
      const o = { 'UPIC No.': upic };
      for (const c of textCols) {
        const vals = idx.map((i) => rows[i][c]);
        o[c] = c === 'Property Address' ? aggregateAddresses(vals) : aggregateTextValues(vals);
      }
      YEARS.forEach((y) => { o[y] = idx.reduce((a, i) => a + rows[i][y], 0); });
      schemeCols.forEach((c) => { o[c] = idx.reduce((a, i) => a + rows[i][c], 0); });
      out.push(o);
    }
    const yearCols = YEARS.slice();
    out.forEach((o) => { o.Total = yearCols.concat(schemeCols).reduce((a, c) => a + o[c], 0); });
    if (textCols.includes('Mobile No.')) {
      out.forEach((o) => { o['Mobile No.'] = pyStrip(String(o['Mobile No.']).split('\n')[0]); });
      const sets = new Map();
      out.forEach((o) => { if (!sets.has(o['Mobile No.'])) sets.set(o['Mobile No.'], new Set()); sets.get(o['Mobile No.']).add(o['UPIC No.']); });
      out.forEach((o) => { o['UPIC Count'] = sets.get(o['Mobile No.']).size; });
    }
    const order = ['UPIC No.', 'Owner Name', 'Mobile No.', 'UPIC Count', 'Property Address', 'Colony', 'Ward', 'Total Area(sq m)',
      'Property Type', 'Occupancy Factor', 'Use Factor', 'Scheme Type'].concat(yearCols, schemeCols, ['Total']);
    const have = order.filter((c) => out.length && c in out[0]);
    let final = out.map((o, i) => { const r = { 'S. No.': i + 1 }; have.forEach((c) => { r[c] = (o[c] === 0 || o[c] === undefined) ? '' : o[c]; }); return r; });
    if (opts.wardList && opts.wardList.length && have.includes('Ward')) {
      const re = new RegExp(opts.wardList.map(escapeRe).join('|'), 'i');
      final = final.filter((r) => re.test(r.Ward));
    }
    return { table: { cols: ['S. No.'].concat(have), rows: final }, warnings, skipped };
  }

  // ---------------------------------------------------------------- A2 merge_notices
  /** NoticeProcessor.read_fy_file: skip row 0, row 1 is the header, blanks become ''. */
  function readFyFile(aoa, fy) {
    if (aoa.length < 2) return { cols: [], rows: [] };
    const hdr = aoa[1].map((v) => (isNull(v) ? '' : v instanceof PyDate ? v.toString() : String(v)));
    const cols = hdr.slice();
    const rows = aoa.slice(2).map((r) => {
      const o = {};
      cols.forEach((c, i) => { o[c] = isNull(r[i]) ? '' : r[i]; });
      o.FY = fy;
      return o;
    });
    if (!cols.includes('FY')) cols.push('FY');
    return { cols, rows };
  }

  const SAM_CAT = {
    'DEFICIENCY ISSUENCES (SAMARIDDHI 2022-2023)': 'DEFICIENCY',
    'NOC APPROVAL ISSUENCES (SAMARIDDHI 2022-2023)WHERE NO DEFICIENCY ISSUED': 'NOC',
  };
  function readSamridhiFile(aoa) {
    const t = tableFromAoa(aoa, 0);
    if (!t.cols.includes('Notice Category')) throw new Error('No "Notice Category" column in the Samriddhi file');
    const fl = t.floatCols;
    // pd.to_datetime on the column: the format of the first text value is applied to all text values
    const firstTxt = t.rows.map((r) => r['Issue Date']).find((v) => typeof v === 'string' && v.trim() !== '');
    const dfmt = firstTxt ? inferDateFormat(firstTxt.trim()) : null;
    const strCols = ['S.No', 'UPIC No.', 'Notice No', 'Notice Category', 'Owner Name', 'Ward', 'Status Description'];
    const rows = t.rows.map((r) => {
      const o = {};
      for (const c of t.cols) o[c] = isNull(r[c]) ? '' : r[c];
      const cat = pyStr(r['Notice Category'], fl.has('Notice Category'));
      if (cat !== null && SAM_CAT[cat]) o['Notice Category'] = SAM_CAT[cat];
      for (const c of strCols) if (t.cols.includes(c)) { const s = pyStr(r[c], fl.has(c)); o[c] = c === 'Notice Category' ? (SAM_CAT[s] || (s === null ? 'nan' : s)) : (s === null ? 'nan' : s); }
      // QUIRK: blanks in the string columns become the text "nan", as astype(str) does after fillna('')
      for (const c of strCols) if (t.cols.includes(c) && (r[c] === null || r[c] === undefined)) o[c] = '';
      if (t.cols.includes('Issue Date')) {
        const iv = r['Issue Date'];
        let d = null;
        if (iv instanceof PyDate) d = iv;
        else if (typeof iv === 'string' && iv.trim() !== '') d = dfmt ? applyDateFormat(iv.trim(), dfmt) : null;
        else if (typeof iv === 'number') d = parseAnyDate(iv);
        o['Issue Date'] = d || new PyDate(1990, 1, 1);
      }
      return o;
    });
    return { cols: t.cols.slice(), rows };
  }

  // ---- date parsing helpers (pandas / dateutil behaviour that matters here)
  /** pd.to_datetime(x, errors='coerce') with no format hint, for single values. */
  function parseAnyDate(v) {
    if (v instanceof PyDate) return v;
    if (isNull(v) || v === '') return null;
    if (typeof v === 'number') { const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000); return new PyDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
    return parseMixedDayfirst(String(v), false);
  }
  /** pd.to_datetime(s, format='mixed', dayfirst=True) for digit/sep dates; null when it fails. */
  function parseMixedDayfirst(s, dayfirst) {
    s = s.trim();
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
    if (m) {
      const y = +m[1], a = +m[2], b = +m[3];
      let mo, d;
      if (dayfirst) { if (b <= 12) { d = a; mo = b; } else { mo = a; d = b; } } else { mo = a; d = b; }
      return mkDate(y, mo, d, +m[4] || 0, +m[5] || 0, +m[6] || 0);
    }
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
    if (m) {
      let a = +m[1], b = +m[2], y = +m[3];
      if (m[3].length === 2) y += y < 69 ? 2000 : 1900;
      let d, mo;
      if (dayfirst) { d = a; mo = b; if (mo > 12 && d <= 12) { d = b; mo = a; } } else { mo = a; d = b; if (mo > 12 && d <= 12) { mo = b; d = a; } }
      return mkDate(y, mo, d, +m[4] || 0, +m[5] || 0, +m[6] || 0);
    }
    return null;
  }
  function parseStrict(s, fmt) { // fmt: 'dmy-' | 'dmy/'  (exact dd?mm?yyyy)
    const sep = fmt === 'dmy-' ? '-' : '/';
    const m = s.match(new RegExp('^(\\d{2})\\' + sep + '(\\d{2})\\' + sep + '(\\d{4})$'));
    return m ? mkDate(+m[3], +m[2], +m[1]) : null;
  }

  /** The notices format_date(): returns the cell text. */
  function formatNoticeDate(raw, column, opts) {
    if (raw === '' || raw === 'NaT') return '';
    const dashCol = column === 'NOC' || column === 'Deficiency';
    let s = raw;
    if (s.includes('-')) {
      if (/^\d{2}-\d{2}-\d{4}$/.test(s)) return dashCol ? s : s.replace(/-/g, '/');
      s = s.replace(/-/g, '/');
    }
    // QUIRK: ISO timestamps are parsed day-first, so 2024-03-01 reads as 3 Jan 2024.
    const dt = parseMixedDayfirst(s, !(opts && opts.fixIsoSwap) || !/^\d{4}\//.test(s));
    if (dt) {
      if (dt.y <= 1990) return '';
      return dt.fmt(dashCol ? 'dmy-' : 'dmy/');
    }
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) { const d2 = parseStrict(s, 'dmy/'); return d2 ? d2.fmt(dashCol ? 'dmy-' : 'dmy/') : s; }
    if (/^\d{2}-\d{2}-\d{4}$/.test(s)) return dashCol ? s : s.replace(/-/g, '/');
    return s;
  }
  const dateSortKey = (s) => { const d = parseStrict(s.replace(/-/g, '/'), 'dmy/'); return d ? d.key() : -1; };

  const NOTICE_TYPES = {
    Deficiency: 'DEFICIENCY', NOC: 'NOC', '123D': 'U/S 123 D', '175': 'U/S 175', '123AB': 'U/S 123 A/B',
    'Reminder 123D': 'REMINDER U/S 123 D', 'Reminder 123AB': 'REMINDER U/S 123 A/B',
    'DEMAND NOTICE': 'DEMAND NOTICE', 'REMINDER DEMAND NOTICE': 'REMINDER DEMAND NOTICE',
  };
  const NOTICE_DATE_COLS = ['123D', '123AB', 'Reminder 123D', 'Reminder 123AB', 'DEMAND NOTICE', '175', 'REMINDER DEMAND NOTICE', 'Deficiency', 'NOC'];
  const NOTICE_ORDER = ['S. No.', 'UPIC No.', 'FY', 'Owner Name', 'Notice No', 'Notice Category', 'Ward', 'Colony', 'Property Address',
    '123D', '123AB', '175', 'Reminder 123D', 'Reminder 123AB', 'DEMAND NOTICE', 'REMINDER DEMAND NOTICE', 'Deficiency', 'NOC',
    'Under Filer', 'Non-Filer Year', 'Status Description'];

  const lowerCmp = (a, b) => cmpStr(a.toLowerCase(), b.toLowerCase()) || cmpStr(a, b);

  function formatYearRange(yr) { // column=None as called by sort_year_ranges
    if (!yr) return '';
    if (/^\d{4}-\d{4}/.test(yr)) return yr;
    const m = yr.match(/^(\d{2})-(\d{2})/);
    if (m) return `${parseInt(m[1], 10)}-${parseInt(m[2], 10)}`;
    const p = yr.split('-');
    if (p.length === 2 && p[0].length === 4 && p[1].length === 4) return `${parseInt(p[0].slice(2), 10)}-${parseInt(p[1].slice(2), 10)}`;
    return yr;
  }
  function sortYearRanges(x) {
    if (!x) return '';
    const parts = x.replace(/\|/g, ',').split(',').map(pyStrip).filter(Boolean);
    const full = parts.map(formatYearRange);
    const key = (y) => (y.includes('-') ? (parseInt(y.split('-')[0], 10) || 0) : 0);
    return full.map((y, i) => [y, i]).sort((a, b) => key(a[0]) - key(b[0]) || a[1] - b[1]).map((p) => p[0]).join(', ');
  }

  /**
   * fyFiles: [{ fy: '22-23', aoa }], samridhiAoa optional.
   * opts: { wardList, fixIsoSwap }
   */
  function mergeNotices(fyFiles, samridhiAoa, opts) {
    opts = opts || {};
    const skipped = [];
    const frames = [];
    const sorted = fyFiles.slice().sort((a, b) => cmpStr(b.fy, a.fy)); // newest first, as the original
    for (const f of sorted) {
      try {
        const t = readFyFile(f.aoa, f.fy);
        frames.push(wardFilter(t, opts.wardList).table);
      } catch (e) { skipped.push({ name: 'Notices ' + f.fy, reason: e.message }); }
    }
    if (samridhiAoa) {
      try { frames.push(wardFilter(readSamridhiFile(samridhiAoa), opts.wardList).table); }
      catch (e) { skipped.push({ name: 'Samriddhi status', reason: e.message }); }
    }
    if (!frames.length) throw new Error('None of the notice files could be read.' + (skipped[0] ? ' ' + skipped[0].reason : ''));
    const cols = [];
    frames.forEach((p) => p.cols.forEach((c) => { if (!cols.includes(c)) cols.push(c); }));
    if (!cols.includes('UPIC No.')) throw new Error('No "UPIC No." column in the notice files');
    if (!cols.includes('Issue Date') || !cols.includes('Notice Category')) throw new Error('The notice files need "Issue Date" and "Notice Category" columns');
    let rows = [];
    frames.forEach((p) => p.rows.forEach((r) => { const o = {}; cols.forEach((c) => { o[c] = c in r ? r[c] : ''; }); rows.push(o); }));
    for (const [col, typ] of Object.entries(NOTICE_TYPES)) {
      rows.forEach((r) => { r[col] = String(r['Notice Category']) === typ ? r['Issue Date'] : ''; });
    }
    const drop = new Set(['S.No', 'Zone', 'Issue Date', 'Due Date', 'Notice Amount in Rs.']);
    const keep = cols.filter((c) => !drop.has(c)).concat(Object.keys(NOTICE_TYPES).filter((c) => !cols.includes(c)));
    const strRows = rows.map((r) => { const o = {}; keep.forEach((c) => { const v = r[c]; o[c] = v === '' || v === null || v === undefined ? '' : v instanceof PyDate ? v.toString() : (typeof v === 'number' ? String(v) : String(v)); }); return o; });
    // melt + drop_duplicates + pivot with default aggregation
    const valueCols = keep.filter((c) => c !== 'UPIC No.');
    const piv = new Map();
    for (const r of strRows) {
      const u = r['UPIC No.'];
      if (!piv.has(u)) piv.set(u, new Map());
      const m = piv.get(u);
      for (const c of valueCols) {
        if (!m.has(c)) m.set(c, new Set());
        m.get(c).add(pySplitWs(r[c]).join(' '));
      }
    }
    const upics = [...piv.keys()].sort(cmpStr);
    const outCols = NOTICE_ORDER.filter((c) => c === 'S. No.' || c === 'UPIC No.' || valueCols.includes(c));
    const out = upics.map((u, i) => {
      const o = { 'S. No.': i + 1, 'UPIC No.': u };
      for (const c of outCols) {
        if (c === 'S. No.' || c === 'UPIC No.') continue;
        let cell = [...piv.get(u).get(c)].sort(cmpStr).join('\n'); // QUIRK: every column takes the default branch
        if (NOTICE_DATE_COLS.includes(c)) {
          let arr = cell.split('\n').map(pyStrip).filter(Boolean).map((d) => formatNoticeDate(d, c, opts));
          arr = arr.map((d, k) => [d, k]).sort((a, b) => dateSortKey(b[0]) - dateSortKey(a[0]) || a[1] - b[1]).map((p) => p[0]);
          cell = arr.join('\n').replace(/NaT/g, '').replace(/\n\n+/g, '\n').trim();
          const set = [...new Set(cell.split('\n').map(pyStrip).filter(Boolean))];
          cell = set.map((d, k) => [d, k]).sort((a, b) => dateSortKey(b[0]) - dateSortKey(a[0]) || a[1] - b[1]).map((p) => p[0]).join('\n');
        } else if (c === 'Under Filer' || c === 'Non-Filer Year') {
          const pieces = cell.split('|').map(pyStrip).filter(Boolean).join(', ');
          cell = sortYearRanges(pieces);
        } else if (c === 'FY') {
          cell = [...new Set(cell.split('\n').map(pyStrip).filter(Boolean))].sort(cmpStr).reverse().join('\n');
        } else if (['Property Address', 'Colony', 'Owner Name', 'Notice No', 'Notice Category', 'Status Description', 'Ward'].includes(c)) {
          cell = [...new Set(cell.split('\n').map(pyStrip).filter(Boolean))].sort(lowerCmp).join('\n');
        }
        o[c] = cell;
      }
      return o;
    });
    return { table: { cols: outCols, rows: out }, skipped };
  }

  // ---------------------------------------------------------------- A3 merge_geotag
  /** pandas infers one date format from the first value and applies it to all; others become NaT. */
  function inferDateFormat(s) {
    let m = s.match(/^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/);
    if (m) return { order: 'ymd', sep: m[2] };
    m = s.match(/^(\d{1,2})([-/])(\d{1,2})\2(\d{4})$/);
    if (m) { const a = +m[1], b = +m[3]; return { order: a > 12 ? 'dmy' : b > 12 ? 'mdy' : 'mdy', sep: m[2] }; }
    return null;
  }
  function applyDateFormat(s, f) {
    const m = f.order === 'ymd' ? s.match(/^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/) : s.match(/^(\d{1,2})([-/])(\d{1,2})\2(\d{4})$/);
    if (!m || m[2] !== f.sep) return null;
    if (f.order === 'ymd') return mkDate(+m[1], +m[3], +m[4]);
    return f.order === 'dmy' ? mkDate(+m[4], +m[3], +m[1]) : mkDate(+m[4], +m[1], +m[3]);
  }

  /** geoFiles: [{ fy, aoa }]; opts: { wardList } */
  function mergeGeotag(geoFiles, opts) {
    opts = opts || {};
    const skipped = [], frames = [];
    for (const f of geoFiles.slice().sort((a, b) => cmpStr(a.fy, b.fy))) {
      try { frames.push(wardFilter(readFyFile(f.aoa, f.fy), opts.wardList).table); }
      catch (e) { skipped.push({ name: 'GeoTag ' + f.fy, reason: e.message }); }
    }
    if (!frames.length) throw new Error('None of the geotag files could be read.' + (skipped[0] ? ' ' + skipped[0].reason : ''));
    let cols = [];
    frames.forEach((p) => p.cols.forEach((c) => { if (!cols.includes(c)) cols.push(c); }));
    const rows = [];
    frames.forEach((p) => p.rows.forEach((r) => { const o = {}; cols.forEach((c) => { o[c] = c in r ? r[c] : ''; }); rows.push(o); }));
    const drop = new Set(['S.No', 'Zone', 'Ownership Type', 'Image', 'Property Type', 'Location Address', 'FY']);
    cols = cols.filter((c) => !drop.has(c)).map((c) => (c === 'UPIC' ? 'UPIC No.' : c));
    rows.forEach((r) => { if ('UPIC' in r) { r['UPIC No.'] = r.UPIC; delete r.UPIC; } });
    if (cols.includes('GeoTagging Date')) {
      // date part of "date time" strings; non-strings (real dates) are NaN here, as in pandas
      const parsed = rows.map((r) => {
        const v = r['GeoTagging Date'];
        if (typeof v !== 'string') return null;
        const p = v.split(' ');
        return p[0];
      });
      const first = parsed.find((s) => s !== null && s !== '');
      const fmt = first ? inferDateFormat(first) : null;
      rows.forEach((r, i) => {
        const s = parsed[i];
        r['GeoTagging Date'] = s && fmt ? applyDateFormat(s, fmt) : null;
      });
    }
    return { table: { cols, rows }, skipped };
  }

  // ---------------------------------------------------------------- A4 merge_atr
  /** What pandas gives back after writing a table to xlsx and reading it again, as str. */
  function loadedAsStrings(tbl) {
    const fl = floatColumns(tbl.cols, tbl.rows);
    const rows = tbl.rows.map((r) => {
      const o = {};
      for (const c of tbl.cols) {
        const v = r[c];
        if (isNull(v) || v === '') o[c] = 'nan';
        else if (v instanceof PyDate) o[c] = v.fmt('iso') ;
        else o[c] = pyStr(v, fl.has(c));
        o[c] = o[c].replace(/ {2}/g, ' ');
      }
      return o;
    });
    return { cols: tbl.cols.slice(), rows };
  }

  const ATR_TEXT_AGG = ['Mobile No.', 'Latitude', 'Longitude', 'FY', 'Notice No', 'Notice Category', 'Ward', 'Colony', '175', '123AB', '123D',
    'Reminder 123AB', 'Reminder 123D', 'DEMAND NOTICE', 'REMINDER DEMAND NOTICE', 'Status Description', 'Total Area(sq m)',
    'Property Type', 'Occupancy Factor', 'Use Factor', 'Scheme Type', 'Under Filer', 'Non-Filer Year'];
  const PRESERVE = (function () {
    const out = ['ScrapingStatus', 'Duplicate', 'Payments'];
    const fields = ['F', 'UAV', 'CA', 'UF', 'SF', 'OF', 'AF', 'AV'];
    const add = (p) => fields.forEach((f) => out.push(`${p}_${f}`));
    ['20', '21', '22', '23', '24', '25'].forEach(add);
    ['20-21', '21-22', '22-23', '23-24', '24-25', '25-26'].forEach((y) => add('SU_' + y));
    ['16-17', '17-18', '18-19', '19-20', '20-21', '21-22', '22-23'].forEach((y) => add('SM_' + y));
    return out.concat(['Total_Payments', 'Paid_Years', 'Missing_Years', 'Has_Amnesty_Only', 'Latest_Original_Year', 'Amnesty_Scheme',
      'Amnesty_Receipt', 'Amnesty_Amount', 'Duplicate_Payments'],
    ['2020', '2021', '2022', '2023', '2024', '2025'].flatMap((y) => [`Year_${y}_Status`, `Year_${y}_Amount`]),
    ['ScrapedArea', 'UPIC', 'Merged', 'DataCompleteness', 'Variation']);
  })();

  /** ATRProcessor.preserve_column_values. oldTable cells are typed values (blank = null). */
  function preserveColumnValues(newT, oldT) {
    const note = [];
    const findUpic = (t) => ['UPIC No.', 'UPIC', 'upic_no'].find((c) => t.cols.includes(c));
    const nu = findUpic(newT), ou = findUpic(oldT);
    if (!nu) { note.push('No UPIC column in the new data; nothing carried over.'); return { table: newT, note, carried: 0 }; }
    if (!ou) { note.push('No UPIC column in the old ATR; nothing carried over.'); return { table: newT, note, carried: 0 }; }
    const keep = PRESERVE.filter((c) => oldT.cols.includes(c));
    if (!keep.length) { note.push('The old ATR has none of the columns to carry over.'); return { table: newT, note, carried: 0 }; }
    const cols = newT.cols.slice();
    keep.forEach((c) => { if (!cols.includes(c)) cols.push(c); });
    const oldBy = new Map();
    oldT.rows.forEach((r) => { const k = String(r[ou]); if (!oldBy.has(k)) oldBy.set(k, []); oldBy.get(k).push(r); });
    const rows = []; let carried = 0;
    for (const r of newT.rows) {
      const matches = oldBy.get(String(r[nu])) || [null];
      for (const m of matches) {
        const o = Object.assign({}, r);
        keep.forEach((c) => { if (!(c in o)) o[c] = ''; });
        if (m) for (const c of keep) {
          const v = m[c];
          if (!isNull(v) && v !== '' && v !== 'nan') { o[c] = v; carried++; }
        }
        rows.push(o);
      }
    }
    return { table: { cols, rows }, note, carried };
  }

  /**
   * taxT, noticeT, geoT: tables as produced above (in-memory) or read from the saved files.
   * oldAtr: optional table read from the previous ATR. opts: { wardList, latestGeotagDate }
   */
  function mergeAtr(taxT, noticeT, geoT, oldAtr, opts) {
    opts = opts || {};
    const src = [noticeT, taxT, geoT].map(loadedAsStrings);
    const cols = [];
    src.forEach((t) => t.cols.forEach((c) => { if (!cols.includes(c)) cols.push(c); }));
    let rows = [];
    src.forEach((t) => t.rows.forEach((r) => { const o = {}; cols.forEach((c) => { o[c] = c in r ? r[c] : null; }); rows.push(o); }));
    if (!cols.includes('Ward')) throw new Error('No "Ward" column in the merged files');
    rows = wardFilter({ cols, rows }, opts.wardList).table.rows;
    const yearColumns = YEARS.concat(['Samriddhi 22-23'], cols.filter((c) => /^Suniyo \d\d-\d\d$/.test(c)).sort(), ['Total']);
    rows.forEach((r) => yearColumns.forEach((c) => { if (cols.includes(c)) r[c] = toNumeric(r[c]) || 0; }));
    // sort by GeoTagging Date, newest first, blanks last (stable)
    let order = rows.map((_, i) => i);
    const dates = rows.map((r) => (cols.includes('GeoTagging Date') ? parseAnyDate(r['GeoTagging Date'] === 'NaT' || r['GeoTagging Date'] === 'nan' ? null : r['GeoTagging Date']) : null));
    if (cols.includes('GeoTagging Date')) {
      order.sort((a, b) => {
        const da = dates[a], db = dates[b];
        if (da && db) return db.key() - da.key() || a - b;
        if (da) return -1; if (db) return 1; return a - b;
      });
    }
    const sortedRows = order.map((i) => rows[i]), sortedDates = order.map((i) => dates[i]);
    const upicOf = (r) => (r['UPIC No.'] === null ? 'nan' : String(r['UPIC No.']));
    const groups = new Map();
    sortedRows.forEach((r, i) => { const k = upicOf(r); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    const outCols0 = ['Owner Name', 'Property Address'].concat(ATR_TEXT_AGG, ['GeoTagging Date'], yearColumns).filter((c) => cols.includes(c));
    let out = [...groups.keys()].sort(cmpStr).map((u) => {
      const idx = groups.get(u);
      const o = { 'UPIC No.': u };
      for (const c of outCols0) {
        const vals = idx.map((i) => sortedRows[i][c]);
        if (c === 'Owner Name') {
          const ne = vals.filter((v) => !isNull(v) && !['', '0', 'nan'].includes(pyStrip(String(v))));
          o[c] = ne.length ? ne[ne.length - 1] : '';
        } else if (c === 'Property Address') o[c] = aggregateAddresses(vals);
        else if (c === 'GeoTagging Date') {
          const seen = new Set(), list = [];
          idx.forEach((i) => { const d = sortedDates[i]; if (d) { const s = d.fmt('dmy-'); if (!seen.has(s)) { seen.add(s); list.push(s); } } });
          o[c] = list.sort(cmpStr).reverse().join('\n'); // QUIRK: sorted as text, not as dates
        } else if (yearColumns.includes(c)) {
          const nz = vals.filter((v) => !isNull(v) && v !== 0);
          o[c] = nz.length ? Math.max(...nz) : 0;
        } else o[c] = aggregateTextValues(vals);
      }
      return o;
    });
    const head = ['S. No.', 'UPIC No.', 'AutoGen No.', 'AutoGen Date', 'Floor', 'UAV', 'Covered Area', 'Use', 'Occupancy', 'Age', 'Structure', 'AV',
      'Owner Name', 'Property Address', 'Mobile No.', 'FY', 'Notice No', 'Notice Category', 'Ward', 'Colony', '123D', '123AB', '175', 'Suo-Moto',
      'Suo-Moto AV', 'Show Cause', '156', '138', 'Warrant', 'Reminder 123D', 'Reminder 123AB', 'DEMAND NOTICE', 'REMINDER DEMAND NOTICE',
      'Deficiency', 'NOC', 'Status Description', 'Total Area(sq m)', 'Property Type', 'Occupancy Factor', 'Use Factor', 'Scheme Type']
      .concat(yearColumns, ['Latitude', 'Longitude', 'GeoTagging Date', 'Under Filer', 'Non-Filer Year']);
    const blank = new Set(['AutoGen No.', 'AutoGen Date', 'Floor', 'UAV', 'Covered Area', 'Use', 'Occupancy', 'Age', 'Structure', 'AV',
      'Suo-Moto', 'Suo-Moto AV', 'Show Cause', '156', '138', 'Warrant', 'S. No.']);
    const outCols = head.filter((c) => blank.has(c) || (out.length && c in out[0]) || (!out.length && false));
    out = out.map((o, i) => {
      const r = {};
      outCols.forEach((c) => {
        let v = c === 'S. No.' ? i + 1 : c in o ? o[c] : '';
        if (v === 0 || v === 'nan' || isNull(v)) v = '';
        r[c] = v;
      });
      return r;
    });
    let table = { cols: outCols, rows: out };
    const notes = [];
    let carried = 0;
    if (oldAtr) { const p = preserveColumnValues(table, oldAtr); table = p.table; notes.push(...p.note); carried = p.carried; }
    // GeoTagging Date: one date stays a date; several dates become blank (QUIRK of safe_convert_date)
    if (table.cols.includes('GeoTagging Date')) {
      table.rows.forEach((r) => {
        const s = String(r['GeoTagging Date'] || '');
        if (!s) { r['GeoTagging Date'] = ''; return; }
        const list = s.split('\n');
        if (opts.latestGeotagDate) { const d = parseStrict(list[0], 'dmy-'); r['GeoTagging Date'] = d || ''; return; }
        // QUIRK: pandas reads "date1\ndate2" as date1 plus a time taken from date2; that only works for two
        // lines whose second day number is 23 or less. The time part is meaningless, so only the date is kept.
        let d = null;
        if (list.length === 1) d = parseStrict(s, 'dmy-');
        else if (list.length === 2 && +list[1].split('-')[0] <= 23) d = parseMixedDayfirst(list[0], false); // dateutil reads month first
        r['GeoTagging Date'] = d || '';
      });
    }
    const counts = new Map();
    table.rows.forEach((r) => counts.set(r['UPIC No.'], (counts.get(r['UPIC No.']) || 0) + 1));
    const duplicates = table.rows.filter((r) => counts.get(r['UPIC No.']) > 1)
      .sort((a, b) => cmpStr(String(a['UPIC No.']), String(b['UPIC No.'])));
    return { table, duplicates, notes, carried };
  }

  const api = {
    PyDate, readWorkbook, tableFromAoa, pyStr, headerRowFor, currentFyShort, YEARS, PRESERVE,
    wardFilter, aggregateTextValues, aggregateAddresses, dedupeAddresses,
    processTaxFile, mergeTax, readFyFile, mergeNotices, mergeGeotag, mergeAtr, preserveColumnValues,
    parseMixedDayfirst, formatNoticeDate, toNumeric,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AtrCore = api;
})(typeof self !== 'undefined' ? self : this);
