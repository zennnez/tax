const assert = require('assert');
const ExcelJS = require('../vendor/exceljs.min.js');
const AE = require('../assets/js/atr-export.js');
const RC = require('../assets/js/reports-core.js');

async function run() {
  const tax24 = [
    ['Banner'],
    ['UPIC No.', 'Ward', 'Property Type', 'Tax Paid For Year', 'Tax Received', 'Tax Paid on Date'],
    ['U1', 'MODEL TOWN', 'RESIDENTIAL PLOTTED', '2024-2025', 5000, '10-05-2024'],
    ['U2', 'ADARSH NAGAR', 'COMMERCIAL SPECIAL', '2024-2025', 12000, '12-06-2024'],
  ];
  const tax25 = [
    ['Banner'],
    ['UPIC No.', 'Ward', 'Property Type', 'Tax Paid For Year', 'Tax Received', 'Tax Paid on Date'],
    ['U1', 'MODEL TOWN', 'RESIDENTIAL PLOTTED', '2025-2026', 6000, '15-05-2025'],
    ['U3', 'MODEL TOWN', 'RESIDENTIAL DDA FLATS', '2025-2026', 4000, '20-06-2025'],
  ];
  const suniyo = [
    ['UPIC No.', 'Ward', 'Property Type', 'Tax Paid', 'Tax Paid on Date'],
    ['U2', 'ADARSH NAGAR', 'COMMERCIAL SPECIAL', 9000, '01-07-2025'],
  ];
  const notices25 = [
    ['Notice Report Banner'],
    ['UPIC No.', 'Ward', 'Notice No', 'Notice Category', 'Issue Date'],
    ['U2', 'ADARSH NAGAR', 'N-101', '123 D', '15/06/2025'],
    ['U1', 'MODEL TOWN', 'N-102', '175', '18/06/2025'],
  ];
  const targets = [
    ['Ward', 'Target 25-26'],
    ['Model Town', 15000],
    ['Adarsh Nagar', 20000],
  ];

  const gtl = [
    ['UPIC No.', 'Ward', 'Category'],
    ['U1', 'MODEL TOWN', 'Residential'],
    ['U9', 'ADARSH NAGAR', 'Commercial'],
  ];

  const rep = RC.generateReport({
    taxFiles: [
      { name: '24-25.CSV', kind: 'csv', ext: 'csv', aoa: tax24 },
      { name: '25-26.CSV', kind: 'csv', ext: 'csv', aoa: tax25 },
      { name: 'suniyo_06-12-2026.csv', kind: 'suniyo', ext: 'csv', aoa: suniyo },
    ],
    noticeFiles: [{ name: '2025-26.xlsx', fy: '25-26', aoa: notices25 }],
    targetsAoa: targets,
    gtlAoa: gtl,
  });

  const sheetNames = rep.sheets.map((s) => s.name);
  assert(sheetNames.includes('R_Notice_PT_Matrix'), 'missing R_Notice_PT_Matrix');
  assert(sheetNames.includes('R_NF_Notice_Breakdown'), 'missing R_NF_Notice_Breakdown');
  assert(sheetNames.includes('R_Achievement'), 'missing R_Achievement');
  assert(sheetNames.includes('R_GTL_AT') && sheetNames.includes('R_GTL_LEFT'), 'missing GTL sheets');
  const ach = rep.sheets.find((s) => s.name === 'R_Achievement');
  assert(ach.table.cols.includes('Best Year') && ach.table.cols.includes('Avg Progress %'), 'missing R_Achievement YoY columns');
  assert(rep.sheets.length >= 29, 'expected full suite of report sheets');
  assert.strictEqual(rep.kpis.uniqueUpics, 3);
  assert.strictEqual(rep.kpis.totalAmount, 36000);
  const wb = AE.buildMultiSheetWorkbook(ExcelJS, rep.sheets);
  const buf = await wb.xlsx.writeBuffer();
  assert(buf.byteLength > 2000);

  // Test B5 Comparative & Suniyo template update
  const tplComp = new ExcelJS.Workbook();
  const ws1 = tplComp.addWorksheet('Table 1');
  ws1.getCell('A1').value = 'Report upto 01.01.2026';
  ws1.getCell('B6').value = 0; ws1.getCell('C6').value = 0;
  ws1.getCell('C14').value = 5; ws1.getCell('D14').value = 10; ws1.getCell('E14').value = 20;
  const ws2 = tplComp.addWorksheet('Notices');
  ws2.getCell('C11').value = 5; ws2.getCell('D11').value = 10; ws2.getCell('E11').value = 20;
  const tplCompBuf = await tplComp.xlsx.writeBuffer();

  const compRes = await RC.updateDailyComparativeWorkbook(ExcelJS, tplCompBuf, tax25, notices25, { fyShort: '25-26', increment: false });
  assert.strictEqual(compRes.summary.totalTaxpayers, 2);
  assert.strictEqual(compRes.summary.counts['123D'], 1);
  assert.strictEqual(compRes.summary.counts['175'], 1);

  const tplSun = new ExcelJS.Workbook();
  const wss = tplSun.addWorksheet('Sheet1');
  wss.getCell('A1').value = 'Status upto 01.01.2026';
  wss.getCell('D4').value = 1; wss.getCell('E4').value = 2; wss.getCell('F4').value = 3;
  const tplSunBuf = await tplSun.xlsx.writeBuffer();

  const sunRes = await RC.updateDailySuniyoWorkbook(ExcelJS, tplSunBuf, notices25, { fyShort: '25-26', increment: false });
  assert.strictEqual(sunRes.summary.counts['123D'], 1);

  console.log('ALL reports-core tests passed! Sheets generated:', rep.sheets.length);
}

run().catch((e) => { console.error(e); process.exit(1); });
