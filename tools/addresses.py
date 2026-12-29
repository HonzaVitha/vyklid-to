"""Generate compact address groups; no customer data or API key is used."""
import csv, io, json, zipfile, pathlib, hashlib, subprocess, os
date='20261130'
url=f'https://vdp.cuzk.gov.cz/vymenny_format/csv/{date}_OB_ADR_csv.zip'
source=pathlib.Path(os.environ.get('RUIAN_ZIP',f'/tmp/ruian-{date}.zip'))
target=pathlib.Path('backend/public/assets/ruian-'+date)
target.mkdir(parents=True,exist_ok=True)
if not source.exists():
    tmp=source.with_suffix('.part')
    subprocess.run(['curl','-fsSL','--retry','2','--max-time','360',url,'-o',str(tmp)],check=True)
    tmp.replace(source)
if hashlib.sha256(source.read_bytes()).hexdigest()!='848fbd4a65792f41dfcbc74f90446fb45bed735cfd1a0d05ccc9b9c156f5effb':
    raise ValueError('Unexpected RUIAN release')
def save(name,data):
    (target/(str(name)+'.json')).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
groups=[]
batch=[]
total=0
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
                streets.setdefault((first,area,r[15]),[]).append(num)
                total+=1
        for key,nums in sorted(streets.items()):
            groups.append(key)
            batch.append(nums)
            if len(batch)==256:
                save(len(groups)//256-1,batch)
                batch=[]
if batch:save(len(groups)//256,batch)
if total<2500000:raise ValueError('Incomplete Czech address database')
save('index',groups)
print('Verified RUIAN',date,total,'addresses,',len(groups),'groups')
