/*
 * tax-calc-core.js — Pure JS port of MCD Delhi Property Tax Calculator (Unit Area Method).
 * Source: services/flask_server/mcd_property_tax.py & factors.json & export_service.py.
 * Works in browser and Node (tests). No DOM.
 * Author: Sudeep Kumar · github.com/zennnez/tax
 */
(function (root) {
  'use strict';

  const DEFAULT_FACTORS = {
    occupancy_values: { self: 'self', rented: 'rented' },
    education_cess_rate: 0.01,
    fy_edu_cess_from: 2022,
    ownership_rebate: { factors: { '2004': 100.0 }, rate: 0.3 },
    age_factor_by_decade: {
      '1950': 0.5, '1960': 0.6, '1970': 0.7, '1980': 0.8,
      '1990': 0.9, '2000': 1.0, '2010': 1.0, '2020': 1.0,
    },
    year_config: {
      '2004': {
        age_cap: 1.0, age_enhanced: {},
        use_factors: { residential: 1, educational: 2, industrial: 3, commercial: 4 },
        occ_factors: {
          '1': { self: 1.0, rented: 2.0 }, '2': { self: 1.0, rented: 1.0 },
          '3': { self: 1.0, rented: 1.0 }, '4': { self: 1.0, rented: 1.0 },
        },
        industrial_mult: 1,
        rates: {
          '1': [{ uav_lt: 270, rate: 0.06 }, { rate: 0.1 }],
          '2': [{ rate: 0.1 }], '3': [{ rate: 0.1 }], '4': [{ rate: 0.1 }],
        },
      },
      '2010': {
        age_cap: 1.0, age_enhanced: {},
        use_factors: { residential: 1, educational: 2, industrial: 3, commercial: 4 },
        occ_factors: {
          '1': { self: 1.0, rented: 2.0 }, '2': { self: 1.0, rented: 1.0 },
          '3': { self: 1.0, rented: 1.0 }, '4': { self: 1.0, rented: 1.0 },
        },
        industrial_mult: 1,
        rates: {
          '1': [{ uav_lt: 270, rate: 0.07 }, { uav_lt: 500, rate: 0.11 }, { rate: 0.12 }],
          '2': [{ area_lt: 150, uav_lt: 270, rate: 0.1 }, { area_lt: 150, rate: 0.12 }, { rate: 0.2 }],
          '3': [{ area_lt: 150, uav_lt: 270, rate: 0.1 }, { area_lt: 150, rate: 0.12 }, { rate: 0.2 }],
          '4': [{ area_lt: 150, uav_lt: 500, rate: 0.12 }, { area_lt: 150, uav_lt: 270, rate: 0.1 }, { area_lt: 150, rate: 0.15 }, { rate: 0.2 }],
        },
      },
      '2016': {
        age_cap: 1.0, age_enhanced: {},
        use_factors: { residential: 1, educational: 2, industrial: 3, commercial: 4 },
        occ_factors: {
          '1': { self: 1.0, rented: 2.0 }, '2': { self: 1.0, rented: 1.0 },
          '3': { self: 1.0, rented: 1.0 }, '4': { self: 1.0, rented: 1.0 },
        },
        industrial_mult: 1,
        rates: {
          '1': [{ uav_lt: 270, rate: 0.07 }, { uav_lt: 500, rate: 0.11 }, { rate: 0.12 }],
          '2': [{ area_lt: 150, rate: 0.15 }, { rate: 0.2 }],
          '3': [{ area_lt: 150, rate: 0.15 }, { rate: 0.2 }],
          '4': [{ area_lt: 150, uav_lt: 500, rate: 0.12 }, { area_lt: 150, uav_lt: 270, rate: 0.1 }, { area_lt: 150, rate: 0.15 }, { rate: 0.2 }],
        },
      },
      '2020': {
        age_cap: 1.0, age_enhanced: {},
        use_factors: { residential: 1, educational: 2, industrial: 3, commercial: 4 },
        occ_factors: {
          '1': { self: 1.0, rented: 2.0 }, '2': { self: 1.0, rented: 2.0 },
          '3': { self: 1.0, rented: 2.0 }, '4': { self: 1.0, rented: 2.0 },
        },
        industrial_mult: 2,
        rates: {
          '1': [{ uav_lt: 270, rate: 0.07 }, { uav_lt: 500, rate: 0.11 }, { rate: 0.12 }],
          '2': [{ area_lt: 150, rate: 0.15 }, { rate: 0.2 }],
          '3': [{ area_lt: 150, rate: 0.15 }, { rate: 0.2 }],
          '4': [{ area_lt: 150, uav_lt: 500, rate: 0.12 }, { area_lt: 150, uav_lt: 270, rate: 0.1 }, { area_lt: 150, rate: 0.15 }, { rate: 0.2 }],
        },
      },
      '2022': {
        age_cap: 1.0, age_enhanced: {},
        use_factors: { residential: 1, educational: 2, industrial: 3, commercial: 4 },
        occ_factors: {
          '1': { self: 1.0, rented: 2.0 }, '2': { self: 1.0, rented: 2.0 },
          '3': { self: 1.0, rented: 2.0 }, '4': { self: 1.0, rented: 2.0 },
        },
        industrial_mult: 2,
        rates: {
          '1': [{ uav_lt: 270, rate: 0.07 }, { uav_lt: 500, rate: 0.11 }, { rate: 0.12 }],
          '2': [{ area_lt: 139.35, rate: 0.15 }, { rate: 0.2 }],
          '3': [{ area_lt: 139.35, rate: 0.15 }, { rate: 0.2 }],
          '4': [{ area_lt: 139.35, uav_lt: 270, rate: 0.15 }, { rate: 0.2 }],
        },
      },
      '2023': {
        age_cap: 1.2, age_enhanced: { '2010': 1.1, '2020': 1.2 },
        use_factors: { residential: 1, educational: 2, industrial: 3, commercial: 4 },
        occ_factors: {
          '1': { self: 1.0, rented: 2.0 }, '2': { self: 1.0, rented: 1.25 },
          '3': { self: 1.0, rented: 1.25 }, '4': { self: 1.0, rented: 1.25 },
        },
        industrial_mult: 2,
        rates: {
          '1': [{ uav_lt: 270, rate: 0.07 }, { uav_lt: 500, rate: 0.11 }, { rate: 0.12 }],
          '2': [{ area_lt: 139.5, rate: 0.15 }, { rate: 0.2 }],
          '3': [{ area_lt: 139.5, rate: 0.15 }, { rate: 0.2 }],
          '4': [{ area_lt: 139.5, uav_lt: 270, rate: 0.15 }, { rate: 0.2 }],
        },
      },
    },
  };

  const USE_RESIDENTIAL = 1;
  const USE_EDUCATIONAL = 2;
  const USE_INDUSTRIAL = 3;
  const USE_COMMERCIAL = 4;
  const OCC_SELF = 'self';
  const OCC_RENTED = 'rented';

  const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const roundN = (n, d) => { const f = Math.pow(10, d); return Math.round((n + Number.EPSILON) * f) / f; };

  function cloneFactors(f) { return JSON.parse(JSON.stringify(f || DEFAULT_FACTORS)); }

  function parseIsoDate(s) {
    if (s instanceof Date) return new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()));
    const m = String(s || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    const d = new Date();
    return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  }

  function dateIso(d) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
  }

  function addDays(d, n) { return new Date(d.getTime() + n * 86400000); }
  function diffDays(a, b) { return Math.round((a.getTime() - b.getTime()) / 86400000); }

  function getConfigForFy(taxFy, factors) {
    const yc = (factors || DEFAULT_FACTORS).year_config;
    const keys = Object.keys(yc).map(Number).sort((a, b) => a - b);
    let app = keys[0];
    for (const k of keys) if (k <= taxFy) app = k;
    return yc[String(app)];
  }

  function getAgeFactor(constructionYear, config, factors) {
    const afd = (factors || DEFAULT_FACTORS).age_factor_by_decade;
    const decade = Math.floor(constructionYear / 10) * 10;
    const keys = Object.keys(afd).map(Number).sort((a, b) => a - b);
    let app = keys[0];
    for (const k of keys) if (k <= decade) app = k;
    const base = afd[String(app)];
    const enh = config.age_enhanced || {};
    if (String(app) in enh) return enh[String(app)];
    return Math.min(base, config.age_cap != null ? config.age_cap : 1.0);
  }

  function getOccupancyFactor(occupancy, useFactor, config) {
    const entry = (config.occ_factors || {})[String(useFactor)];
    if (!entry) return 1.0;
    const v = entry[occupancy || OCC_SELF];
    return v != null ? v : 1.0;
  }

  function resolveRate(config, uav, combinedArea, useFactor) {
    const rules = (config.rates || {})[String(useFactor)] || (config.rates || {})[String(USE_COMMERCIAL)] || [{ rate: 0.1 }];
    for (const rule of rules) {
      if ('uav_lt' in rule && !(uav < rule.uav_lt)) continue;
      if ('area_lt' in rule && !(combinedArea < rule.area_lt)) continue;
      return rule.rate;
    }
    return 0.1;
  }

  function computeFloorAv(floor, config, factors) {
    const uav = parseFloat(floor.uav) || 0;
    const area = parseFloat(floor.area) || 0;
    if (!uav || !area) return 0.0;
    const age = getAgeFactor(parseInt(floor.construction_year || 2000, 10), config, factors);
    const struc = parseFloat(floor.structure != null ? floor.structure : 1.0);
    const use = parseInt(floor.use_factor != null ? floor.use_factor : USE_RESIDENTIAL, 10);
    const occ = getOccupancyFactor(floor.occupancy || OCC_SELF, use, config);
    return uav * area * age * struc * use * occ;
  }

  function getBaseRateDisplay(baseTax, avTotal) {
    if (avTotal <= 0) return 0;
    return Math.round((baseTax / avTotal) * 100);
  }

  function calculateEducationCess(principalPlusInterest, fy, factors) {
    const f = factors || DEFAULT_FACTORS;
    const fromFy = f.fy_edu_cess_from != null ? f.fy_edu_cess_from : 2022;
    const rate = f.education_cess_rate != null ? f.education_cess_rate : 0.01;
    return fy >= fromFy ? round2(principalPlusInterest * rate) : 0.0;
  }

  function calculateAnnualTaxForFy(floors, fy, avOverride, rateOverridePct, factors) {
    if (!floors || !floors.length) return { baseTax: 0, eduCess: 0, totalTax: 0, avTotal: 0, effRate: 0, rateDisplay: 0 };
    const cfg = getConfigForFy(fy, factors);
    const resiA = floors.filter((f) => parseInt(f.use_factor || 0, 10) === USE_RESIDENTIAL).reduce((s, f) => s + (parseFloat(f.area) || 0), 0);
    const commA = floors.filter((f) => parseInt(f.use_factor || 0, 10) === USE_COMMERCIAL).reduce((s, f) => s + (parseFloat(f.area) || 0), 0);
    const combinedA = resiA + commA;
    const indMult = cfg.industrial_mult != null ? cfg.industrial_mult : 1;

    let baseTax = 0, totalAv = 0;
    for (const f of floors) {
      const av = computeFloorAv(f, cfg, factors);
      if (!av) continue;
      const use = parseInt(f.use_factor != null ? f.use_factor : USE_RESIDENTIAL, 10);
      const rate = resolveRate(cfg, parseFloat(f.uav) || 0, combinedA, use);
      const mult = use === USE_INDUSTRIAL ? indMult : 1;
      totalAv += av;
      baseTax += av * rate * mult;
    }
    baseTax = round2(baseTax);

    if (avOverride != null && rateOverridePct != null) {
      baseTax = (avOverride * rateOverridePct) / 100.0;
      totalAv = avOverride;
    } else if (avOverride != null && totalAv > 0) {
      baseTax = baseTax * (avOverride / totalAv);
      totalAv = avOverride;
    } else if (rateOverridePct != null && totalAv > 0) {
      baseTax = (totalAv * rateOverridePct) / 100.0;
    }

    const totalTax = baseTax;
    const effRate = totalAv ? (totalTax / totalAv) * 100.0 : 0.0;
    const rateDisplay = getBaseRateDisplay(baseTax, totalAv);
    return {
      baseTax: round2(baseTax),
      eduCess: 0.0,
      totalTax: round2(totalTax),
      avTotal: round2(totalAv),
      effRate: roundN(effRate, 4),
      rateDisplay,
    };
  }

  function periodEffectiveDate(period) {
    if (period.effective_from_date) return parseIsoDate(period.effective_from_date);
    const fy = parseInt(period.effective_from_fy || 2004, 10);
    return new Date(Date.UTC(fy > 0 ? fy : 2004, 3, 1));
  }

  function getFloorSegments(assessmentPeriods, fy) {
    const fyStart = new Date(Date.UTC(fy, 3, 1));
    const fyEnd = new Date(Date.UTC(fy + 1, 2, 31));
    const totalDays = diffDays(fyEnd, fyStart) + 1;
    const relevant = [];
    for (const p of assessmentPeriods || []) {
      const ed = periodEffectiveDate(p);
      if (ed <= fyEnd) relevant.push([ed, p]);
    }
    if (!relevant.length) return [];
    relevant.sort((a, b) => a[0] - b[0]);

    const cpSet = new Set([fyStart.getTime()]);
    for (const [ed] of relevant) if (ed > fyStart && ed <= fyEnd) cpSet.add(ed.getTime());
    const changePoints = [...cpSet].sort((a, b) => a - b).map((t) => new Date(t));

    const segs = [];
    for (let i = 0; i < changePoints.length; i++) {
      const segStart = changePoints[i];
      const segEnd = i + 1 < changePoints.length ? addDays(changePoints[i + 1], -1) : fyEnd;
      const segDays = diffDays(segEnd, segStart) + 1;
      const fraction = roundN(segDays / totalDays, 8);
      const app = relevant.filter(([ed]) => ed <= segStart);
      if (!app.length) continue;
      const best = app[app.length - 1][1];
      segs.push({ floors: best.floors || [], fraction, dateFrom: segStart, dateTo: segEnd });
    }
    return segs;
  }

  function monthsElapsed(fyStart, asOf) {
    return Math.max(0, (asOf.getUTCFullYear() - fyStart) * 12 + (asOf.getUTCMonth() - 3));
  }

  function currentFyStart(asOf) {
    return asOf.getUTCMonth() >= 3 ? asOf.getUTCFullYear() : asOf.getUTCFullYear() - 1;
  }

  function computeRebateForRange(assessmentPeriods, startFy, endFy, factors) {
    const reb = (factors || DEFAULT_FACTORS).ownership_rebate || { factors: { '2004': 100 }, rate: 0.3 };
    const rebKeys = Object.keys(reb.factors || {}).map(Number).sort((a, b) => a - b);
    const out = {};
    for (let fy = startFy; fy <= endFy; fy++) {
      const app = rebKeys.filter((k) => k <= fy);
      if (!app.length) { out[fy] = 0; continue; }
      const maxAreaLimit = reb.factors[String(app[app.length - 1])];
      const segs = getFloorSegments(assessmentPeriods, fy);
      let tot = 0;
      for (const seg of segs) {
        for (const f of seg.floors) {
          const use = parseInt(f.use_factor != null ? f.use_factor : USE_RESIDENTIAL, 10);
          const occ = f.occupancy || OCC_SELF;
          if (use !== USE_RESIDENTIAL || occ !== OCC_SELF || !(parseFloat(f.uav) || 0)) continue;
          const syn = Object.assign({}, f, { area: Math.min(parseFloat(f.area) || 0, maxAreaLimit) });
          const r = calculateAnnualTaxForFy([syn], fy, null, null, factors);
          tot += round2(r.totalTax * (reb.rate != null ? reb.rate : 0.3) * seg.fraction);
        }
      }
      out[fy] = round2(tot);
    }
    return out;
  }

  function buildDuesTable(opts) {
    const asOf = opts.asOf ? parseIsoDate(opts.asOf) : parseIsoDate();
    const factors = opts.factors || DEFAULT_FACTORS;
    const startFy = opts.startFy != null ? opts.startFy : 2004;
    const curFy = currentFyStart(asOf);
    const endFy = opts.endFy != null ? opts.endFy : curFy;
    const payments = opts.payments || {};
    const interestPayments = opts.interestPayments || {};
    const avOverrides = opts.avOverrides || {};
    const rateOverrides = opts.rateOverrides || {};
    const excludedFys = new Set(opts.excludedFys || []);
    const arrearAmt = parseFloat(opts.arrearAmount) || 0;
    const arrearPaid = parseFloat(opts.arrearPaid) || 0;

    const rows = [];
    const arrearMo = monthsElapsed(startFy, asOf) + 12;
    const arrearDiff = Math.max(arrearAmt - arrearPaid, 0);
    const arrearInt = round2(Math.max(round2(arrearAmt * arrearMo * 0.01), 0));
    rows.push({
      year: 'Arrear', fy_start: startFy - 1, is_current: false, excluded: false,
      av_actual: 0, effective_rate_pct: 0,
      principle_due: round2(arrearAmt), principle_paid: round2(arrearPaid), diff_principle: round2(arrearDiff),
      months: arrearMo, interest_due: arrearInt, interest_paid: 0,
      education_cess_amount: 0, rebate_amount: 0,
      total_due: round2(arrearDiff + arrearInt),
    });

    const rebateByFy = opts.applyOwnershipRebate ? computeRebateForRange(opts.assessmentPeriods, startFy, endFy, factors) : {};

    for (let fy = startFy; fy <= endFy; fy++) {
      const avOv = avOverrides[fy] != null ? avOverrides[fy] : null;
      const rateOv = rateOverrides[fy] != null ? rateOverrides[fy] : null;
      const segs = getFloorSegments(opts.assessmentPeriods, fy);

      let baseTax = 0, totalTax = 0, avTotal = 0, effRate = 0, rateDisplay = 0, segmentsData = [];
      if (segs.length === 1) {
        const res = calculateAnnualTaxForFy(segs[0].floors, fy, avOv, rateOv, factors);
        baseTax = res.baseTax; totalTax = res.totalTax; avTotal = res.avTotal;
        effRate = res.effRate; rateDisplay = res.rateDisplay;
      } else if (segs.length > 1) {
        for (const s of segs) {
          const res = calculateAnnualTaxForFy(s.floors, fy, avOv, rateOv, factors);
          const sbt = round2(res.baseTax * s.fraction);
          const stt = round2(res.totalTax * s.fraction);
          const sav = round2(res.avTotal * s.fraction);
          baseTax += sbt; totalTax += stt; avTotal += sav;
          segmentsData.push({
            date_from: dateIso(s.dateFrom), date_to: dateIso(s.dateTo),
            fraction: roundN(s.fraction, 6), av: sav, base_tax: sbt,
          });
        }
        baseTax = round2(baseTax); totalTax = round2(totalTax); avTotal = round2(avTotal);
        effRate = avTotal ? roundN((totalTax / avTotal) * 100, 4) : 0;
        rateDisplay = getBaseRateDisplay(baseTax, avTotal);
      }

      const paidP = parseFloat(payments[fy]) || 0;
      const paidI = parseFloat(interestPayments[fy]) || 0;
      const rebate = rebateByFy[fy] || 0;
      const grossTax = totalTax;
      const netTax = (opts.applyOwnershipRebate && rebate > 0) ? Math.max(0, round2(totalTax - rebate)) : totalTax;
      const diffP = round2(Math.max(netTax - paidP, 0));
      const mo = monthsElapsed(fy, asOf);

      let interestNet = 0;
      if (diffP !== 0) {
        const interestRaw = round2(netTax * mo * 0.01);
        interestNet = round2(Math.max(interestRaw - paidI, 0));
      }
      const eduCess = calculateEducationCess(diffP + interestNet, fy, factors);
      const totalDueWithCess = round2(diffP + interestNet + eduCess);
      const isExcl = excludedFys.has(fy);

      rows.push({
        year: `${fy}-${String(fy + 1).slice(-2)}`,
        fy_start: fy,
        is_current: fy === curFy,
        excluded: isExcl,
        av_actual: avTotal,
        base_rate_display: rateDisplay,
        base_tax: isExcl ? 0 : baseTax,
        education_cess_rate: fy >= (factors.fy_edu_cess_from || 2022) ? (factors.education_cess_rate || 0.01) * 100 : 0,
        education_cess_amount: isExcl ? 0 : eduCess,
        effective_rate_pct: effRate,
        gross_tax: isExcl ? 0 : round2(grossTax),
        rebate_amount: isExcl ? 0 : round2(rebate),
        principle_due: isExcl ? 0 : round2(netTax),
        principle_paid: isExcl ? 0 : round2(paidP),
        diff_principle: isExcl ? 0 : diffP,
        months: mo,
        interest_due: isExcl ? 0 : interestNet,
        interest_paid: isExcl ? 0 : round2(paidI),
        total_due: isExcl ? 0 : totalDueWithCess,
        segments: segmentsData,
      });
    }
    return rows;
  }

  function allocateYearWisePayment(pmt, opts) {
    const endLimit = pmt.end_fy != null ? pmt.end_fy : pmt.start_fy;
    const dues = buildDuesTable({
      assessmentPeriods: opts.assessmentPeriods,
      avOverrides: opts.avOverrides,
      rateOverrides: opts.rateOverrides,
      arrearAmount: opts.arrearAmount,
      arrearPaid: opts.arrearPaid,
      startFy: pmt.start_fy,
      endFy: endLimit,
      asOf: pmt.date,
      factors: opts.factors,
    });
    const rangeRows = dues.filter((r) => r.year !== 'Arrear' && r.fy_start >= pmt.start_fy && r.fy_start <= endLimit);
    const pp = {}, ip = {};
    let remaining = parseFloat(pmt.amount) || 0;
    const totInt = rangeRows.reduce((s, r) => s + r.interest_due, 0);
    const intRows = rangeRows.filter((r) => r.interest_due > 0);
    if (totInt > 0 && remaining > 0 && intRows.length) {
      const intAlloc = Math.min(remaining, totInt);
      let used = 0;
      intRows.forEach((r, i) => {
        const a = round2(i === intRows.length - 1 ? intAlloc - used : intAlloc * (r.interest_due / totInt));
        if (a > 0) { ip[r.fy_start] = a; used += a; }
      });
      remaining -= used;
    }
    const prinRows = rangeRows.filter((r) => r.diff_principle > 0);
    if (remaining > 0 && prinRows.length) {
      const totPrin = prinRows.reduce((s, r) => s + r.diff_principle, 0);
      let used = 0;
      prinRows.forEach((r, i) => {
        const a = round2(i === prinRows.length - 1 ? remaining - used : remaining * (r.diff_principle / totPrin));
        if (a > 0) { pp[r.fy_start] = a; used += a; }
      });
    }
    return { pp, ip };
  }

  function calculatePropertyTax(opts) {
    const factors = opts.factors || DEFAULT_FACTORS;
    const payments = Object.assign({}, opts.payments || {});
    const interestPayments = Object.assign({}, opts.interestPayments || {});
    for (const pmt of opts.yearWisePayments || []) {
      const amt = parseFloat(pmt.amount) || 0;
      if (amt <= 0 || !pmt.date || pmt.start_fy == null || pmt.end_fy == null) continue;
      const { pp, ip } = allocateYearWisePayment(pmt, opts);
      Object.entries(pp).forEach(([fy, v]) => { payments[fy] = (payments[fy] || 0) + v; });
      Object.entries(ip).forEach(([fy, v]) => { interestPayments[fy] = (interestPayments[fy] || 0) + v; });
    }

    const duesTable = buildDuesTable(Object.assign({}, opts, { payments, interestPayments, factors }));
    const activeRows = duesTable.filter((r) => r.year !== 'Arrear' && !r.excluded);
    const tdp = activeRows.reduce((s, r) => s + r.principle_due, 0);
    const tpp = activeRows.reduce((s, r) => s + r.principle_paid, 0);
    const tdiff = activeRows.reduce((s, r) => s + r.diff_principle, 0);
    const tid = activeRows.reduce((s, r) => s + r.interest_due, 0);
    const tip = activeRows.reduce((s, r) => s + r.interest_paid, 0);
    const tr = activeRows.reduce((s, r) => s + (r.rebate_amount || 0), 0);
    const tec = activeRows.reduce((s, r) => s + (r.education_cess_amount || 0), 0);
    const td = activeRows.reduce((s, r) => s + r.total_due, 0);
    const penRate = opts.penaltyRate != null ? opts.penaltyRate : 0.50;
    const paidOnAcct = parseFloat(opts.paidOnAccount) || 0;
    const pen = Math.round(tdiff * penRate);
    const aft = Math.round(td + pen);

    const summary = {
      total_principle_due: round2(tdp),
      total_principle_paid: round2(tpp),
      total_diff_principle: round2(tdiff),
      total_interest_due: round2(tid),
      total_interest_paid: round2(tip),
      total_ownership_rebate: round2(tr),
      total_education_cess: round2(tec),
      total_dues: round2(td),
      penalty_rate: penRate,
      penalty: pen,
      total_after_penalty: aft,
      paid_on_account: paidOnAcct,
      dues_to_pay: Math.max(aft - paidOnAcct, 0),
    };

    const floorDetailsForSegment = (segFloors, cfg, combinedA) => {
      const indMult = cfg.industrial_mult != null ? cfg.industrial_mult : 1;
      let avTot = 0, taxTot = 0;
      const details = segFloors.map((f, idx) => {
        const av = computeFloorAv(f, cfg, factors);
        const useF = parseInt(f.use_factor != null ? f.use_factor : USE_RESIDENTIAL, 10);
        const strucF = parseFloat(f.structure != null ? f.structure : 1.0);
        const occF = getOccupancyFactor(f.occupancy || OCC_SELF, useF, cfg);
        const ageF = getAgeFactor(parseInt(f.construction_year || 2000, 10), cfg, factors);
        const uavF = parseFloat(f.uav) || 0;
        const rate = resolveRate(cfg, uavF, combinedA, useF);
        const mult = useF === USE_INDUSTRIAL ? indMult : 1;
        const ftax = round2(av * rate * mult);
        avTot += av; taxTot += ftax;
        return {
          floor_number: f.floor_number || `Floor ${idx + 1}`,
          uav: uavF, area: parseFloat(f.area) || 0,
          construction_year: f.construction_year || '',
          structure: strucF, use_factor: useF, occupancy: f.occupancy || OCC_SELF,
          occupancy_factor: occF, age_factor: ageF,
          av: round2(av), rate, rate_pct: roundN(rate * 100, 1), floor_tax: ftax,
        };
      });
      return { details, avTot: round2(avTot), taxTot: round2(taxTot) };
    };

    const avInfo = {};
    for (const row of duesTable) {
      if (row.year === 'Arrear') continue;
      const fy = row.fy_start;
      const segs = getFloorSegments(opts.assessmentPeriods, fy);
      if (!segs.length) continue;
      const cfg = getConfigForFy(fy, factors);
      if (segs.length === 1) {
        const sf = segs[0].floors;
        const comb = sf.filter((f) => [USE_RESIDENTIAL, USE_COMMERCIAL].includes(parseInt(f.use_factor || 0, 10)))
          .reduce((s, f) => s + (parseFloat(f.area) || 0), 0);
        const d = floorDetailsForSegment(sf, cfg, comb);
        avInfo[fy] = { av_total: d.avTot, tax: row.base_tax, effective_rate: row.effective_rate_pct, floors: d.details, segments: [] };
      } else {
        const segEntries = segs.map((s) => {
          const comb = s.floors.filter((f) => [USE_RESIDENTIAL, USE_COMMERCIAL].includes(parseInt(f.use_factor || 0, 10)))
            .reduce((acc, f) => acc + (parseFloat(f.area) || 0), 0);
          const d = floorDetailsForSegment(s.floors, cfg, comb);
          return {
            date_from: dateIso(s.dateFrom), date_to: dateIso(s.dateTo),
            fraction: roundN(s.fraction, 6),
            av_total: round2(d.avTot * s.fraction), base_tax: round2(d.taxTot * s.fraction),
            floors: d.details,
          };
        });
        avInfo[fy] = { av_total: row.av_actual, tax: row.base_tax, effective_rate: row.effective_rate_pct, floors: [], segments: segEntries };
      }
    }

    return { dues_table: duesTable, summary, av_info: avInfo };
  }

  // ---- A18: Excel Assessment Export (export_service.py) ----
  function buildAssessmentExcel(ExcelJS, meta, calcResult) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Sudeep Kumar · github.com/zennnez/tax';
    const bdr = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };

    // Sheet 1: Dues Summary
    const ws1 = wb.addWorksheet('Tax Dues Summary', { views: [{ state: 'frozen', ySplit: 4 }] });
    ws1.addRow(['MCD Delhi Property Tax Assessment', '', '', `UPIC: ${meta.upic || '-'}`, '', `Owner: ${meta.ownerName || '-'}`]);
    ws1.addRow(['Property Address:', meta.address || '-', '', `Ward: ${meta.ward || '-'}`, '', `As Of: ${meta.asOf || ''}`]);
    ws1.addRow([]);
    const hdr = ['Year', 'AV (₹)', 'Rate %', 'Base Tax (₹)', 'Rebate (₹)', 'Principal Due (₹)', 'Principal Paid (₹)', 'Net Principal (₹)', 'Months', 'Interest Due (₹)', 'Edu Cess (₹)', 'Total Due (₹)'];
    const hRow = ws1.addRow(hdr);
    hRow.height = 26;
    hRow.eachCell((c) => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF16365C' } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = bdr;
    });
    for (const r of calcResult.dues_table) {
      const row = ws1.addRow([
        r.year, r.av_actual, r.base_rate_display || 0, r.base_tax || 0, r.rebate_amount || 0,
        r.principle_due, r.principle_paid, r.diff_principle, r.months, r.interest_due, r.education_cess_amount || 0, r.total_due,
      ]);
      row.eachCell((c, idx) => {
        c.border = bdr;
        if (idx >= 2 && idx !== 9) c.numFmt = '#,##0.00';
        if (r.excluded) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
      });
    }
    const s = calcResult.summary;
    ws1.addRow([]);
    const addSum = (lbl, val) => {
      const r = ws1.addRow([lbl, val]);
      r.getCell(1).font = { bold: true };
      r.getCell(2).numFmt = '#,##0.00';
      r.getCell(2).font = { bold: true };
    };
    addSum('Total Principal Due', s.total_principle_due);
    addSum('Total Principal Paid', s.total_principle_paid);
    addSum('Total Interest Due', s.total_interest_due);
    addSum('Total Education Cess', s.total_education_cess);
    addSum('Total Dues (Before Penalty)', s.total_dues);
    addSum(`Penalty (${Math.round(s.penalty_rate * 100)}%)`, s.penalty);
    addSum('Total After Penalty', s.total_after_penalty);
    addSum('Paid on Account', s.paid_on_account);
    addSum('Net Dues to Pay', s.dues_to_pay);
    ws1.columns.forEach((col, i) => { col.width = i === 0 ? 18 : 16; });

    // Sheet 2: Annual Value Breakdown (only FYs where floor AV changed vs prior year)
    const ws2 = wb.addWorksheet('AV Breakdown');
    const avHdr = ws2.addRow(['FY', 'Floor', 'UAV', 'Area', 'Year', 'Structure', 'Use', 'Occupancy', 'Age Factor', 'Occ Factor', 'AV (₹)', 'Rate %', 'Tax (₹)']);
    avHdr.eachCell((c) => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } };
      c.border = bdr;
    });
    let prevSig = '';
    for (const fy of Object.keys(calcResult.av_info).map(Number).sort((a, b) => a - b)) {
      const info = calcResult.av_info[fy];
      const floors = info.floors.length ? info.floors : (info.segments[0] ? info.segments[0].floors : []);
      const sig = JSON.stringify(floors.map((f) => [f.floor_number, f.av, f.rate_pct]));
      if (sig === prevSig) continue;
      prevSig = sig;
      for (const f of floors) {
        const row = ws2.addRow([`${fy}-${String(fy + 1).slice(-2)}`, f.floor_number, f.uav, f.area, f.construction_year, f.structure, f.use_factor, f.occupancy, f.age_factor, f.occupancy_factor, f.av, f.rate_pct, f.floor_tax]);
        row.eachCell((c) => { c.border = bdr; });
      }
    }
    ws2.columns.forEach((c) => { c.width = 13; });
    return wb;
  }

  const api = {
    DEFAULT_FACTORS, USE_RESIDENTIAL, USE_EDUCATIONAL, USE_INDUSTRIAL, USE_COMMERCIAL, OCC_SELF, OCC_RENTED,
    cloneFactors, getConfigForFy, getAgeFactor, getOccupancyFactor, resolveRate, computeFloorAv,
    calculateAnnualTaxForFy, getFloorSegments, buildDuesTable, allocateYearWisePayment,
    calculatePropertyTax, buildAssessmentExcel,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TaxCalcCore = api;
})(typeof self !== 'undefined' ? self : this);
