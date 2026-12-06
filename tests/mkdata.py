import random, os, datetime as dt
import pandas as pd
random.seed(7)
OUT='in'; 
for d in ['OnlineTax/Data','Notices/Data','GeoTag/Data']: os.makedirs(f'{OUT}/{d}',exist_ok=True)
wards=['ADARSH NAGAR','MODEL TOWN','ADARSH NAGAR']
cols=['A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P']
n=60
upics=[f'U{1000+i}' for i in range(n)]
owners=[f'OWNER {i} KUMAR' for i in range(n)]
addr=[f'{random.randint(1,300)}/{random.randint(1,9)}, BLOCK {chr(65+i%6)}, ADARSH NAGAR, DELHI' for i in range(n)]
ward=[random.choice(wards) for _ in range(n)]
colony=[random.choice(['SHAKTI NAGAR','ROOP NAGAR','']) for _ in range(n)]
def taxfile(path,fy,hdr_row=True):
    y0=int('20'+fy[:2])
    rows=[]
    for i in random.sample(range(n),40):
        for _ in range(random.choice([1,1,2])):
            rows.append({'UPIC':upics[i].lower() if random.random()<.1 else upics[i],'Owner Name':owners[i],'Contact':random.choice([9810000000+i, f'98100000{i:02d}', None]),
              'Address':addr[i] if random.random()<.7 else addr[i].replace(',',' ,'),'Colony':colony[i],'Ward':ward[i] if random.random()<.9 else ward[i]+'\nMODEL TOWN',
              'Total Area(sq m)':random.choice([100,120.5,None]),'Property Type':'RES','Occupancy Factor':random.choice([1,1.5]),'Use Factor':'1','Amnesty Scheme':random.choice(['',None,'SM']),
              'Tax Paid For Year':f'{y0}-{y0+1}' if random.random()<.8 else f'{y0-1}-{y0}','Tax Received':random.choice([500,1200.5,0,None,'abc'])})
    df=pd.DataFrame(rows)
    meta=pd.DataFrame([['Report generated']+['']*(df.shape[1]-1)],columns=df.columns)
    out=pd.concat([meta,df.astype(object)],ignore_index=True)
    # write with header row at index 1: first row = junk title row, then header
    with pd.ExcelWriter(path,engine='openpyxl') as w:
        pd.DataFrame([['Tax report '+fy]]).to_excel(w,header=False,index=False,startrow=0)
        df.to_excel(w,index=False,startrow=1)
for fy,ext in [('20-21','CSV'),('21-22','CSV'),('22-23','xlsx'),('23-24','CSV'),('24-25','CSV'),('25-26','CSV'),('26-27','CSV')]:
    taxfile(f'{OUT}/OnlineTax/Data/{fy}.xlsx',fy)
    if ext=='CSV': os.rename(f'{OUT}/OnlineTax/Data/{fy}.xlsx',f'{OUT}/OnlineTax/Data/{fy}.CSV')
# amnesty
rows=[]
for i in random.sample(range(n),20):
    rows.append({'UPIC':upics[i],'Owner Name':owners[i],'Contact':str(9810000000+i),'Address':addr[i],'Ward':ward[i],'Colony':colony[i],'Tax Paid For Year':'2021-2022','Tax Received':900,'Tax Paid':random.choice([300,450,None]),'Amnesty Scheme':'SAMRIDDHI'})
pd.DataFrame(rows).to_excel(f'{OUT}/OnlineTax/Data/AMNESTY DETAIL OF PROPERTY TAX.xlsx',index=False)
# suniyo std name
rows=[]
for i in random.sample(range(n),15):
    rows.append({'UPIC':upics[i],'Owner Name':owners[i],'Contact':str(9810000000+i),'Address':addr[i],'Ward':ward[i],'Colony':colony[i],'Tax Paid For Year':'2026-2027','Tax Received':700,'Tax Paid':random.choice([100,250]),'Amnesty Scheme':'SUNIYO'})
with pd.ExcelWriter(f'{OUT}/OnlineTax/Data/suniyo_26-27_01-04-2026_09-00-00.xlsx') as w:
    pd.DataFrame([['x']]).to_excel(w,header=False,index=False)
    pd.DataFrame(rows).to_excel(w,index=False,startrow=1)
# notices
cats=['DEFICIENCY','NOC','U/S 123 D','U/S 175','U/S 123 A/B','REMINDER U/S 123 D','REMINDER U/S 123 A/B','DEMAND NOTICE','REMINDER DEMAND NOTICE']
def d_str(): 
    d=dt.date(2023,1,1)+dt.timedelta(days=random.randint(0,900)); return d
def noticefile(path,fy):
    rows=[]
    for i in random.sample(range(n),30):
        for _ in range(random.choice([1,2,3])):
            d=d_str(); style=random.choice(['dmy','ts','dmys'])
            val={'dmy':d.strftime('%d-%m-%Y'),'ts':dt.datetime(d.year,d.month,d.day),'dmys':d.strftime('%d/%m/%Y')}[style]
            rows.append({'S.No':len(rows)+1,'UPIC No.':upics[i],'Notice No':f'MCD/ZN/AO/{random.choice([2023,2024,2025])}/{random.randint(1,999)}','Notice Category':random.choice(cats),'Owner Name':owners[i] if random.random()<.8 else owners[i]+' / SMT X, Y',
              'Ward':ward[i],'Colony':colony[i],'Property Address':addr[i],'Zone':'Z','Issue Date':val,'Due Date':val,'Notice Amount in Rs.':100,'Status Description':random.choice(['NOTICE ISSUED','NOTICE SERVED','NOTICE PENDING',None]),
              'Under Filer':random.choice(['22-23','2022-2023',None]),'Non-Filer Year':random.choice(['23-24|24-25',None])})
    df=pd.DataFrame(rows)
    with pd.ExcelWriter(path) as w:
        pd.DataFrame([['Notice report']]).to_excel(w,header=False,index=False)
        df.to_excel(w,index=False,startrow=1)
for fy in ['2022-23','2023-24','2024-25','2025-26','2026-27']:
    noticefile(f'{OUT}/Notices/Data/{fy}.xlsx',fy)
rows=[]
for i in random.sample(range(n),12):
    d=d_str()
    rows.append({'S.No':i,'UPIC No.':upics[i],'Notice No':f'SAM/{i}','Notice Category':random.choice(['DEFICIENCY ISSUENCES (SAMARIDDHI 2022-2023)','NOC APPROVAL ISSUENCES (SAMARIDDHI 2022-2023)WHERE NO DEFICIENCY ISSUED','U/S 123 D']),'Owner Name':owners[i],'Ward':ward[i],'Status Description':'NOTICE ISSUED','Issue Date':random.choice([d.strftime('%d-%m-%Y'),dt.datetime(d.year,d.month,d.day),None])})
pd.DataFrame(rows).to_excel(f'{OUT}/Notices/Data/samridhi status on azi 26.2.25.xlsx',index=False)
# geotag
def geofile(path):
    rows=[]
    for i in random.sample(range(n),30):
        d=d_str()
        rows.append({'S.No':len(rows),'UPIC':upics[i],'Zone':'Z','Ward':ward[i],'Owner Name':owners[i],'Latitude':28.7+random.random()/50,'Longitude':77.1+random.random()/50,'GeoTagging Date':d.strftime('%d-%m-%Y 10:11:12') if random.random()<.5 else d.strftime('%Y-%m-%d 10:11:12'),'Image':'x','Ownership Type':'P','Property Type':'R','Location Address':'x','Colony':colony[i]})
    df=pd.DataFrame(rows)
    with pd.ExcelWriter(path) as w:
        pd.DataFrame([['Geo']]).to_excel(w,header=False,index=False)
        df.to_excel(w,index=False,startrow=1)
for fy in ['23-24','24-25','25-26','26-27']: geofile(f'{OUT}/GeoTag/Data/{fy}.xlsx')
print('ok')
