const assert = require('assert');
const fs = require('fs');
const path = require('path');
const NC = require('../assets/js/notices-core.js');
const ZM = require('../assets/js/zip-mini.js');
const PC = require('../assets/js/ptr-core.js');

async function run() {
  // B3: cleanFloor, cleanAddress, extract123dFromText
  assert.strictEqual(NC.cleanFloor('Ground Floor'), 'GF');
  assert.strictEqual(NC.cleanFloor('First Floor'), 'FF');
  assert.strictEqual(NC.cleanFloor('Basement'), 'BF');
  const cleaned = NC.cleanAddress('Subject : ASSESSMENT OF PROPERTY / UPIC [123456789012345] B-10, MODEL TOWN, STATE:-DELHI, PIN:-110009 U/s 123D of DMC Act, 1957');
  assert(cleaned.includes('Delhi - 110009') && cleaned.includes('Model Town'));

  const pdfSampleText = `
    No.MCD/CLZ/TAX/2025/42
    Dated: -15/06/2025
    To,
    RAMESH KUMAR
    Subject : ASSESSMENT OF PROPERTY / UPIC [123456789012345] B-10, MODEL TOWN, DELHI U/s 123D of DMC Act, 1957
    Notice for the period 2020-2021, 2023-2024 within 30 days
    2023-24 GF 270 100 1.2 1.0 4 1.25 162,000
  `;
  const ext = NC.extract123dFromText(pdfSampleText, '123d_42.pdf');
  assert.strictEqual(ext['123D No.'], 'MCD/CLZ/TAX/2025/42');
  assert.strictEqual(ext['123D Date'], '15/06/2025');
  assert.strictEqual(ext['123D Due Date'], '15-07-2025');
  assert.strictEqual(ext['UPIC No.'], '123456789012345');
  assert.strictEqual(ext.FloorData.length, 1);

  // B2 & B4: pendency + fill_blanks + dynamic 2020
  const noticeRows = [{
    '123D No.': 'MCD/CLZ/TAX/2025/42',
    '123D Date': '15-06-2025',
    '123D Due Date': '15-07-2025',
    Name: 'Ramesh Kumar',
    Address: 'B-10, Model Town, Delhi',
    'UPIC Notice': '',
    'UPIC Payment': '',
    '24-25': '',
    '25-26': '',
    Suniyo: '',
    Status: 'Generated',
  }];
  const floorRows = [{
    '123D No.': 'MCD/CLZ/TAX/2025/42',
    Year: 2023, Floor: 'GF', UAV: 270, Area: 100, AF: 1.2, SF: 1.0, OF: 1.25, UF: 4,
  }];
  const atrTbl = {
    cols: ['UPIC No.', '123D No.', '24-25', '25-26', 'Suniyo 25-26'],
    rows: [{ 'UPIC No.': '123456789012345', '123D No.': 'MCD/CLZ/TAX/2025/42', '24-25': 5000, '25-26': 6000, 'Suniyo 25-26': 1000 }],
  };
  const filled = NC.fillSuomotoBlanks(noticeRows, floorRows, atrTbl);
  assert.strictEqual(filled.rows[0]['UPIC Notice'], '123456789012345');
  assert.strictEqual(filled.rows[0]['25-26'], 6000);
  assert.strictEqual(filled.rows[0].AV23, 162000);
  assert.strictEqual(filled.rows[0].AV20, 216000); // AF capped 1.0, OF 1.25->2.0 => 270*100*1*1*2*4

  const pend = NC.checkNoticePendency(filled.rows);
  assert.strictEqual(pend.needsSuomoto.length, 1);
  const esc = NC.applyEscalationUpdates(filled.rows, pend);
  assert.strictEqual(esc.rows[0].Status, 'Pending');

  // B1: Generate real .docx & .zip from actual suomoto.docx template (or synthetic fallback in standalone CI)
  const tplDir = '/sdcard/docker/services/prefect_flows/flowsdata/noticegen/templates';
  const realTplPath = path.join(tplDir, 'suomoto.docx');
  const hasRealTpl = fs.existsSync(realTplPath);
  const suoTpl = hasRealTpl
    ? fs.readFileSync(realTplPath)
    : await ZM.writeZip(new Map([
        ['word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>OWNERNAME UPICNO</w:t></w:r></w:p><w:p><w:r><w:t>TABLESPLACEHOLDER</w:t></w:r></w:p></w:body></w:document>'],
      ]));
  const zipRes = await NC.generateNoticesZip({ suomoto: suoTpl }, esc.rows, floorRows, { onlyPending: true });
  assert.strictEqual(zipRes.generated.length, 1);
  assert(zipRes.zipBytes && zipRes.zipBytes.length > (hasRealTpl ? 5000 : 200));
  const unzipOuter = await ZM.readZip(zipRes.zipBytes);
  const docxBuf = unzipOuter.get(zipRes.generated[0].filename);
  const unzipDocx = await ZM.readZip(docxBuf);
  const docXml = new TextDecoder().decode(unzipDocx.get('word/document.xml'));
  assert(docXml.includes('Ramesh Kumar'), 'OWNERNAME replaced');
  assert(docXml.includes('W.E.F: 2020-21:') && docXml.includes('W.E.F: 2023-24:'), 'Dynamic 2020 + 2023 tables inserted');
  assert(!docXml.includes('TABLESPLACEHOLDER'), 'TABLESPLACEHOLDER removed');

  // B6 & B9: PTR HTML parser & Message preview
  const html = `
    <table><tr><th>Year</th><th>Floor</th><th>UAV</th><th>Covered Area</th><th>Use</th><th>Structure</th><th>Occupancy</th><th>Age</th><th>Annual Value</th></tr>
    <tr><td>2023-2024</td><td>Ground Floor</td><td>270</td><td>100</td><td>4</td><td>1</td><td>1.25</td><td>1.2</td><td>162000</td></tr>
    <tr><td>2024-2025</td><td>Ground Floor</td><td>270</td><td>120</td><td>4</td><td>1</td><td>1.25</td><td>1.2</td><td>194400</td></tr></table>
    <table><tr><th>Year</th><th>Amount Paid</th><th>Receipt</th></tr><tr><td>2023-2024</td><td>15000</td><td>R-1</td></tr></table>
  `;
  const ptr = PC.extractFloorWiseDataFromHtml(html, '123456789012345');
  assert.strictEqual(ptr.maxCoveredArea, 120);
  assert.strictEqual(ptr.avVariation, 32400);
  assert.strictEqual(ptr.stringified['23_UAV'], '270');
  const val = PC.validateExtractedDataWithPassbook(ptr.ptrData, ptr.passbookRows);
  assert.deepStrictEqual(val.missingInPassbook, ['2024-2025']);

  const msgPrev = PC.buildMessagePreview({
    cols: ['UPIC No.', 'Mobile No.', 'Owner Name', 'Status'],
    rows: [
      { 'UPIC No.': 'U1', 'Mobile No.': '9811111111', 'Owner Name': 'Alice', Status: '' },
      { 'UPIC No.': 'U2', 'Mobile No.': '9822222222', 'Owner Name': 'Bob', Status: 'Sent 05-12-2026' },
    ],
  }, { template: 'Dear {Owner Name}, UPIC {UPIC No.} tax due.' });
  assert.strictEqual(msgPrev.stats.ready, 1);
  assert.strictEqual(msgPrev.stats.skipped, 1);

  const schemaTbl = { cols: ['UPIC No.'], rows: [{ 'UPIC No.': 'U1' }] };
  PC.addPtrColumnsToTable(schemaTbl, 19, 25);
  assert(schemaTbl.cols.includes('19-20_F') && schemaTbl.cols.includes('SU_25-26_AV') && schemaTbl.cols.includes('SM_16-17_UAV'));
  PC.addPassbookColumnsToTable(schemaTbl);
  assert(schemaTbl.cols.includes('Total_Payments') && schemaTbl.cols.includes('Year_2025_Amount'));
  assert.strictEqual(schemaTbl.rows[0].Total_Payments, '');

  console.log('ALL notices-core, zip-mini, and ptr-core tests passed!');
}

run().catch((e) => { console.error(e); process.exit(1); });
