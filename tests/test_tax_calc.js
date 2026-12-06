const assert = require('assert');
const ExcelJS = require('../vendor/exceljs.min.js');
const TC = require('../assets/js/tax-calc-core.js');

async function run() {
  const floors = [
    { floor_number: 'GF', uav: 270, area: 100, construction_year: 1975, structure: 1.0, occupancy: 'self', use_factor: TC.USE_COMMERCIAL },
    { floor_number: 'FF', uav: 200, area: 16.72, construction_year: 1975, structure: 1.0, occupancy: 'self', use_factor: TC.USE_RESIDENTIAL },
    { floor_number: 'SF', uav: 270, area: 51, construction_year: 2000, structure: 1.0, occupancy: 'rented', use_factor: TC.USE_COMMERCIAL },
  ];
  const r = TC.calculatePropertyTax({
    assessmentPeriods: [{ effective_from_fy: 2004, floors }],
    arrearAmount: 2805,
    asOf: '2025-03-29',
    endFy: 2024,
    penaltyRate: 0.50,
    paidOnAccount: 100000,
  });

  // Exact rupee-for-paisa parity with mcd_property_tax.py __main__ output
  assert.strictEqual(r.summary.total_principle_due, 512304.6);
  assert.strictEqual(r.summary.total_interest_due, 566385.97);
  assert.strictEqual(r.summary.total_education_cess, 1183.62);
  assert.strictEqual(r.summary.total_dues, 1079874.19);
  assert.strictEqual(r.summary.penalty, 256152);
  assert.strictEqual(r.summary.total_after_penalty, 1336026);
  assert.strictEqual(r.summary.dues_to_pay, 1236026);

  // Mid-FY segment split + ownership rebate + year-wise payment allocation
  const r2 = TC.calculatePropertyTax({
    assessmentPeriods: [
      { effective_from_date: '2004-04-01', floors: [floors[1]] },
      { effective_from_date: '2024-10-01', floors },
    ],
    applyOwnershipRebate: true,
    yearWisePayments: [{ date: '2024-05-01', amount: 10000, start_fy: 2020, end_fy: 2023 }],
    asOf: '2025-03-29',
    endFy: 2024,
  });
  assert(r2.summary.total_ownership_rebate > 0);
  assert(r2.av_info[2024].segments.length === 2);

  const wb = TC.buildAssessmentExcel(ExcelJS, { upic: 'UPIC123', ownerName: 'Test Owner', address: 'Model Town', ward: 'MT', asOf: '2025-03-29' }, r);
  const buf = await wb.xlsx.writeBuffer();
  assert(buf.byteLength > 2000);

  console.log('ALL tax-calc-core parity tests passed! Dues:', r.summary.total_dues);
}

run().catch((e) => { console.error(e); process.exit(1); });
