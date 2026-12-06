import sys, json, random, types
sys.path.insert(0, sys.argv[1])  # folder containing excel.py
for m in ('gspread',):
    pass
import excel
from excel import ExcelDedupe as X
from rapidfuzz import fuzz
random.seed(7)
cols = [v for k,v in excel.COLONIES.items()]
words = ["HOUSE NO","H NO","PLOT","KH NO","GALI NO","BLK-A","BLOCK B","GF","FF","FIRST FLOOR","NEAR TEMPLE","LANDMARK NEAR SCHOOL","DELHI","110084","STATE:-DELHI, PIN:-110042","RD","STREET","SHOP NO","UPPER","BASEMENT","TYP- OWNED","NEW DELHI"]
def addr():
    parts=[]
    for _ in range(random.randint(1,3)):
        parts.append(random.choice(words)+" "+str(random.randint(1,999)))
    parts.append(random.choice(cols).split(',')[0])
    if random.random()<.5: parts.append(random.choice(cols).split(',')[0])
    if random.random()<.3: parts.append(random.choice(["ADARSH NAGAR","JAHANGIRPURI","azad pur","BURARI"]))
    random.shuffle(parts)
    s=", ".join(parts)
    if random.random()<.3: s=s.lower()
    if random.random()<.2: s=s.replace(", ","\n",1)
    return s
def perturb(s):
    s=list(s)
    for _ in range(random.randint(0,4)):
        if s: 
            i=random.randrange(len(s)); op=random.random()
            if op<.4: s[i]=random.choice("ABCDEFGHIJ0123456789 ")
            elif op<.7: del s[i]
            else: s.insert(i, random.choice("AEIOU"))
    return "".join(s)
raw=[addr() for _ in range(400)]
out={"norm":[], "loc":[], "pairs":[], "ward":[], "name":[]}
for a in raw:
    n=X.normalize_address(a, electricity=True)
    out["norm"].append([a,n]); out["loc"].append([n, X._get_locality_keys(n)])
norms=[x[1] for x in out["norm"]]
for i in range(3000):
    a=random.choice(norms); b=random.choice(norms) if random.random()<.5 else perturb(a)
    if random.random()<.2: b=b+" "+random.choice(norms)
    out["pairs"].append([a,b,fuzz.ratio(a,b),fuzz.token_set_ratio(a,b),fuzz.token_sort_ratio(a,b),fuzz.partial_ratio(a,b)])
for w in ["Adarsh Nagar","ADARSH\nJahangirpuri","Ward H 12","Dhirpur","azad pur","  ",""]:
    out["ward"].append([w, sorted(X._split_nextline_merged(w))])
for a,b in [("Ram Kumar S/O Shyam","SHYAM KUMAR RAM"),("A","B"),("","x")]:
    out["name"].append([a,b,X._score_name(X.normalize_name(a),X.normalize_name(b))])
json.dump(out, open('ref.json','w'))
print("ok", len(out["pairs"]))
