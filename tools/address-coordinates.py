"""Companion to addresses.py. Project to 5m cells in S-JTSK, verify every address before packing."""
import pathlib,hashlib,struct
exec(pathlib.Path('tools/addresses.py').read_text().split('def save')[0])
import gzip
out=pathlib.Path('tools/roads')
data=bytearray()
i=0
def var(d):
 n=2*d if d>=0 else -2*d-1
 while n>=128:data.append(128+(n&127));n>>=7
 data.append(n)
with zipfile.ZipFile(source) as archive:
 for name in sorted(archive.namelist()):
  if not name.lower().endswith('.csv'):continue
  streets={}
  with archive.open(name) as f:
   rows=csv.reader(io.TextIOWrapper(f,encoding='cp1250'),delimiter=';')
   next(rows)
   for r in rows:
    if not r[12] or not r[15]: continue
    town,part,street=r[2],r[8],r[10]
    first=street or part or town
    area=', '.join(dict.fromkeys(x for x in (part if town=='Praha' else '',r[6] or town) if x and x!=first))
    num=('ev. ' if 'ev' in r[11] else '')+r[12]+('/'+r[13]+r[14] if r[13] else '')
    xy=[round(float(t)/5) for t in r[16:18]] if all(r[16:18]) else [0,0]
    streets.setdefault((first,area,r[15]),[]).append((num,*xy))
  for key,nums in sorted(streets.items()):
   if i%256==0:
    batch=json.loads((target/(str(i//256)+'.json')).read_text())
   assert [n[0] for n in nums]==batch[i%256]
   a=b=0
   for _,x,y in nums:var(x-a);var(y-b);a=x;b=y
   i+=1
packed=gzip.compress(data,compresslevel=6,mtime=0)
print(i,len(packed),hashlib.sha256(packed).hexdigest())
for k in range(0,len(packed),480000):(out/('xy%02d.part'%(k//480000))).write_bytes(packed[k:k+480000])
