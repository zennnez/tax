/*
 * core.js — client-side port of ExcelDedupe.fuzzy_merge_property_addresses (excel.py)
 * Compares property-tax (ATR) records against electricity-connection records.
 *
 * Pure logic, no DOM. Runs in the page, in a Web Worker, or in Node (tests).
 * Author: Sudeep Kumar · github.com/zennnez/tax
 */
(function (root) {
  'use strict';

  const DATA = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.TaxData;

  /* ------------------------------------------------------------------ *
   * 1. Fuzzy scorers (rapidfuzz-compatible: ratio, token_sort_ratio,
   *    token_set_ratio, partial_ratio). Bit-parallel LCS (Hyyrö) so the
   *    Indel distance stays fast on long address strings.
   * ------------------------------------------------------------------ */
  const SLOT = new Int32Array(65536);       // char code -> pattern slot (1-based), 0 = absent
  let PM = new Uint32Array(2048);           // pattern match masks, [slot * blocks + block]
  let VB = new Uint32Array(64);
  let pmBlocks = 0, pmLen = 0, pmStr = '';

  function pmBuild(s) {
    const m = s.length, blocks = (m + 31) >>> 5, need = m * blocks;
    if (PM.length < need) PM = new Uint32Array(need * 2);
    if (VB.length < blocks) VB = new Uint32Array(blocks * 2);
    PM.fill(0, 0, need);
    let n = 0;
    for (let i = 0; i < m; i++) {
      const c = s.charCodeAt(i);
      let sl = SLOT[c];
      if (!sl) { sl = ++n; SLOT[c] = sl; }
      PM[(sl - 1) * blocks + (i >>> 5)] |= (1 << (i & 31));
    }
    pmBlocks = blocks; pmLen = m; pmStr = s;
  }
  function pmRelease() {
    for (let i = 0; i < pmStr.length; i++) SLOT[pmStr.charCodeAt(i)] = 0;
  }
  function popcnt(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24;
  }
  // LCS length of the active pattern against text[from, to)
  function lcsRange(text, from, to) {
    const B = pmBlocks, V = VB;
    for (let b = 0; b < B; b++) V[b] = 0xFFFFFFFF;
    for (let k = from; k < to; k++) {
      const sl = SLOT[text.charCodeAt(k)];
      if (!sl) continue;
      const base = (sl - 1) * B;
      let carry = 0;
      for (let b = 0; b < B; b++) {
        const v = V[b], pm = PM[base + b], u = (v & pm) >>> 0;
        const sum = v + u + carry;
        V[b] = ((sum >>> 0) | (v & ~pm)) >>> 0;
        carry = sum > 4294967295 ? 1 : 0;
      }
    }
    let zeros = 0;
    for (let b = 0; b < B; b++) {
      let x = (~V[b]) >>> 0;
      if (b === B - 1) {
        const rem = pmLen & 31;
        if (rem) x &= ((1 << rem) - 1) >>> 0;
      }
      zeros += popcnt(x);
    }
    return zeros;
  }
  const simFromLcs = (la, lb, lcs) => {
    const sum = la + lb;
    if (sum === 0) return 1;
    return 1 - (sum - 2 * lcs) / sum;
  };

  function ratio(a, b) {
    if (!a.length && !b.length) return 100;
    if (!a.length || !b.length) return 0;
    let p = a, t = b;
    if (a.length > b.length) { p = b; t = a; }
    pmBuild(p);
    const l = lcsRange(t, 0, t.length);
    pmRelease();
    return simFromLcs(a.length, b.length, l) * 100;
  }

  // needle (shorter) searched in hay (longer); mirrors rapidfuzz _partial_ratio_impl
  function partialImpl(s1, s2) {
    const len1 = s1.length, len2 = s2.length;
    if (!len1) return 0;
    pmBuild(s1);
    const cntP = new Int32Array(len1 + 1), cntW = new Int32Array(len1 + 1);
    for (let i = 0; i < len1; i++) cntP[SLOT[s1.charCodeAt(i)]]++;
    let best = 0, inter = 0, done = false;

    const add = (k) => {
      const sl = SLOT[s2.charCodeAt(k)];
      if (sl) { if (cntW[sl] < cntP[sl]) inter++; cntW[sl]++; }
    };
    const rem = (k) => {
      const sl = SLOT[s2.charCodeAt(k)];
      if (sl) { cntW[sl]--; if (cntW[sl] < cntP[sl]) inter--; }
    };
    const tryWindow = (from, to) => {
      const wl = to - from, sum = len1 + wl;
      if (1 - (sum - 2 * inter) / sum <= best) return;          // upper bound can't win
      const s = simFromLcs(len1, wl, lcsRange(s2, from, to));
      if (s > best) { best = s; if (best === 1) done = true; }
    };

    // prefix windows [0, i)
    for (let i = 1; i < len1 && !done; i++) {
      add(i - 1);
      if (i - 1 < len2 && SLOT[s2.charCodeAt(i - 1)]) tryWindow(0, i);
    }
    // full-length windows [i, i+len1)
    if (!done && len2 - len1 > 0) {
      cntW.fill(0); inter = 0;
      for (let k = 0; k < len1; k++) add(k);
      for (let i = 0; i < len2 - len1 && !done; i++) {
        if (i > 0) { rem(i - 1); add(i + len1 - 1); }
        if (SLOT[s2.charCodeAt(i + len1 - 1)]) tryWindow(i, i + len1);
      }
    }
    // suffix windows [i, len2)
    if (!done) {
      cntW.fill(0); inter = 0;
      for (let k = len2 - len1; k < len2; k++) add(k);
      for (let i = len2 - len1; i < len2 && !done; i++) {
        if (i > len2 - len1) rem(i - 1);
        if (SLOT[s2.charCodeAt(i)]) tryWindow(i, len2);
      }
    }
    pmRelease();
    return best === 1 ? 100 : best * 100;
  }

  function partialRatio(s1, s2) {
    if (!s1.length && !s2.length) return 100;
    let sh = s1, lo = s2;
    if (s1.length > s2.length) { sh = s2; lo = s1; }
    let res = partialImpl(sh, lo);
    if (res !== 100 && s1.length === s2.length) {
      const r2 = partialImpl(lo, sh);
      if (r2 > res) res = r2;
    }
    return res;
  }

  const WS_SPLIT = /\s+/;
  const splitWords = (s) => s.split(WS_SPLIT).filter(Boolean);

  function tokenSortRatio(a, b) {
    const sa = splitWords(a).sort().join(' '), sb = splitWords(b).sort().join(' ');
    return ratio(sa, sb);
  }

  // prepared token info so hot loops don't re-split the same address
  function prepTok(s) {
    const uniq = Array.from(new Set(splitWords(s))).sort();
    return { s, uniq };
  }

  function tokenSetRatioP(A, B) {
    const a = A.uniq, b = B.uniq;
    if (!a.length || !b.length) return 0;
    const inter = [], dab = [], dba = [];
    let i = 0, j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { inter.push(a[i]); i++; j++; }
      else if (a[i] < b[j]) dab.push(a[i++]);
      else dba.push(b[j++]);
    }
    while (i < a.length) dab.push(a[i++]);
    while (j < b.length) dba.push(b[j++]);
    if (inter.length && (!dab.length || !dba.length)) return 100;
    const jab = dab.join(' '), jba = dba.join(' ');
    const abLen = jab.length, baLen = jba.length;
    const sectLen = inter.join(' ').length;
    const sectAbLen = sectLen + (sectLen ? 1 : 0) + abLen, sectBaLen = sectLen + (sectLen ? 1 : 0) + baLen;
    // indel distance of the two difference strings, normalised over the full sect+ab / sect+ba lengths
    let dist = abLen + baLen;
    if (abLen && baLen) {
      let p = jab, t = jba;
      if (jab.length > jba.length) { p = jba; t = jab; }
      pmBuild(p); const l = lcsRange(t, 0, t.length); pmRelease();
      dist = abLen + baLen - 2 * l;
    }
    let result = (1 - dist / (sectAbLen + sectBaLen)) * 100;
    if (!sectLen) return result;
    const r1 = (1 - (1 + abLen) / (sectLen + sectAbLen)) * 100;
    const r2 = (1 - (1 + baLen) / (sectLen + sectBaLen)) * 100;
    return Math.max(result, r1, r2);
  }
  const tokenSetRatio = (a, b) => tokenSetRatioP(prepTok(a), prepTok(b));

  const fuzz = { ratio, partialRatio, tokenSortRatio, tokenSetRatio, tokenSetRatioP, prepTok };

  /* ------------------------------------------------------------------ *
   * 2. Text normalisation (ExcelDedupe.normalize_address & friends)
   * ------------------------------------------------------------------ */
  const toRepl = (r) => r.replace(/\\(\d)/g, (m, d) => '$' + d);
  const REPLACEMENTS = DATA.replacements.map(([p, r]) => [new RegExp(p, 'gi'), toRepl(r)]);
  const SPECIALS = DATA.special.map(([p, r]) => [new RegExp(p, 'gi'), toRepl(r)]);
  const REMOVALS = DATA.removals.map((p) => new RegExp(p, 'gi'));
  const COLONIES = DATA.colonies;
  const WS = /\s+/g;

  const isBlank = (v) => v === null || v === undefined || (typeof v === 'number' && isNaN(v));
  const str = (v) => (isBlank(v) ? '' : (v instanceof Date ? v.toISOString().slice(0, 10) : String(v)));

  function removeRepeatingTextPhrases(address, maxLen = 4) {
    if (!address) return '';
    const tokens = address.split(WS_SPLIT).filter(Boolean), n = tokens.length;
    if (n <= 4) return address;
    const isText = (arr) => arr.every((t) => !/\d/.test(t));
    const seen = new Map(), drop = new Set();
    for (let len = 1; len <= maxLen; len++) {
      for (let i = 0; i + len <= n; i++) {
        const ph = tokens.slice(i, i + len);
        if (!isText(ph)) continue;
        const key = ph.join('\u0001');
        if (seen.has(key)) { const p = seen.get(key); for (let k = p; k < p + len; k++) drop.add(k); }
        seen.set(key, i);
      }
    }
    return tokens.filter((_, i) => !drop.has(i)).join(' ');
  }

  function normalizeAddress(address, electricity) {
    if (isBlank(address) || address === '') return '';
    let addr = str(address).toUpperCase().trim().replace(WS, ' ');
    if (electricity) {
      addr = addr.replace(/\bLANDMARK\b.*$/, '');
      addr = addr.replace(/\b\d{6}\b/g, '');
      addr = addr.replace(/\bDELHI\b/g, '');
      addr = addr.replace(/\bBLK-?\s*[A-Z0-9]*/g, '');
      addr = addr.replace(/\bTYP-\s*\w+/g, '');
    }
    for (const [re, rep] of SPECIALS) addr = addr.replace(re, rep);
    for (const [re, rep] of REPLACEMENTS) addr = addr.replace(re, rep);
    const nt = addr.split(WS_SPLIT).filter(Boolean).length;
    if (nt > 8 && nt < 25) addr = removeRepeatingTextPhrases(addr);
    for (const re of REMOVALS) addr = addr.replace(re, '');
    addr = addr.replace(/,\s*,\s*/g, ', ').replace(/\s*,\s*/g, ', ');
    addr = addr.replace(WS, ' ').replace(/,\s*,/g, ',');
    return addr.trim().replace(/^,+|,+$/g, '');
  }

  function normalizeName(name) {
    if (isBlank(name)) return '';
    return str(name).toUpperCase().trim().replace(/[^A-Z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  const numericTokens = (a) => Array.from(new Set(a.match(/\d+/g) || []));

  const LOC_IGNORE = new Set(['HOUSE', 'NO', 'PLOT', 'KHASRA', 'SHOP', 'FLOOR', 'GROUND', 'FIRST', 'SECOND', 'THIRD',
    'BLOCK', 'ROAD', 'RD', 'STREET', 'MARG', 'GALI', 'CITY', 'BLK', 'TYP', 'OWNED', 'RENTED', 'GF', 'FF', 'SF', 'UPPER',
    'LOWER', 'VILLAGE', 'SECTOR', 'NAGAR', 'FLR', 'FRONT', 'REAR', 'PORTION']);
  const LOC_SUFFIXES = ['ADARSH NAGAR', 'JAHANGIRPURI', 'AZADPUR', 'SANJAY NAGAR'].map((s) => new RegExp('\\b' + s + '\\b', 'g'));
  const ALPHA = /^\p{L}+$/u;

  function localityKeys(address) {
    if (!address) return [''];
    let addr = address;
    for (const re of LOC_SUFFIXES) addr = addr.replace(re, ' ');
    addr = addr.replace(WS, ' ').trim();
    const w = addr.split(WS_SPLIT).filter((x) => x && ALPHA.test(x) && !LOC_IGNORE.has(x) && x.length >= 3);
    const n = w.length, keys = [];
    if (n >= 2) keys.push(w.slice(-2).join(' '));
    if (n >= 4) keys.push(w.slice(-4, -2).join(' '));
    if (n >= 1) keys.push(w[0]);
    if (n >= 3) keys.push(w.slice(-3, -1).join(' '));
    const out = Array.from(new Set(keys.filter(Boolean)));
    return out.length ? out : [''];
  }

  const LINE_SPLIT = new RegExp('\\r\\n|[\\n\\r\\v\\f\\x1c-\\x1e\\x85\\u2028\\u2029]');
  function splitNextlineMerged(v) {
    if (isBlank(v) || v === '') return [];
    const out = new Set();
    for (const p of str(v).split(LINE_SPLIT)) {
      const n = normalizeAddress(p, true);
      if (n) out.add(n);
    }
    return Array.from(out);
  }

  /* ------------------------------------------------------------------ *
   * 3. Colony fill (ExcelDedupe.add_colonies / best_colony_match)
   * ------------------------------------------------------------------ */
  const colonyTokens = (t) => t.toLowerCase().replace(/[-_/.,()]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const COLONY_KEYS = COLONIES.map(([k, v]) => [k, v, new Set(colonyTokens(k))]);

  function bestColonyMatch(query) {
    const qt = new Set(colonyTokens(query)), ql = query.toLowerCase();
    let bestV = null, bestS = -1;
    for (const [k, v, kt] of COLONY_KEYS) {
      let s = 0;
      for (const t of kt) if (qt.has(t)) s++;
      if (ql.includes(k)) s += 5;
      if (s > bestS) { bestS = s; bestV = v; }
    }
    return [bestV, bestS];
  }

  function addColonies(table) {
    const rows = table.rows.map((r) => Object.assign({}, r));
    let matched = 0;
    for (const r of rows) {
      r['Colony'] = '';
      const n = normalizeAddress(r['Property Address'], true);
      if (!n) continue;
      const [v, s] = bestColonyMatch(n);
      if (s > 0 && v) { r['Colony'] = v; matched++; }
    }
    const headers = table.headers.includes('Colony') ? table.headers.slice() : table.headers.concat(['Colony']);
    return { headers, rows, matched };
  }

  /* ------------------------------------------------------------------ *
   * 4. Pair scoring
   * ------------------------------------------------------------------ */
  const scoreName = (a, b) => (!a || !b) ? 0 : Math.max(tokenSortRatio(a, b), partialRatio(a, b));
  function scoreColony(colonies, addrP) {
    if (!colonies.length || !addrP.s) return 0;
    let best = 0;
    for (const c of colonies) { const s = tokenSetRatioP(prepTok(c), addrP); if (s > best) best = s; }
    return best;
  }
  function scoreWard(w1, w2) {
    if (!w1.length || !w2.length) return 0;
    const set2 = new Set(w2);
    for (const w of w1) if (set2.has(w)) return 100;
    for (const a of w1) for (const b of w2) if (partialRatio(a, b) > 90) return 90;
    return 0;
  }
  // ward weight is intentionally 0 here: the original calls _final_score(n, a, c, None)
  // Python round(x, 2): exact binary ties (…125, …375, …625, …875) go to the even neighbour
  function pyRound2(x) {
    const y = x * 100, fl = Math.floor(y);
    if (y - fl === 0.5 && Number.isInteger(x * 8)) return (fl % 2 === 0 ? fl : fl + 1) / 100;
    return Number(x.toFixed(2));
  }
  const finalScore = (n, a, c) => pyRound2(0.05 * n + 0.60 * a + 0.15 * c);

  /* ------------------------------------------------------------------ *
   * 5. Preparation: normalise, fix wards, drop junk rows
   * ------------------------------------------------------------------ */
  const WRONG_LOCALITY = { naniwala: 'dhirpur', nanivala: 'dhirpur' };
  const WRONG_ADDRESS = ['m2k victoria'];
  const reLoc = new RegExp('\\b(' + Object.keys(WRONG_LOCALITY).join('|') + ')\\b');
  const reWrong = new RegExp('\\b(' + WRONG_ADDRESS.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b');

  /**
   * table: {headers, rows}. Needs canonical columns: 'Property Address', 'Ward';
   * optional 'Owner Name', 'Colony'.
   * Returns {recs, excluded}. rec.i is the row index in table.rows.
   */
  function prepare(table) {
    const recs = [], excluded = [];
    const hasOwner = table.headers.includes('Owner Name'), hasColony = table.headers.includes('Colony');
    table.rows.forEach((row, i) => {
      const rawAddr = str(row['Property Address']);
      const low = rawAddr.toLowerCase();
      let wardVal = row['Ward'];
      let wardFixed = false;
      const m = low.match(reLoc);
      if (m) { wardVal = WRONG_LOCALITY[m[1]]; wardFixed = true; }
      if (reWrong.test(low)) { excluded.push({ i, reason: 'Wrong address (known bad entry)' }); return; }
      const norm = normalizeAddress(rawAddr, true);
      const nums = numericTokens(norm);
      if (!nums.length) { excluded.push({ i, reason: 'No house/plot number (dummy address)' }); return; }
      recs.push({
        i, norm, len: norm.length, nums,
        locKeys: localityKeys(norm),
        wardTokens: splitNextlineMerged(wardVal),
        colonyTokens: hasColony ? splitNextlineMerged(row['Colony']) : [],
        normName: hasOwner ? normalizeName(row['Owner Name']) : '',
        wardFixed,
      });
    });
    return { recs, excluded };
  }

  const normWard = (w, union) => { for (const g of union) if (g.includes(w)) return g[0]; return w; };

  /**
   * Ward filter + per-ward job list. Mirrors _filter_common_wards and the
   * "Step 3" loop (a record belongs to every ward it lists).
   */
  function planWards(P1, P2, union) {
    union = union || [];
    const w1 = new Set(), w2 = new Set();
    P1.forEach((r) => r.wardTokens.forEach((w) => w1.add(w)));
    P2.forEach((r) => r.wardTokens.forEach((w) => w2.add(w)));
    const n1 = new Set([...w1].map((w) => normWard(w, union)));
    const n2 = new Set([...w2].map((w) => normWard(w, union)));
    const common = new Set([...n1].filter((w) => n2.has(w)));
    const hasCommon = (r) => r.wardTokens.some((w) => common.has(normWard(w, union)));
    const keep1 = P1.map(hasCommon), keep2 = P2.map(hasCommon);

    const n2o = new Map();
    new Set([...w1, ...w2]).forEach((w) => {
      const n = normWard(w, union);
      if (!n2o.has(n)) n2o.set(n, new Set());
      n2o.get(n).add(w);
    });
    const jobs = [];
    [...common].sort().forEach((nw) => {
      const originals = n2o.get(nw) || new Set([nw]);
      const hit = (r) => r.wardTokens.some((w) => originals.has(w));
      const d1 = [], d2 = [];
      P1.forEach((r, p) => { if (keep1[p] && hit(r)) d1.push(p); });
      P2.forEach((r, p) => { if (keep2[p] && hit(r)) d2.push(p); });
      if (d1.length && d2.length) jobs.push({ ward: nw, d1, d2 });
    });
    return { jobs, common: [...common].sort(), keep1, keep2 };
  }

  /* ------------------------------------------------------------------ *
   * 6. Matching (ExcelDedupe._match_worker), sharded for Web Workers
   * ------------------------------------------------------------------ */
  const SEP = '\u0001';
  function matchJob(P1, P2, job, opts, shard, shards, onRow) {
    const threshold = opts.threshold, topN = opts.topN;
    const blocks = new Map(), byLoc = new Map();
    for (const pos of job.d2) {
      const r = P2[pos];
      if (!r.tok) r.tok = prepTok(r.norm);
      for (const wt of r.wardTokens) for (const lk of r.locKeys) {
        const key = wt + SEP + lk;
        let b = blocks.get(key);
        if (!b) { b = []; blocks.set(key, b); let l = byLoc.get(lk); if (!l) byLoc.set(lk, (l = [])); l.push(key); }
        b.push(pos);
      }
    }
    const out = [];
    job.d1.forEach((p1, order) => {
      if (order % shards !== shard) return;
      const r1 = P1[p1];
      const pool = new Map();
      const loc = r1.locKeys;
      for (const w of r1.wardTokens) for (const lk of loc) {
        const b = blocks.get(w + SEP + lk);
        if (b) { for (const pos of b) if (!pool.has(pos)) pool.set(pos, true); }
        else {
          for (const l of loc) {
            const keys = byLoc.get(l);
            if (keys) for (const k of keys) for (const pos of blocks.get(k)) if (!pool.has(pos)) pool.set(pos, true);
          }
        }
      }
      if (pool.size) {
        if (!r1.tok) r1.tok = prepTok(r1.norm);
        const poss = Array.from(pool.keys()), sc = new Float64Array(poss.length);
        for (let k = 0; k < poss.length; k++) {
          const r2 = P2[poss[k]];
          if (!r1.norm || !r2.norm) { sc[k] = 0; continue; }
          const ts = tokenSetRatioP(r1.tok, r2.tok);
          sc[k] = ts === 100 ? 100 : Math.max(ts, partialRatio(r1.norm, r2.norm));
        }
        const idx = Array.from(poss.keys()).sort((a, b) => (sc[b] - sc[a]) || (a - b)).slice(0, Math.min(topN, poss.length));
        let rank = 0;
        for (const k of idx) {
          const p2 = poss[k], r2 = P2[p2];
          if (Math.abs(r1.len - r2.len) > 60) continue;
          const addrScore = sc[k];
          const w = scoreWard(r1.wardTokens, r2.wardTokens);
          const n = scoreName(r1.normName, r2.normName);
          const c = scoreColony(r1.colonyTokens, r2.tok);
          const fin = finalScore(n, addrScore, c);
          if (r1.nums.length && r2.nums.length) {
            const s2 = new Set(r2.nums);
            if (!r1.nums.some((x) => s2.has(x))) continue;
          }
          if (fin >= threshold) out.push({ p1, p2, order, rank: rank++, score: fin, ward: w, name: n, addr: addrScore, colony: c });
        }
      }
      if (onRow) onRow();
    });
    return out;
  }

  /** Single-threaded runner; the page uses workers and falls back to this. */
  function matchAllSync(P1, P2, jobs, opts, onProgress) {
    let done = 0;
    return jobs.map((job) => matchJob(P1, P2, job, opts, 0, 1, () => { if (onProgress && (++done % 20 === 0)) onProgress(20); }));
  }

  /* ------------------------------------------------------------------ *
   * 7. Assembly (merge original columns, clusters, best match, summary)
   * ------------------------------------------------------------------ */
  const DEFAULT_HIDE = ['_sno_num', '_score_num', '_group_best', 'df1_index', 'df2_index', 'match_score', 'name_score', 'address_score',
    'colony_score', 'AutoGen No.', 'AutoGen Date', 'Floor', 'UAV', 'Covered Area', 'Use', 'Occupancy', 'Age', 'Structure',
    'AV', 'FY', 'Notice No', '123D', '123AB', '175', 'Suo-Moto', 'Suo-Moto AV', 'Show Cause', '156', '138', 'Warrant',
    'Reminder 123D', 'Reminder 123AB', 'DEMAND NOTICE', 'REMINDER DEMAND NOTICE', 'Status Description', 'Total Area(sq m)',
    'Occupancy Factor', 'Use Factor', 'Scheme Type',
    '04-05', '05-06', '06-07', '07-08', '08-09', '09-10', '10-11', '11-12', '12-13', '13-14', '14-15', '15-16', '16-17', '17-18', '18-19', '19-20',
    '04-05_hq', '05-06_hq', '06-07_hq', '07-08_hq', '08-09_hq', '09-10_hq', '10-11_hq', '11-12_hq', '12-13_hq', '13-14_hq', '14-15_hq', '15-16_hq', '16-17_hq', '17-18_hq', '18-19_hq', '19-20_hq',
    'Total', 'Total_hq', 'Latitude', 'Longitude', 'GeoTagging Date', 'Under Filer',
    'Non-Filer Year', 'ZONE', 'cluster_rank', 'group_rank', '_matched_ward', 'Zone', 'ward_score'];
  const DEFAULT_FRONT = ['S. No.', 'S. No. (per cluster)', 'cluster_id', 'Best Match', 'Match %', 'CA NUMBER', 'UPIC No.',
    'Owner Name_tax', 'Property Address_tax', 'Owner Name_elec', 'Property Address_elec', 'Mobile No.', 'Colony', 'Ward_tax', 'Ward_elec', 'Property Type'];
  const DEFAULT_BACK = ['Notice Category', '20-21', '21-22', '22-23', '23-24', '24-25', '25-26', '26-27', '20-21_hq', '21-22_hq',
    '22-23_hq', '23-24_hq', '24-25_hq', '25-26_hq', '26-27_hq', 'Samriddhi 22-23', 'Suniyo 26-27', 'Suniyo 26-27_hq'];

  const cleanId = (v) => { const s = str(v).trim(); return (s === '' || s === 'nan' || s === 'NaN' || s === 'None') ? null : s; };
  const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  /**
   * Build the output table.
   * tax/elec: {headers, rows}; prepT/prepE: {recs, excluded}; plan; results: per-job arrays of match items.
   * opts: {anchor:'elec'|'tax', includeUnmatched, showScores, hide, front, back}
   */
  function assemble(tax, elec, prepT, prepE, plan, results, opts) {
    const P1 = prepT.recs, P2 = prepE.recs;
    const anchorTax = opts.anchor === 'tax';
    const ID_T = 'UPIC No.', ID_E = 'CA NUMBER';

    // 7a. gather pairs, dedupe across wards, keep scan order (job -> tax row -> rank)
    const seen = new Set(), pairs = [];
    results.forEach((items, ji) => {
      items.slice().sort((a, b) => (a.order - b.order) || (a.rank - b.rank)).forEach((it) => {
        const k = P1[it.p1].i + ':' + P2[it.p2].i;
        if (seen.has(k)) return;
        seen.add(k);
        pairs.push({ ti: P1[it.p1].i, ei: P2[it.p2].i, ward: plan.jobs[ji].ward, it });
      });
    });

    // 7b. column naming (renames + pandas-style _x/_y for overlaps)
    const REN = ['Owner Name', 'Property Address', 'Ward'];
    const tcols = tax.headers.map((h) => REN.includes(h) ? h + '_tax' : h);
    const ecols = elec.headers.map((h) => REN.includes(h) ? h + '_elec' : h);
    const eset = new Set(ecols), tset = new Set(tcols);
    const tOut = tcols.map((h) => eset.has(h) ? h + '_x' : h);
    const eOut = ecols.map((h) => tset.has(h) ? h + '_y' : h);

    const scoreCols = ['match_score', 'ward_score', 'name_score', 'address_score', 'colony_score'];
    const merged = ['cluster_id'].concat(scoreCols, tOut, eOut, ['Match %', 'Best Match']);

    const mk = (trow, erow) => {
      const o = {};
      if (trow) tax.headers.forEach((h, k) => { o[tOut[k]] = trow[h]; });
      if (erow) elec.headers.forEach((h, k) => { o[eOut[k]] = erow[h]; });
      return o;
    };

    // 7c. matched rows
    const rows = pairs.map((p) => {
      const o = mk(tax.rows[p.ti], elec.rows[p.ei]);
      const anchorVal = anchorTax ? cleanId(tax.rows[p.ti][ID_T]) : cleanId(elec.rows[p.ei][ID_E]);
      o.cluster_id = anchorVal !== null ? anchorVal : 'UNANCHORED_' + (anchorTax ? p.ti : p.ei);
      o.match_score = p.it.score; o.ward_score = p.it.ward; o.name_score = p.it.name;
      o.address_score = p.it.addr; o.colony_score = p.it.colony;
      o['Match %'] = p.it.score;
      o._ti = p.ti; o._matched = true;
      return o;
    });

    // best match = highest score per tax row (rank "first" after sort by cluster, score desc)
    rows.sort((a, b) => cmpStr(a.cluster_id, b.cluster_id) || (b.match_score - a.match_score));
    const bestFor = new Map();
    rows.forEach((o) => { if (!bestFor.has(o._ti)) bestFor.set(o._ti, o); });
    rows.forEach((o) => { o['Best Match'] = bestFor.get(o._ti) === o; });

    // 7d. cluster order: best score desc, then id
    const clusterBest = new Map(), clusterRows = new Map();
    rows.forEach((o) => {
      clusterBest.set(o.cluster_id, Math.max(clusterBest.get(o.cluster_id) ?? -Infinity, o.match_score));
      if (!clusterRows.has(o.cluster_id)) clusterRows.set(o.cluster_id, []);
      clusterRows.get(o.cluster_id).push(o);
    });
    const order = Array.from(clusterBest.keys()).sort((a, b) => (clusterBest.get(b) - clusterBest.get(a)) || cmpStr(a, b));
    const clusterNo = new Map(order.map((c, i) => [c, i + 1]));
    const sorted = [];
    order.forEach((c) => clusterRows.get(c).forEach((o) => sorted.push(o)));

    // 7e. unmatched rows (appended below, tax first then electricity)
    const matchedT = new Set(pairs.map((p) => p.ti)), matchedE = new Set(pairs.map((p) => p.ei));
    let unT = 0, unE = 0;
    if (opts.includeUnmatched) {
      P1.forEach((r, p) => {
        if (!plan.keep1[p] || matchedT.has(r.i)) return;
        const o = mk(tax.rows[r.i], null); o['Best Match'] = false; o._matched = false; sorted.push(o); unT++;
      });
      P2.forEach((r, p) => {
        if (!plan.keep2[p] || matchedE.has(r.i)) return;
        const o = mk(null, elec.rows[r.i]); o['Best Match'] = false; o._matched = false; sorted.push(o); unE++;
      });
    }
    sorted.forEach((o, i) => {
      o['S. No.'] = i + 1;
      o['S. No. (per cluster)'] = o._matched ? clusterNo.get(o.cluster_id) : '';
    });

    // 7f. column order
    const hide = new Set(opts.hide || DEFAULT_HIDE);
    if (opts.showScores) ['match_score', 'name_score', 'address_score', 'colony_score'].forEach((c) => hide.delete(c));
    hide.add('_ti'); hide.add('_matched');
    const front = opts.front || DEFAULT_FRONT, back = opts.back || DEFAULT_BACK;
    const all = ['S. No.', 'S. No. (per cluster)'].concat(merged).filter((c) => !hide.has(c));
    const lower = new Map(all.map((c) => [c.toLowerCase(), c]));
    const pick = (list) => list.map((c) => lower.get(c.toLowerCase())).filter(Boolean);
    const f = pick(front), b = pick(back).filter((c) => !f.includes(c));
    const used = new Set(f.concat(b));
    const columns = f.concat(all.filter((c) => !used.has(c)), b);

    // 7g. summary (one row per cluster)
    const conf = (s) => (s >= 70 ? 'HIGH' : s >= 50 ? 'MEDIUM' : s >= 30 ? 'LOW' : 'POOR');
    const summary = order.map((c) => {
      const grp = clusterRows.get(c), top = grp.slice().sort((a, b) => b.match_score - a.match_score)[0];
      const best = Math.max(...grp.map((g) => g.match_score));
      const avg = grp.reduce((s, g) => s + g.match_score, 0) / grp.length;
      const row = { cluster_id: c, Num_Matches: grp.length, Confidence: conf(best), Best_Score: Number(best.toFixed(1)), Avg_Score: Number(avg.toFixed(1)) };
      ['Property Address_tax', 'Property Address_elec'].forEach((k) => { const key = tOut.concat(eOut).find((x) => x === k); if (key) row[k] = top[k]; });
      const wk = ['Ward_tax', 'Ward_elec'].find((k) => tOut.includes(k) || eOut.includes(k));
      if (wk) row[wk] = top[wk];
      return row;
    });

    // 7h. excluded rows (junk filters + wards missing from the other file)
    const excluded = [];
    const addEx = (src, tbl, list, keep, P, idCol) => {
      list.forEach((e) => excluded.push(exRow(src, tbl, e.i, e.reason, idCol)));
      P.forEach((r, p) => { if (!keep[p]) excluded.push(exRow(src, tbl, r.i, 'Ward not present in the other file', idCol)); });
    };
    const exRow = (src, tbl, i, reason, idCol) => {
      const r = tbl.rows[i];
      return { Source: src, Reason: reason, 'Row in file': i + 2, ID: str(r[idCol]), 'Owner Name': str(r['Owner Name']), 'Property Address': str(r['Property Address']), Ward: str(r['Ward']) };
    };
    addEx('Property tax', tax, prepT.excluded, plan.keep1, P1, ID_T);
    addEx('Electricity', elec, prepE.excluded, plan.keep2, P2, ID_E);

    const wardFixed = P1.filter((r) => r.wardFixed).length + P2.filter((r) => r.wardFixed).length;
    return {
      columns, rows: sorted, summary, excluded, clusterOrder: order,
      stats: {
        taxRows: tax.rows.length, elecRows: elec.rows.length, taxUsed: P1.length, elecUsed: P2.length,
        wards: plan.common, pairs: pairs.length, clusters: order.length,
        taxMatched: matchedT.size, elecMatched: matchedE.size,
        taxUnmatched: P1.filter((r, p) => plan.keep1[p] && !matchedT.has(r.i)).length,
        elecUnmatched: P2.filter((r, p) => plan.keep2[p] && !matchedE.has(r.i)).length,
        excluded: excluded.length, wardFixed,
      },
    };
  }

  /* ------------------------------------------------------------------ *
   * 8. Column mapping helpers + top-level pipeline
   * ------------------------------------------------------------------ */
  const CANON = {
    address: ['Property Address'], owner: ['Owner Name'], ward: ['Ward'], colony: ['Colony'],
  };
  const GUESS = {
    address: [/^property address$/i, /address/i],
    owner: [/^owner name/i, /owner/i, /^name$/i, /consumer name|applicant/i],
    ward: [/^ward$/i, /ward/i],
    colony: [/^colony$/i, /colony|locality/i],
    tax_id: [/^upic no\.?$/i, /upic/i],
    elec_id: [/^ca number$/i, /^ca no/i, /\bca\b/i],
  };
  function guessColumn(headers, kind) {
    for (const re of GUESS[kind]) { const h = headers.find((x) => re.test(String(x).trim())); if (h) return h; }
    return '';
  }

  /** Rename user-mapped columns to the canonical names the module expects. */
  function canonicalize(table, map, idCanon) {
    const want = { address: 'Property Address', owner: 'Owner Name', ward: 'Ward', colony: 'Colony', id: idCanon };
    const rename = {};
    for (const k of Object.keys(want)) if (map[k] && map[k] !== want[k]) rename[map[k]] = want[k];
    const targets = new Set(Object.values(rename));
    const headers = table.headers.map((h) => (rename[h] ? rename[h] : (targets.has(h) ? h + ' (original)' : h)));
    const idx = table.headers.map((h) => (rename[h] ? rename[h] : (targets.has(h) ? h + ' (original)' : h)));
    const rows = table.rows.map((r) => { const o = {}; table.headers.forEach((h, k) => { o[idx[k]] = r[h]; }); return o; });
    return { headers, rows };
  }

  function validate(tax, elec, opts) {
    const errs = [];
    const need = (t, name, cols) => cols.forEach((c) => { if (!t.headers.includes(c)) errs.push(name + ': missing column "' + c + '"'); });
    need(tax, 'Property tax file', ['Property Address', 'Ward']);
    need(elec, 'Electricity file', ['Property Address', 'Ward']);
    if (opts.anchor === 'tax') need(tax, 'Property tax file', ['UPIC No.']); else need(elec, 'Electricity file', ['CA NUMBER']);
    return errs;
  }

  const DEFAULTS = { threshold: 20, topN: 5, anchor: 'elec', includeUnmatched: true, showScores: false, fillColony: true, wardsUnion: [] };

  /** Stage 1: everything before matching. */
  function plan(tax, elec, userOpts) {
    const opts = Object.assign({}, DEFAULTS, userOpts || {});
    const errs = validate(tax, elec, opts);
    if (errs.length) { const e = new Error(errs.join('\n')); e.validation = errs; throw e; }
    let colonyAdded = { tax: 0, elec: 0 };
    const emptyColony = (t) => !t.headers.includes('Colony') || t.rows.every((r) => !str(r['Colony']).trim());
    if (opts.fillColony) {
      if (emptyColony(tax)) { const r = addColonies(tax); tax = { headers: r.headers, rows: r.rows }; colonyAdded.tax = r.matched; }
      if (emptyColony(elec)) { const r = addColonies(elec); elec = { headers: r.headers, rows: r.rows }; colonyAdded.elec = r.matched; }
    }
    const prepT = prepare(tax), prepE = prepare(elec);
    const p = planWards(prepT.recs, prepE.recs, opts.wardsUnion);
    return { tax, elec, prepT, prepE, plan: p, opts, colonyAdded };
  }

  /** Stage 3: after matching. */
  function finish(ctx, results) {
    const out = assemble(ctx.tax, ctx.elec, ctx.prepT, ctx.prepE, ctx.plan, results, ctx.opts);
    out.stats.colonyFilled = ctx.colonyAdded;
    return out;
  }

  /** Convenience: whole pipeline, single-threaded. */
  function runSync(tax, elec, userOpts, onProgress) {
    const ctx = plan(tax, elec, userOpts);
    const results = matchAllSync(ctx.prepT.recs, ctx.prepE.recs, ctx.plan.jobs, ctx.opts, onProgress);
    return finish(ctx, results);
  }

  const api = {
    fuzz, normalizeAddress, normalizeName, localityKeys, splitNextlineMerged, addColonies, bestColonyMatch,
    prepare, planWards, matchJob, matchAllSync, assemble, plan, finish, runSync, canonicalize, guessColumn,
    DEFAULTS, DEFAULT_HIDE, DEFAULT_FRONT, DEFAULT_BACK, _internal: { finalScore, scoreWard, scoreName, scoreColony },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TaxCore = api;
})(typeof self !== 'undefined' ? self : this);
