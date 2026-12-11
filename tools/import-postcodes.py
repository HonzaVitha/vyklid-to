"""Import public Czech Post CSV ZIP downloaded from its customer outputs page.

Usage: python tools/import-postcodes.py PATH/TO/zv_cobce_psc.zip
No addresses or customer data are imported; only locality names and postal codes.
"""
import csv
import hashlib
import io
import json
from pathlib import Path
import sys
import unicodedata
import zipfile

root = Path(__file__).resolve().parent.parent
archive = Path(sys.argv[1]).read_bytes()
with zipfile.ZipFile(io.BytesIO(archive)) as source:
    rows = list(csv.DictReader(io.StringIO(source.read('zv_cobce_psc.csv').decode('cp1250')), delimiter=';'))
prague = [r for r in rows if r['kodobce'] == '554782']
fold = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if not unicodedata.combining(c))
catalog = {}
for locality in json.loads((root / 'locations.json').read_text(encoding='utf-8'))['locations']:
    name = locality['name']
    if locality['region'] == 'south_bohemia':
        matches = [r for r in rows if r['nazobce'] == name and r['kodkraj'] == '35']
    elif locality['kind'] == 'administrative_district':
        matches = [r for r in prague if r['nazmomc'] == name]
    else:
        matches = [r for r in prague if fold(r['nazcobce']) == fold(name)]
        if locality['id'] == 'praha-nedvezi':
            matches = [r for r in prague if r['nazcobce'] == 'Nedvězí u Říčan']
    # Informal names (Letná, Pankrác, Barrandov, Lužiny) have no exact administrative
    # counterpart in the source. Check Prague as a whole rather than invent a range.
    coverage = 'locality'
    if not matches and locality['region'] == 'prague':
        matches, coverage = prague, 'city'
    if not matches:
        raise ValueError('Unmapped locality: ' + locality['id'])
    codes = sorted(set(r['psc'] for r in matches))
    if not all(len(code) == 5 and code.isdigit() for code in codes):
        raise ValueError('Invalid postal code')
    catalog[locality['id']] = {'name': name, 'codes': codes, 'coverage': coverage}
header = ('// Public reference data: Česká pošta, s.p., customer outputs.\n'
          '// https://www.ceskaposta.cz/cs/ke-stazeni/zakaznicke-vystupy\n'
          '// File: https://www.ceskaposta.cz/documents/d/guest/csv_cobce_psc-zip?download=true\n'
          '// Imported 2026-12-11; ZIP SHA-256: ' + hashlib.sha256(archive).hexdigest() + '\n'
          '// Rebuild: python tools/import-postcodes.py PATH/TO/zv_cobce_psc.zip\n')
(root / 'postal-codes.js').write_text(header + 'export const postalCodes = ' + json.dumps(catalog, ensure_ascii=False, indent=1) + ';\n', encoding='utf-8')
print('Imported', len(catalog), 'localities; city-level fallback:', [k for k, v in catalog.items() if v['coverage'] == 'city'])
