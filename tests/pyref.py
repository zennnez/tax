import sys, os, shutil, warnings
warnings.simplefilter('ignore')
FD='/tmp/claude-0/-home-claude/55111130-eab3-5600-8810-515278448f2f/scratchpad/fd'
sys.path.insert(0,FD)
here=os.path.abspath('.')
os.chdir(FD)
import excel, pandas as pd
from pathlib import Path
A=Path(here)/'run'
if A.exists(): shutil.rmtree(A)
shutil.copytree(Path(here)/'in',A)
excel.ATR=A
wards=sys.argv[1].split('|') if len(sys.argv)>1 and sys.argv[1] else []
r=excel.TaxProcessor.merge_tax(return_df=False,ward_list=wards); print('tax',type(r))
r=excel.NoticeProcessor.merge_notices(return_df=False,ward_list=wards); print('notice',type(r))
r=excel.GeotagProcessor.merge_geotag(return_df=False,ward_list=wards); print('geo',type(r))
old=sys.argv[2] if len(sys.argv)>2 else ''
if old: shutil.copy(old,A/'atr.xlsx')
r=excel.ATRProcessor.merge_atr(return_df=True,ward_list=wards); print('atr',None if r is None else r.shape)
r.to_pickle(here+'/atr_py.pkl')
