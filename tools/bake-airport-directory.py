#!/usr/bin/env python3
"""Build a bounded offline directory from public-domain OurAirports airports.csv."""
import csv, json, math, sys
from pathlib import Path

IN = Path(sys.argv[1])
OUT = Path(sys.argv[2] if len(sys.argv)>2 else 'src/data/airport-directory.json')
priority={'large_airport':0,'medium_airport':1,'small_airport':2}
rows={}
for a in csv.DictReader(IN.open(encoding='utf-8-sig', newline='')):
    code=a['iata_code'].strip().upper()
    kind=a['type']
    if kind not in priority or a['scheduled_service']!='yes' or len(code)!=3 or not code.isalpha():
        continue
    try:
        lat,lon=map(float,(a['latitude_deg'],a['longitude_deg']))
    except ValueError:
        continue
    if not math.isfinite(lat) or not math.isfinite(lon) or not(-90<=lat<=90 and -180<=lon<=180):
        continue
    item=[code,a['name'],a['municipality'],a['iso_country'],round(lat,6),round(lon,6),priority[kind],a['ident']]
    if code not in rows or (item[6],item[7])<(rows[code][6],rows[code][7]): rows[code]=item
OUT.write_text(json.dumps(sorted(rows.values()),ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
print(len(rows),'unique scheduled airport codes in',len({r[3] for r in rows.values()}),'country/territory codes')
