/*
 * notices-core.js — Pure JS port of services/prefect_flows/flowsdata/noticegen/generate_notices.py.
 * Covers B1 (Word notice generator + ZIP), B2 (notice pendency & escalation),
 *        B3 (123D PDF text parser + address/floor cleaners),
 *        B4 (fill_blanks, auto_fill_payments_if_empty, update_suomoto_excel),
 *        B11 (notice & floor table editor helpers).
 * Works in browser and Node. No DOM.
 * Author: Sudeep Kumar · github.com/zennnez/tax
 */
(function (root) {
  'use strict';
  const AC = (typeof module !== 'undefined' && module.exports) ? require('./atr-core.js') : root.AtrCore;
  const AT = (typeof module !== 'undefined' && module.exports) ? require('./atr-tools.js') : root.AtrTools;
  const ZM = (typeof module !== 'undefined' && module.exports) ? require('./zip-mini.js') : root.ZipMini;

  const isNull = (v) => v === null || v === undefined || (typeof v === 'number' && isNaN(v));
  const strVal = (v) => (isNull(v) ? '' : v instanceof AC.PyDate ? v.fmt('dmy-') : String(v)).trim();
  const isValidVal = (v) => {
    if (isNull(v)) return false;
    const s = strVal(v).toLowerCase();
    return !['', 'nan', 'none', 'null', 'n/a', 'na', '0', 'nat'].includes(s);
  };
  const normalizeNoticeString = (s) => strVal(s).toUpperCase().replace(/[^A-Z0-9]/g, '');

  const FLOOR_MAP = {
    GF: 'Ground Floor', FF: 'First Floor', SF: 'Second Floor', TF: 'Third Floor',
    '4F': 'Fourth Floor', '5F': 'Fifth Floor', BF: 'Basement', BM: 'Basement',
    UG: 'Upper Ground', LG: 'Lower Ground', MF: 'Mezzanine', Stilt: 'Stilt',
    B: 'Basement', '0': 'Ground Floor', '1': 'First Floor', '2': 'Second Floor', '3': 'Third Floor',
  };

  // =========================================================================
  // B3: ExtractNoticeContent — cleanAddress, cleanFloor, extract123dFromText
  // =========================================================================
  function toTitleCase(s) {
    return s.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  }

  function cleanAddress(address, opts) {
    opts = opts || {};
    const preserveDelhiPin = opts.preserveDelhiPincode !== false;
    const removeCountryState = opts.removeCountryState !== false;
    const removeDirection = opts.removeDirection !== false;
    const preserveDirParens = !!opts.preserveDirectionsInParens;
    const removeFloorInfo = opts.removeFloorInfo !== false;
    const removeAdminWords = !!opts.removeAdminWords;
    const removeEmails = opts.removeEmails !== false;
    const dedupeSegs = opts.deduplicateSegments !== false;
    const normCommas = opts.normalizeCommas !== false;
    const titleCase = opts.titleCase !== false;

    if (!address || !String(address).trim()) return '';
    const original = String(address).trim();
    let text = original.replace(/-\s*[\r\n]+\s*/g, '- ').replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ');
    text = text.replace(/Subject\s*:\s*ASSESSMENT\s+OF\s+PROPERTY\s*\/\s*UPIC\s*\[\s*[A-Z0-9]+\s*\]\s*/i, '').trim();
    text = text.replace(/\s*U\/?[Ss]\.?\s+\d+[A-Z]?\s+of.*$/i, '').trim().replace(/\.+$/, '');

    let tu = text.toUpperCase();
    if (removeEmails) tu = tu.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '');

    let delhiPin = '';
    if (preserveDelhiPin) {
      const pm = tu.match(/\bPIN\s*[:-]+\s*(\d{6})\b/);
      if (pm) {
        delhiPin = `DELHI - ${pm[1]}`;
        tu = tu.replace(/\bPIN\s*[:-]+\s*\d{6}\b/g, '').replace(/\bSTATE\s*[:-]+\s*DELHI\b/g, '');
      }
    }
    if (removeCountryState) {
      tu = tu.replace(/\bINDIA\b/g, '').replace(/\bSTATE\s*[:-]?\s*(DELHI)?\b/g, '');
    }
    if (removeDirection) {
      const dirPat = /\b(NORTH\s*WEST|NORTH\s*EAST|SOUTH\s*WEST|SOUTH\s*EAST|NORTH|SOUTH|EAST|WEST|CENTRAL|N\.?\s*W\.?|N\.?\s*E\.?|S\.?\s*W\.?|S\.?\s*E\.?)\b/g;
      if (preserveDirParens) {
        const masks = [];
        tu = tu.replace(/\([^)]*\)/g, (m) => { masks.push(m); return `__DIR_PAREN${masks.length - 1}__`; });
        tu = tu.replace(dirPat, '').replace(/\b(NORTH\s*WEST|NORTH\s*EAST|SOUTH\s*WEST|SOUTH\s*EAST|NORTH|SOUTH|EAST|WEST|CENTRAL)\s*,/g, '');
        masks.forEach((m, i) => { tu = tu.replace(`__DIR_PAREN${i}__`, m); });
      } else {
        tu = tu.replace(dirPat, '').replace(/\b(NORTH\s*WEST|NORTH\s*EAST|SOUTH\s*WEST|SOUTH\s*EAST|NORTH|SOUTH|EAST|WEST|CENTRAL)\s*,/g, '');
        tu = tu.replace(/\b(NW|NE|SW|SE|N|S|E|W)\b/g, '');
      }
      tu = tu.replace(/\(\s*\)/g, '');
    }
    if (removeFloorInfo) {
      tu = tu.replace(/\b(GF|FF|SF|TF|BF|BM|BASEMENT|GROUND FLOOR|FIRST FLOOR|SECOND FLOOR|THIRD FLOOR|FOURTH FLOOR|STILT PARKING|UPPER GROUND|ROAD SIDE|FRONT SIDE|BACK SIDE|MEZZANINE|LOWER GROUND|UG|LG)\b/g, '');
    }
    if (removeAdminWords) {
      tu = tu.replace(/\b(SHOP NO\.?|SHOP|FLAT NO\.?|FLAT|HOUSE NO\.?|H NO\.?|PLOT NO\.?|KH NO\.?|KHASRA NO\.?|PVT|PRIVATE|OWNER|OWNER\/PPO|PPO|GOVT|UNIT NO\.?|UNIT|OFFICE NO\.?|OFFICE|ROOM NO\.?|ROOM)\b/g, '');
    }
    tu = tu.replace(/\b(NEAR|OPP\.?|OPPOSITE|BEHIND|BESIDE|ADJACENT|CLOSE TO|NEXT TO)\b/g, '');
    tu = tu.replace(/\s+\.\s+/g, ' ').replace(/\s+\/\s+/g, ' ').replace(/^\.\s*,?\s*/, '');

    text = tu.replace(/\s{2,}/g, ' ').replace(/,\s*,+/g, ',').replace(/[-–—]{2,}/g, '-').replace(/\s+,\s+/g, ', ');
    if (dedupeSegs) {
      const seen = new Set(), uniq = [];
      for (const p of text.split(',').map((s) => s.trim()).filter(Boolean)) {
        const np = p.replace(/\s+/g, ' ');
        if (!seen.has(np)) { seen.add(np); uniq.push(np); }
      }
      text = uniq.join(', ');
    }
    if (normCommas) text = text.replace(/\s*,\s*/g, ', ').replace(/^[,\s-]+|[,\s-]+$/g, '');
    if (delhiPin) text = text ? `${text}, ${delhiPin}` : delhiPin;

    if (titleCase) {
      text = text.split(',').map((p) => p.trim()).filter(Boolean).map((part) => {
        if (/DELHI\s*-/i.test(part)) return part.replace(/DELHI/i, 'Delhi');
        let tp = toTitleCase(part);
        tp = tp.replace(/\b(Ppo|Cp|Gf|Ff|Sf|Tf|Bf|Ug|Lg)\b/g, (m) => m.toUpperCase());
        return tp;
      }).join(', ');
    }
    text = text.trim();
    if (text.length < 10) {
      let fb = original.replace(/\s+/g, ' ');
      if (preserveDelhiPin && delhiPin && !fb.toUpperCase().includes(delhiPin)) fb = `${fb}, ${delhiPin}`;
      return titleCase ? toTitleCase(fb) : fb;
    }
    return text;
  }

  function extractPropertyAddressFromSubject(subjectText) {
    if (!subjectText || !String(subjectText).trim()) return '';
    return cleanAddress(subjectText, {
      preserveDelhiPincode: true, removeDirection: true, preserveDirectionsInParens: true,
      removeCountryState: true, removeFloorInfo: false, removeAdminWords: false,
      deduplicateSegments: true, normalizeCommas: true, titleCase: false,
    });
  }

  function cleanFloor(floor) {
    if (!floor || !String(floor).trim()) return '';
    const text = String(floor).trim().toUpperCase();
    const rules = [
      [/\b(GROUND\s*FLOOR|GROUND|G\.?\s*F\.?|GRD\s*FLR?|GRD|GROUNDFLOOR)\b/, 'GF'],
      [/\b(FIRST\s*FLOOR|FIRST|F\.?\s*F\.?|1ST\s*FLR?|1ST\s*FLOOR|FIRSTFLOOR)\b/, 'FF'],
      [/\b(SECOND\s*FLOOR|SECOND|S\.?\s*F\.?|2ND\s*FLR?|2ND\s*FLOOR|SECONDFLOOR)\b/, 'SF'],
      [/\b(THIRD\s*FLOOR|THIRD|T\.?\s*F\.?|3RD\s*FLR?|3RD\s*FLOOR|THIRDFLOOR)\b/, 'TF'],
      [/\b(FOURTH\s*FLOOR|FOURTH|4TH\s*FLR?|4TH\s*FLOOR|FOURTHFLOOR)\b/, '4F'],
      [/\b(FIFTH\s*FLOOR|FIFTH|5TH\s*FLR?|5TH\s*FLOOR|FIFTHFLOOR)\b/, '5F'],
      [/\b(BASEMENT|BASMENT|B\.?\s*F\.?|BM|BSMT|BASE\s*MENT)\b/, 'BF'],
      [/\b(UPPER\s*GROUND|UG|U\.?\s*G\.?|UPPER\s*GRD)\b/, 'UG'],
      [/\b(LOWER\s*GROUND|LG|L\.?\s*G\.?|LOWER\s*GRD)\b/, 'LG'],
      [/\b(MEZZANINE|MEZZ|M\.?\s*F\.?|MEZ)\b/, 'MF'],
      [/\b(STILT|STILT\s*FLOOR|STILT\s*PARKING)\b/, 'Stilt'],
    ];
    for (const [re, code] of rules) if (re.test(text)) return code;
    let t = text.replace(/\b(FLOOR|FLR|FL)\b/g, '').replace(/\s{2,}/g, ' ').replace(/^[ .,\s]+|[ .,\s]+$/g, '');
    if (/^\d+$/.test(t)) return t;
    return t.length <= 3 ? t : toTitleCase(t);
  }

  function parseDateDmy(v) {
    if (v instanceof AC.PyDate) return v;
    if (typeof v === 'number' && !isNaN(v) && v > 59) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v * 86400000));
      return new AC.PyDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
    const s = strVal(v);
    if (!s) return null;
    return AC.parseMixedDayfirst(s, true);
  }

  function formatDateDmy(v) {
    const d = parseDateDmy(v);
    return d ? d.fmt('dmy-') : strVal(v);
  }

  function extract123dFromText(fullText, filename) {
    const out = {
      '123D No.': '', '123D Date': '', '123D Due Date': '',
      Name: '', Address: '', NoticeYears: '', 'UPIC No.': '', FloorData: [],
      SourceFile: filename || '',
    };
    const t = String(fullText || '');
    for (const pat of [/No\.([A-Z]+\/[A-Z]+\/[A-Z]+\/\d{4}\/\d+)/i, /123D\s+No\.?\s*:?\s*([A-Z0-9/\-]+)/i, /Notice\s+No\.?\s*:?\s*([A-Z0-9/\-]+)/i]) {
      const m = t.match(pat);
      if (m) { out['123D No.'] = m[1].trim(); break; }
    }
    for (const pat of [/Dated:\s*-?(\d{1,2}\/\d{1,2}\/\d{4})/i, /123D\s+Date\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i, /Date\s*:?\s*(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/i]) {
      const m = t.match(pat);
      if (m) { out['123D Date'] = m[1].trim(); break; }
    }
    const dm = t.match(/within\s+(\d+)\s+days?/i);
    const dueDays = dm ? parseInt(dm[1], 10) : 30;
    if (out['123D Date']) {
      const pd = parseDateDmy(out['123D Date']);
      if (pd) {
        const ms = Date.UTC(pd.y, pd.m - 1, pd.d) + dueDays * 86400000;
        const dd = new Date(ms);
        out['123D Due Date'] = new AC.PyDate(dd.getUTCFullYear(), dd.getUTCMonth() + 1, dd.getUTCDate()).fmt('dmy-');
      }
    }
    for (const pat of [/To,\s*\n([A-Z\s/]+?)(?:\n[A-Z0-9\-\s,]+)/i, /To,\s*\n([A-Z\s/]+?)(?:\n)/i, /Owner\s*:?\s*([A-Z\s/]+?)(?:\n|Address)/i]) {
      const m = t.match(pat);
      if (m) {
        const nm = m[1].replace(/\s+/g, ' ').trim();
        if (!/\d|Total|Tax|Liability/i.test(nm) || /OWNER/i.test(nm)) { out.Name = nm; break; }
      }
    }
    const sm = t.match(/(Subject\s*:[\s\S]*?(?:(?:Amendment\s*)?Act,\s*\d{4}[^\n]*))/i);
    if (sm) out.Address = extractPropertyAddressFromSubject(sm[1]);
    if (!out.Address) {
      const am = t.match(/To,\s*\n[^\n]+\n([\s\S]*?)(?:\nSubject:|Subject:)/i);
      if (am) out.Address = cleanAddress(am[1].replace(/\s+/g, ' '));
    }
    const ym = t.match(/for the period\s+((?:\d{4}-\d{4}(?:,\s*)?)+)/i) || t.match(/(\d{4}-\d{4}(?:,\s*\d{4}-\d{4})*)/);
    if (ym) out.NoticeYears = ym[1].trim();
    const um = t.match(/UPIC\s*\[([A-Z0-9]+)\]/i) || t.match(/UPIC\s*(?:No\.?)?\s*:?\s*(\d{10,16})/i);
    if (um) out['UPIC No.'] = um[1].trim().toUpperCase();

    // Line-based floor row heuristic from extracted PDF text
    const lines = t.split(/\r?\n/);
    for (const line of lines) {
      const rm = line.trim().match(/^(20\d{2}(?:-(?:20)?\d{2})?)\s+([A-Za-z0-9 ]+?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+([\d,]+(?:\.\d+)?)/);
      if (rm) {
        out.FloorData.push({
          '123D No.': out['123D No.'],
          Year: rm[1], Floor: cleanFloor(rm[2]),
          UAV: parseFloat(rm[3]), Area: parseFloat(rm[4]),
          AF: parseFloat(rm[5]), SF: parseFloat(rm[6]),
          UF: parseFloat(rm[7]), OF: parseFloat(rm[8]),
          AV: parseFloat(rm[9].replace(/,/g, '')),
        });
      }
    }
    return out;
  }

  // =========================================================================
  // B1 & B2 & B4: NoticeGenerator calculations, pendency, fill_blanks, Word XML
  // =========================================================================
  const toYearInt = (v) => {
    const m = strVal(v).match(/(\d{4})/);
    if (!m) return null;
    const y = parseInt(m[1], 10);
    return y > 2023 ? 2023 : y;
  };

  function calcFloorAv(row) {
    let prod = 1;
    for (const c of ['UAV', 'Area', 'AF', 'SF', 'OF', 'UF']) {
      const n = parseFloat(row[c]);
      prod *= isNaN(n) ? 1 : n;
    }
    return Math.round(prod);
  }

  function filterFloorData(floorRows, noticeNo, yearName, useDynamic2020) {
    const norm = normalizeNoticeString(noticeNo);
    const yrInt = String(yearName).includes('-') ? parseInt(String(yearName).split('-')[0], 10) : parseInt(yearName, 10);
    if (yrInt === 2020 && useDynamic2020) return createDynamic2020Table(floorRows, noticeNo);
    const out = (floorRows || []).filter((r) => normalizeNoticeString(r['123D No.']) === norm && toYearInt(r.Year) === yrInt);
    return out.length ? out : null;
  }

  function createDynamic2020Table(floorRows, noticeNo) {
    const rows23 = filterFloorData(floorRows, noticeNo, '2023-24', false);
    if (!rows23) return null;
    return rows23.map((r) => {
      const af = Math.min(parseFloat(r.AF) || 1.0, 1.0);
      const uf = parseFloat(r.UF) || 1;
      let ofVal = parseFloat(r.OF) || 1.0;
      if (uf === 4 && ofVal === 1.25) ofVal = 2.0;
      const o = Object.assign({}, r, { Year: 2020, AF: af, OF: ofVal });
      o.AV = calcFloorAv(o);
      return o;
    });
  }

  const calcResiAv = (rows) => (rows || []).filter((r) => Number(r.UF) === 1).reduce((s, r) => s + calcFloorAv(r), 0);
  const calcCommAv = (rows) => (rows || []).filter((r) => [2, 4].includes(Number(r.UF))).reduce((s, r) => s + calcFloorAv(r), 0);
  const calcTotalArea = (rows) => {
    if (!rows || !rows.length) return 0;
    const tot = rows.reduce((s, r) => s + (parseFloat(r.Area) || 0), 0);
    return Number.isInteger(tot) ? tot : Math.round(tot * 100) / 100;
  };
  const calcConstructionYear = (rows) => {
    if (!rows || !rows.length) return 0;
    const maxAf = Math.max(...rows.map((r) => parseFloat(r.AF) || 0));
    return Math.round(1900 + maxAf * 100);
  };
  function calcFloorString(rows) {
    if (!rows || !rows.length) return '';
    const used = [];
    for (const r of rows) {
      const f = strVal(r.Floor);
      if (!f) continue;
      const mapped = FLOOR_MAP[f] || f;
      if (!used.includes(mapped)) used.push(mapped);
    }
    if (used.length <= 1) return used[0] || '';
    return used.slice(0, -1).join(', ') + ' and ' + used[used.length - 1];
  }

  function getYearsToProcess(floorRows, noticeNo) {
    const has20 = !!filterFloorData(floorRows, noticeNo, '2020-21', false);
    const rows23 = filterFloorData(floorRows, noticeNo, '2023-24', false);
    if (has20 && rows23) return ['2020-21', '2023-24'];
    if (has20) return ['2020-21'];
    if (rows23) {
      const dyn20 = createDynamic2020Table(floorRows, noticeNo);
      const diff = calcResiAv(rows23) !== calcResiAv(dyn20) || calcCommAv(rows23) !== calcCommAv(dyn20);
      return diff ? ['2020-21', '2023-24'] : ['2023-24'];
    }
    return [];
  }

  function generateAvString(floorRows, noticeNo) {
    const years = getYearsToProcess(floorRows, noticeNo);
    const hasReal20 = !!filterFloorData(floorRows, noticeNo, '2020-21', false);
    const lines = [];
    let resi20 = 0, comm20 = 0;
    for (const yn of years) {
      const fd = filterFloorData(floorRows, noticeNo, yn, yn === '2020-21' && !hasReal20);
      if (!fd) continue;
      const resi = calcResiAv(fd), comm = calcCommAv(fd), yr = yn.split('-')[0];
      if (yn === '2020-21') {
        if (resi > 0) lines.push(`Annual Value of aforesaid property/portion fixed at Rs. ${resi}/-p.a. w.e.f. 01.04.${yr}(Resi.)`);
        if (comm > 0) lines.push(`Annual Value of aforesaid property/portion fixed at Rs. ${comm}/-p.a. w.e.f. 01.04.${yr}(Comm.)`);
        resi20 = resi; comm20 = comm;
      } else {
        if (resi !== resi20 && resi > 0) lines.push(`Annual Value of aforesaid property/portion fixed at Rs. ${resi}/-p.a. w.e.f. 01.04.${yr}(Resi.)`);
        if (comm !== comm20 && comm > 0) lines.push(`Annual Value of aforesaid property/portion fixed at Rs. ${comm}/-p.a. w.e.f. 01.04.${yr}(Comm.)`);
      }
    }
    return lines.join('\n');
  }

  // ---- B2: Pendency & Escalation ----
  function detectNoticeTypeByDates(row) {
    const has123d = isValidVal(row['123D No.']) && isValidVal(row['123D Date']);
    const hasSuo = isValidVal(row['SuoMoto No.']) && isValidVal(row['SuoMoto Date']);
    const hasShow = isValidVal(row['ShowCause No.']) && isValidVal(row['ShowCause Date']);
    if (hasShow) return { type: '446', shouldGenerate: true, reason: 'ShowCause No and Date exist -> 446' };
    if (hasSuo) return { type: 'showcause', shouldGenerate: true, reason: 'SuoMoto No and Date exist -> ShowCause' };
    if (has123d) return { type: 'suomoto', shouldGenerate: true, reason: '123D No and Date exist -> SuoMoto' };
    return { type: '123d', shouldGenerate: false, reason: 'No valid dates/numbers for next stage' };
  }

  function checkNoticePendency(noticeRows, opts) {
    opts = opts || {};
    const suomotoDueDays = opts.suomotoDueDays != null ? opts.suomotoDueDays : null;
    const showcauseDueDays = opts.showcauseDueDays != null ? opts.showcauseDueDays : 7;
    const sealDueDays = opts.sealDueDays != null ? opts.sealDueDays : 7;
    const k = AT.getNowKolkata();
    const todayMs = Date.UTC(k.getFullYear(), k.getMonth(), k.getDate());
    const daysSince = (d) => Math.floor((todayMs - Date.UTC(d.y, d.m - 1, d.d)) / 86400000);

    const needsSuomoto = [], needsShowcause = [], needsSeal = [];
    for (const row of noticeRows || []) {
      const status = strVal(row.Status).toLowerCase();
      if (status !== 'generated') continue;
      const d123 = parseDateDmy(row['123D Date']);
      const d123Due = parseDateDmy(row['123D Due Date']);
      const dSuo = parseDateDmy(row['SuoMoto Date']);
      const dShow = parseDateDmy(row['ShowCause Date']);
      const no123 = strVal(row['123D No.']);

      if (d123 && no123 && !dSuo) {
        let due = false, overdue = 0;
        if (suomotoDueDays == null) {
          if (d123Due) { const ds = daysSince(d123Due); due = ds >= 0; overdue = Math.max(0, ds); }
          else { due = true; overdue = daysSince(d123); }
        } else {
          const ds = daysSince(d123);
          due = ds >= suomotoDueDays;
          overdue = Math.max(0, ds - suomotoDueDays);
        }
        if (due) needsSuomoto.push({ noticeNo: no123, name: strVal(row.Name), address: strVal(row.Address), daysOverdue: overdue, date: formatDateDmy(d123) });
      } else if (dSuo && isValidVal(row['SuoMoto No.']) && !dShow) {
        const ds = daysSince(dSuo);
        if (ds >= showcauseDueDays) needsShowcause.push({ noticeNo: no123, name: strVal(row.Name), address: strVal(row.Address), daysOverdue: ds - showcauseDueDays, date: formatDateDmy(dSuo) });
      } else if (dShow && isValidVal(row['ShowCause No.'])) {
        const ds = daysSince(dShow);
        if (ds >= sealDueDays) needsSeal.push({ noticeNo: no123, name: strVal(row.Name), address: strVal(row.Address), daysOverdue: ds - sealDueDays, date: formatDateDmy(dShow) });
      }
    }
    return {
      totalNotices: (noticeRows || []).length,
      needsSuomoto, needsShowcause, needsSeal,
      totalEscalations: needsSuomoto.length + needsShowcause.length + needsSeal.length,
      checkDate: AT.todayDmyKolkata(),
    };
  }

  function applyEscalationUpdates(noticeRows, escalation) {
    const todayStr = AT.todayDmyKolkata();
    const suoSet = new Set(escalation.needsSuomoto.map((x) => x.noticeNo));
    const showSet = new Set(escalation.needsShowcause.map((x) => x.noticeNo));
    const sealSet = new Set(escalation.needsSeal.map((x) => x.noticeNo));
    let updated = 0;
    const rows = noticeRows.map((r) => {
      const o = Object.assign({}, r);
      const no = strVal(o['123D No.']);
      if (suoSet.has(no)) { o.Status = 'Pending'; o['SuoMoto Date'] = todayStr; updated++; }
      else if (showSet.has(no)) { o.Status = 'Pending'; o['ShowCause Date'] = todayStr; updated++; }
      else if (sealSet.has(no)) { o.Status = 'Pending'; updated++; }
      return o;
    });
    return { rows, updated };
  }

  // ---- B4: fill_blanks & auto_fill_payments_if_empty ----
  function fillSuomotoBlanks(noticeRows, floorRows, atrTbl) {
    const years = ['20-21', '21-22', '22-23', '23-24', '24-25', '25-26'];
    const atrRows = atrTbl ? atrTbl.rows : [];
    const atrCols = atrTbl ? atrTbl.cols : [];
    const lookupCol = atrCols.includes('123D No.') ? '123D No.' : (atrCols.includes('Notice No') ? 'Notice No' : null);

    let filledCount = 0;
    const out = noticeRows.map((orig) => {
      const r = Object.assign({}, orig);
      const no = strVal(r['123D No.']);
      if (!no) return r;
      const noUp = no.toUpperCase();

      // 1. Fill UPIC Notice
      if (!isValidVal(r['UPIC Notice']) && lookupCol) {
        const hit = atrRows.find((a) => strVal(a[lookupCol]).toUpperCase().includes(noUp));
        if (hit) { r['UPIC Notice'] = strVal(hit['UPIC No.']).toUpperCase(); filledCount++; }
      }
      // 2. Fill UPIC Payment + year columns if payments exist
      if (isValidVal(r['UPIC Notice']) && !isValidVal(r['UPIC Payment'])) {
        const uk = strVal(r['UPIC Notice']).toUpperCase();
        const hits = atrRows.filter((a) => strVal(a['UPIC No.']).toUpperCase() === uk);
        const hasPay = hits.some((a) => years.some((y) => (parseFloat(a[y]) || 0) > 0));
        if (hasPay) {
          r['UPIC Payment'] = uk;
          for (const y of years) {
            const sum = hits.reduce((s, a) => s + (parseFloat(a[y]) || 0), 0);
            if (sum > 0 && y in r) r[y] = sum;
          }
          filledCount++;
        }
      }
      // 3. Fill empty FY & Suniyo when UPIC Payment is set
      if (isValidVal(r['UPIC Payment'])) {
        const uk = strVal(r['UPIC Payment']).toUpperCase();
        const hits = atrRows.filter((a) => strVal(a['UPIC No.']).toUpperCase() === uk);
        if (hits.length) {
          const allEmpty = years.every((y) => !isValidVal(r[y])) || !isValidVal(r.Suniyo);
          if (allEmpty) {
            for (const y of years) {
              if (y in r && !isValidVal(r[y])) {
                const sum = hits.reduce((s, a) => s + (parseFloat(a[y]) || 0), 0);
                if (sum > 0) r[y] = sum;
              }
            }
            const sunCol = ['Suniyo', 'Suniyo 25-26', 'Suniyo 26-27', 'Suniyo Amount'].find((c) => atrCols.includes(c));
            if (sunCol && !isValidVal(r.Suniyo)) {
              const sum = hits.reduce((s, a) => s + (parseFloat(a[sunCol]) || 0), 0);
              if (sum > 0) r.Suniyo = sum;
            }
          }
        }
      }
      // 4. Fill AV20 & AV23 from FloorDetails
      if (floorRows && floorRows.length) {
        const r23 = filterFloorData(floorRows, no, '2023-24', false);
        const r20 = filterFloorData(floorRows, no, '2020-21', false);
        const av23 = r23 ? r23.reduce((s, x) => s + calcFloorAv(x), 0) : 0;
        let av20 = 0;
        if (r20) av20 = r20.reduce((s, x) => s + calcFloorAv(x), 0);
        else if (r23) av20 = createDynamic2020Table(floorRows, no).reduce((s, x) => s + calcFloorAv(x), 0);
        if (av20 > 0) r.AV20 = av20;
        if (av23 > 0) r.AV23 = av23;
      }
      return r;
    });
    return { rows: out, filledCount };
  }

  // ---- B1: Word (.docx) XML Templating & Batch ZIP Generation ----
  const xmlEsc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function buildWordTablesXml(floorRows, noticeNo) {
    const years = getYearsToProcess(floorRows, noticeNo);
    const hasReal20 = !!filterFloorData(floorRows, noticeNo, '2020-21', false);
    const headers = [
      'Floor No.', 'Unit Area value (Rs. Per sq. Mtr.)', 'Covered Area (In sq. Mtr.)',
      'Age Factor', 'Structure Factor', 'Occupancy Factor', 'Use Factor', 'A.V.', 'Date of effect',
    ];
    let xml = '';
    for (const yn of years) {
      const fd = filterFloorData(floorRows, noticeNo, yn, yn === '2020-21' && !hasReal20);
      if (!fd || !fd.length) continue;
      const yrDate = `01.04.${yn.split('-')[0]}`;
      xml += `<w:p><w:pPr><w:spacing w:before="240" w:after="0"/><w:jc w:val="left"/></w:pPr>` +
        `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:b/><w:u w:val="single"/></w:rPr>` +
        `<w:t>W.E.F: ${xmlEsc(yn)}:</w:t></w:r></w:p>`;
      xml += `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/>` +
        `<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/>` +
        `<w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/>` +
        `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr>` +
        `<w:tblGrid>${headers.map(() => '<w:gridCol/>').join('')}</w:tblGrid>`;
      xml += `<w:tr>${headers.map((h) =>
        `<w:tc><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="18"/><w:b/></w:rPr><w:t>${xmlEsc(h)}</w:t></w:r></w:p></w:tc>`
      ).join('')}</w:tr>`;
      for (const r of fd) {
        const av = calcFloorAv(r);
        const cells = [r.Floor, r.UAV, r.Area, r.AF, r.SF, r.OF, r.UF, av, yrDate];
        xml += `<w:tr>${cells.map((v) =>
          `<w:tc><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="18"/></w:rPr><w:t>${xmlEsc(v)}</w:t></w:r></w:p></w:tc>`
        ).join('')}</w:tr>`;
      }
      xml += '</w:tbl>';
    }
    return xml;
  }

  function buildReplacementsForNotice(noticeRow, floorRows) {
    const no = strVal(noticeRow['123D No.']);
    const years = getYearsToProcess(floorRows, no);
    const hasReal20 = !!filterFloorData(floorRows, no, '2020-21', false);
    let latestFd = null, constYear = 0;
    for (const yn of ['2023-24', '2020-21']) {
      if (!years.includes(yn)) continue;
      const fd = filterFloorData(floorRows, no, yn, yn === '2020-21' && !hasReal20);
      if (fd) {
        if (!latestFd) latestFd = fd;
        constYear = Math.max(constYear, calcConstructionYear(fd));
      }
    }
    const k = AT.getNowKolkata();
    const curMonth = String(k.getMonth() + 1).padStart(2, '0');
    const curYear = String(k.getFullYear());
    const d123 = formatDateDmy(noticeRow['123D Date']);
    const dDue = formatDateDmy(noticeRow['123D Due Date']);
    const dSuo = formatDateDmy(noticeRow['SuoMoto Date']);
    const dShow = formatDateDmy(noticeRow['ShowCause Date']);
    const name = strVal(noticeRow.Name);
    const addr = strVal(noticeRow.Address);

    return {
      OWNERNAME10: name, OWNERNAME11: name, OWNERNAME: name,
      ADDRESS10: addr, ADDRESS11: addr, ADDRESS: addr,
      '123DDATE': d123, '123DDate': d123,
      '123DDUEDATE': dDue, '123DDueDate': dDue,
      SuoMotoNo: strVal(noticeRow['SuoMoto No.']),
      SuoMotoDate: dSuo, ShowCauseDate: dShow,
      ShowCauseNo: strVal(noticeRow['ShowCause No.']),
      TOTALAREA: String(latestFd ? calcTotalArea(latestFd) : 0),
      FLOORSTRING: latestFd ? calcFloorString(latestFd) : '',
      CONSTRUCTIONYEAR: String(constYear),
      AVSTRING: generateAvString(floorRows, no),
      CURYEAR10: curYear, CURYEAR11: curYear,
      CURMONTH10: curMonth, CURMONTH11: curMonth,
    };
  }

  function replacePlaceholdersInXml(xmlStr, replacements, tablesXml) {
    return xmlStr.replace(/<w:p\b[\s\S]*?<\/w:p>/g, (pXml) => {
      const texts = [];
      pXml.replace(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g, (_, t) => { texts.push(t); return ''; });
      if (!texts.length) return pXml;
      const joined = texts.join('')
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
      if (joined.includes('TABLESPLACEHOLDER')) return tablesXml || '';
      let replaced = joined;
      let changed = false;
      for (const [k, v] of Object.entries(replacements)) {
        if (replaced.includes(k)) {
          replaced = replaced.split(k).join(v);
          changed = true;
        }
      }
      if (!changed) return pXml;
      const pPrMatch = pXml.match(/<w:pPr\b[\s\S]*?<\/w:pPr>/);
      const rPrMatch = pXml.match(/<w:rPr\b[\s\S]*?<\/w:rPr>/);
      const pPr = pPrMatch ? pPrMatch[0] : '';
      const rPr = rPrMatch ? rPrMatch[0] : '';
      const lines = replaced.split('\n');
      const runs = lines.map((ln, idx) =>
        (idx > 0 ? '<w:br/>' : '') + `<w:t xml:space="preserve">${xmlEsc(ln)}</w:t>`
      ).join('');
      return `<w:p>${pPr}<w:r>${rPr}${runs}</w:r></w:p>`;
    });
  }

  async function generateNoticeDocx(templateBuf, noticeRow, floorRows) {
    const entries = await ZM.readZip(templateBuf);
    const rep = buildReplacementsForNotice(noticeRow, floorRows);
    const tablesXml = buildWordTablesXml(floorRows, noticeRow['123D No.']);
    const dec = new TextDecoder('utf-8');
    const enc = new TextEncoder();
    for (const [name, data] of entries.entries()) {
      if (/^word\/(document|header\d*|footer\d*)\.xml$/i.test(name)) {
        const xml = dec.decode(data);
        const outXml = replacePlaceholdersInXml(xml, rep, name === 'word/document.xml' ? tablesXml : '');
        entries.set(name, enc.encode(outXml));
      }
    }
    return ZM.writeZip(entries);
  }

  async function generateNoticesZip(templatesByType, noticeRows, floorRows, opts) {
    opts = opts || {};
    const zipEntries = new Map();
    const generated = [], skipped = [];
    for (const row of noticeRows || []) {
      const no = strVal(row['123D No.']);
      if (!no) continue;
      let nType = opts.forceType || detectNoticeTypeByDates(row).type;
      if (opts.onlyPending && strVal(row.Status).toLowerCase() !== 'pending') continue;
      const tpl = templatesByType[nType];
      if (!tpl) { skipped.push({ noticeNo: no, reason: `Missing ${nType}.docx template` }); continue; }
      const docxBytes = await generateNoticeDocx(tpl, row, floorRows);
      const safeNo = no.replace(/[^A-Za-z0-9_-]+/g, '_');
      const fname = `${nType}_${safeNo}.docx`;
      zipEntries.set(fname, docxBytes);
      generated.push({ noticeNo: no, type: nType, filename: fname });
    }
    const zipBytes = zipEntries.size ? await ZM.writeZip(zipEntries) : null;
    return { zipBytes, generated, skipped };
  }

  const api = {
    FLOOR_MAP, normalizeNoticeString, cleanAddress, extractPropertyAddressFromSubject, cleanFloor,
    extract123dFromText, parseDateDmy, formatDateDmy,
    calcFloorAv, filterFloorData, createDynamic2020Table, calcResiAv, calcCommAv,
    calcTotalArea, calcConstructionYear, calcFloorString, getYearsToProcess, generateAvString,
    detectNoticeTypeByDates, checkNoticePendency, applyEscalationUpdates, fillSuomotoBlanks,
    buildReplacementsForNotice, buildWordTablesXml, generateNoticeDocx, generateNoticesZip,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NoticesCore = api;
})(typeof self !== 'undefined' ? self : this);
