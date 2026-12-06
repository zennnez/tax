const assert = require('assert');
const XLSX = require('../vendor/xlsx.full.min.js');
const ExcelJS = require('../vendor/exceljs.min.js');
const AC = require('../assets/js/atr-core.js');
const AE = require('../assets/js/atr-export.js');
const AT = require('../assets/js/atr-tools.js');

async function run() {
  // A14 FY helpers
  assert.deepStrictEqual(AT.parseFyLabel('25-26'), [2025, 2026]);
  assert.deepStrictEqual(AT.parseFyLabel('2025-26'), [2025, 2026]);
  assert.deepStrictEqual(AT.parseFyLabel('2025-2026'), [2025, 2026]);
  assert.strictEqual(AT.fyValuesFor('25-26').fyMedium, '2025-26');
  assert.deepStrictEqual(AT.parseStdFilename('tax_26-27_06-12-2026_10-00-00.csv'), {
    prefix: 'tax', fy: '26-27', date: '06-12-2026', time: '10-00-00', ext: 'csv',
  });

  // A5 diffAtr
  const yest = {
    cols: ['S. No.', 'UPIC No.', 'Owner Name', 'Property Address', 'Ward', '25-26', 'Total'],
    rows: [
      { 'S. No.': 1, 'UPIC No.': 'U1', 'Owner Name': 'Alice', 'Property Address': 'H.NO 10, MODEL TOWN', Ward: 'MODEL TOWN', '25-26': 1000, Total: 1000 },
      { 'S. No.': 2, 'UPIC No.': 'U2', 'Owner Name': 'Bob', 'Property Address': 'B-5, ADARSH NAGAR', Ward: 'ADARSH NAGAR', '25-26': 500, Total: 500 },
      { 'S. No.': 3, 'UPIC No.': 'U4', 'Owner Name': 'Same', 'Property Address': 'A-1, GTB NAGAR', Ward: 'GTB NAGAR', '25-26': 200, Total: 200 },
    ],
  };
  const today = {
    cols: ['S. No.', 'UPIC No.', 'Owner Name', 'Property Address', 'Ward', '25-26', 'Total'],
    rows: [
      { 'S. No.': 1, 'UPIC No.': 'U1', 'Owner Name': 'Alice', 'Property Address': 'H.NO 10, MODEL TOWN', Ward: 'MODEL TOWN', '25-26': 1500, Total: 1500 },
      { 'S. No.': 2, 'UPIC No.': 'U3', 'Owner Name': 'Carol', 'Property Address': 'C-9, CIVIL LINES', Ward: 'CIVIL LINES', '25-26': 2000, Total: 2000 },
      { 'S. No.': 3, 'UPIC No.': 'U4', 'Owner Name': 'Same', 'Property Address': 'A-1, GTB NAGAR', Ward: 'GTB NAGAR', '25-26': 200, Total: 200 },
    ],
  };
  const diff = AT.diffAtr(today, yest, { changeDate: '06-12-2026' });
  assert.strictEqual(diff.stats.changed, 1);
  assert.strictEqual(diff.stats.removed, 1);
  assert.strictEqual(diff.stats.added, 1);
  assert.strictEqual(diff.stats.unchanged, 1);
  assert.strictEqual(diff.table.rows.length, 3);
  const diffWb = AE.buildWorkbook(ExcelJS, diff.table, null, 'diff', { highlights: diff.highlights, diffLegend: true });
  const diffBuf = await diffWb.xlsx.writeBuffer();
  assert(diffBuf.byteLength > 1000);

  // A6 filterAndMergeAtr
  const oldFiltered = {
    cols: ['UPIC No.', 'ScrapingStatus', 'Duplicate'],
    rows: [{ 'UPIC No.': 'U1', ScrapingStatus: 'DONE', Duplicate: 'NO' }],
  };
  const filt = AT.filterAndMergeAtr(today, ['MODEL TOWN'], oldFiltered);
  assert.strictEqual(filt.filename, 'atr_model_town.xlsx');
  assert.strictEqual(filt.table.rows.length, 1);
  assert.strictEqual(filt.table.rows[0].ScrapingStatus, 'DONE');

  // A7 mergeStolen
  const hqTaxAoa = [
    ['Title banner'],
    ['UPIC No.', 'Tax Paid For Year', 'Tax Received', 'Ward'],
    ['U1', '2025-2026', 800, 'HQ'],
  ];
  const hqSuniyoAoa = [
    ['UPIC No.', 'Tax Paid', 'Ward'],
    ['U3', 400, 'HQ'],
  ];
  const stolen = AT.mergeStolen(today, [
    { name: '25-26_hq.csv', kind: 'tax_hq', aoa: hqTaxAoa },
    { name: 'suniyo_hq_06-12-2026.csv', kind: 'suniyo', aoa: hqSuniyoAoa },
  ], { fyShort: '25-26' });
  assert.strictEqual(stolen.stats.matched, 2);
  assert.strictEqual(stolen.table.rows[0]['25-26_hq'], 800);
  assert.strictEqual(stolen.table.rows[1]['Suniyo 25-26_hq'], 400);

  // A8 findNonFilers
  const atrForNf = {
    cols: ['S. No.', 'UPIC No.', 'Owner Name', 'Mobile No.', 'Ward', '23-24', '24-25', '25-26', 'Suniyo 25-26'],
    rows: [
      { 'S. No.': 1, 'UPIC No.': 'U1', 'Owner Name': 'Payer', 'Mobile No.': '9999999999', Ward: 'MT', '23-24': 1000, '24-25': 1200, '25-26': 1300, 'Suniyo 25-26': 0 },
      { 'S. No.': 2, 'UPIC No.': 'U2', 'Owner Name': 'NonFiler', 'Mobile No.': '8888888888', Ward: 'MT', '23-24': 1000, '24-25': 2000, '25-26': 0, 'Suniyo 25-26': '' },
    ],
  };
  const nf = AT.findNonFilers(atrForNf, { fy: '25-26' });
  assert.strictEqual(nf.table.rows.length, 1);
  assert.strictEqual(nf.table.rows[0]['UPIC No.'], 'U2');
  assert.strictEqual(nf.table.rows[0]['Avg Tax'], 1500);

  // A9 processHqNonFiler & summary workbook
  const nonResAoa = [['UPIC No.', 'Ward', 'Tax Received in Rs', 'Mobile No.', 'Owner Name'], ['U10', 'W1', 5000, '9811111111', 'Shop1']];
  const resAoa = [['UPIC No.', 'Ward', 'Tax Received in Rs', 'Mobile No.', 'Owner Name'], ['U11', 'W1', 2000, '9822222222', 'Home1']];
  const ot24Aoa = [['Banner'], ['UPIC No.', 'Ward', 'tax Received', 'Tax Paid For Year', 'Tax Paid on Date'], ['U10', 'W1', 5500, '2024-2025', '05-05-2024']];
  const noticesAoa = [['UPIC No.', 'Notice No', 'Notice Category', 'FY', 'Non-Filer Year'], ['U11', 'N1', 'NonFiler', '2024-2025', '2024-2025']];
  const hqNf = AT.processHqNonFiler({ nonResAoa, resAoa, ot24Aoa, noticesAoa });
  assert.strictEqual(hqNf.combinedTable.rows.length, 2);
  assert.strictEqual(hqNf.summary.summaryData.length, 2); // W1 + Total
  const sumWb = AE.buildSummaryWorkbook(ExcelJS, hqNf.summary.summaryData);
  const sumBuf = await sumWb.xlsx.writeBuffer();
  assert(sumBuf.byteLength > 1000);

  // A10 dedupePropertyAddresses + A11 addColoniesToTable
  const ded = AT.dedupePropertyAddresses('H NO 12 MODEL TOWN DELHI\n12 MODEL TOWN DELHI\nSHOP 5 KAMLA NAGAR');
  assert(ded.split('\n').length === 2);
  const colRes = AT.addColoniesToTable({
    cols: ['UPIC No.', 'Property Address'],
    rows: [{ 'UPIC No.': 'U1', 'Property Address': 'B-12 MODEL TOWN DELHI' }],
  });
  assert(colRes.table.cols.includes('Colony'));

  // B7 validateAtrData & B8 cleanPtrFactors + cleanTextColumns + normalizeExcelDates
  const val = AT.validateAtrData({
    cols: ['UPIC No.', 'Ward', '25-26'],
    rows: [
      { 'UPIC No.': 'U1', Ward: 'W1', '25-26': 100 },
      { 'UPIC No.': 'U1', Ward: '', '25-26': -50 },
    ],
  });
  assert.strictEqual(val.duplicateUpic, 1);
  assert.strictEqual(val.missingWard, 1);
  assert.strictEqual(val.invalidAmounts, 1);
  const ptrCleaned = AT.cleanPtrFactors({
    cols: ['20_UF', '20_AV'],
    rows: [{ '20_UF': '1.0\n2.50', '20_AV': 5000 }],
  });
  assert.strictEqual(ptrCleaned.rows[0]['20_UF'], '1\n2.5');
  const txtCleaned = AT.cleanTextColumns({
    cols: ['Property Address'],
    rows: [{ 'Property Address': 'STATE:-DELHI, PIN:-110009 , ,  MODEL TOWN' }],
  });
  assert.strictEqual(txtCleaned.rows[0]['Property Address'], 'Delhi - 110009, Model Town');

  console.log('ALL atr-tools & atr-export tests passed!');
}

run().catch((e) => { console.error(e); process.exit(1); });
