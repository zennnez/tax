const fs=require('fs'),path=require('path');
const NM='/tmp/claude-0/-home-claude/55111130-eab3-5600-8810-515278448f2f/scratchpad/nodetest/node_modules/';
const XLSX=require(NM+'xlsx');
const A=require('/home/claude/tax/assets/js/atr-core.js');
const rd=(p)=>A.readWorkbook(XLSX,fs.readFileSync(p));
const wards=(process.argv[2]||'').split('|').filter(Boolean);
const D='in/';
// tax
const taxFiles=[];
for(const [n,k] of [['20-21.CSV','csv'],['21-22.CSV','csv'],['22-23.xlsx','xlsx'],['23-24.CSV','csv'],['24-25.CSV','csv'],['25-26.CSV','csv'],['26-27.CSV','csv'],['AMNESTY DETAIL OF PROPERTY TAX.xlsx','samriddhi'],['suniyo_26-27_01-04-2026_09-00-00.xlsx','suniyo']])
  taxFiles.push({name:n,kind:k,ext:path.extname(n).slice(1).toLowerCase(),aoa:rd(D+'OnlineTax/Data/'+n).aoa()});
const tax=A.mergeTax(taxFiles,{wardList:wards,suniyoLabel:'26-27'});
const fy=['2022-23','2023-24','2024-25','2025-26','2026-27'].map(y=>({fy:y.slice(2),aoa:rd(D+'Notices/Data/'+y+'.xlsx').aoa()}));
// python names FY label "22-23" for 2022-23
const nt=A.mergeNotices(fy,rd(D+'Notices/Data/samridhi status on azi 26.2.25.xlsx').aoa(),{wardList:wards});
const geo=A.mergeGeotag(['23-24','24-25','25-26','26-27'].map(y=>({fy:y,aoa:rd(D+'GeoTag/Data/'+y+'.xlsx').aoa()})),{wardList:wards});
const oldp=process.env.OLD; const old=oldp?A.tableFromAoa(rd(oldp).aoa(),0):null;
const atr=A.mergeAtr(tax.table,nt.table,geo.table,old,{wardList:wards});
// compare with python outputs
function load(p,sheet){const w=rd(p);return A.tableFromAoa(w.aoa(sheet),0);}
const canon=(v)=>{ if(v===null||v===undefined||v==='')return ''; if(v instanceof A.PyDate) return v.fmt('iso'); if(typeof v==='number') return String(Math.round(v*1e6)/1e6); return String(v);};
function cmp(name,js,py){
  let bad=0; const cols=js.cols; 
  if(JSON.stringify(cols)!==JSON.stringify(py.cols)) console.log(name,'COLS differ\n js',cols.join('|'),'\n py',py.cols.join('|'));
  if(js.rows.length!==py.rows.length) console.log(name,'ROWS',js.rows.length,py.rows.length);
  const n=Math.min(js.rows.length,py.rows.length);
  for(let i=0;i<n;i++) for(const c of py.cols){ const a=canon(js.rows[i][c]),b=canon(py.rows[i][c]); if(a!==b){ if(bad<12)console.log(name,'row',i,c,'js=',JSON.stringify(a),'py=',JSON.stringify(b)); bad++; } }
  console.log(name,'mismatches',bad,'of',n*py.cols.length);
}
cmp('tax',tax.table,load('run/OnlineTax/tax.xlsx'));
cmp('notice',nt.table,load('run/Notices/notices.xlsx'));
cmp('geo',geo.table,load('run/GeoTag/geotag.xlsx'));
const pyatr=require('child_process').execSync('python3 -c "import pandas as pd;d=pd.read_pickle(\'atr_py.pkl\');d.to_excel(\'atr_py.xlsx\',index=False)"');
cmp('atr',atr.table,load('atr_py.xlsx'));
console.log(tax.skipped,nt.skipped,geo.skipped,atr.notes);
