#!/usr/bin/env python3
"""DfT 2025 AADF open government data. Keep numbered reference roads only, never
invent an association between an unlabeled street and a nearby counting point.
Source: https://roadtraffic.dft.gov.uk/downloads (OGL v3.0).
Usage: python3 tools/bake-gb-traffic.py ARCHIVE [--hosted DIR] [--seed PATH]
"""
import argparse,csv,io,json,math,re,zipfile
from pathlib import Path
from collections import defaultdict
parser=argparse.ArgumentParser();parser.add_argument('archive',type=Path)
parser.add_argument('--hosted',type=Path);parser.add_argument('--seed',type=Path)
args=parser.parse_args()
year=2025
centers=[(51.5074,-.1278),(52.4862,-1.8904),(53.4808,-2.2426),(53.4084,-2.9916),(51.4816,-3.1791),(55.9533,-3.1883),(55.8642,-4.2518),(51.4545,-2.5879),(52.450,-3.540),(52.2053,.1218),(53.8008,-1.5491),(54.9783,-1.6178)]
tiles=defaultdict(list);seed=[]
def dist(lat,lon,y,x):return math.hypot((lat-y)*111,(lon-x)*111*math.cos(math.radians(y)))
with zipfile.ZipFile(args.archive) as z:
 name=next(n for n in z.namelist() if n.endswith('.csv'))
 for r in csv.DictReader(io.TextIOWrapper(z.open(name),encoding='utf-8-sig')):
  if r['year']!=str(year):continue
  ref=r['road_name'].strip().upper().replace(' ','')
  if not re.fullmatch(r'[MAB]\d+(?:\(M\))?',ref):continue
  try:
   y,x=float(r['latitude']),float(r['longitude']);a=int(r['all_motor_vehicles'])
   if not(49<=y<=61 and -9<=x<=3 and 0<a<250000):continue
   truck=int(r['all_HGVs']);bus=int(r['buses_and_coaches']);motor=int(r['two_wheeled_motor_vehicles'])
  except ValueError:continue
  row=[round(y,5),round(x,5),ref,a,min(a,max(0,truck)),min(a,max(0,bus)),min(a,max(0,motor)),int(r['estimation_method']=='Counted')]
  tiles[f'{math.floor(y)}_{math.floor(x)}'].append(row)
  if any(dist(y,x,*p)<4 for p in centers):seed.append(row)
count=sum(map(len,tiles.values()))
assert count>12000 and len(seed)>150,(count,len(seed))
meta={'year':year,'source':'UK Department for Transport Annual Average Daily Flow, Open Government Licence v3.0','sourceUrl':'https://roadtraffic.dft.gov.uk/downloads'}
if args.seed:
 args.seed.parent.mkdir(parents=True,exist_ok=True)
 args.seed.write_text(json.dumps({**meta,'rows':seed},separators=(',',':'))+'\n')
if args.hosted:
 args.hosted.mkdir(parents=True,exist_ok=True)
 for k,rows in tiles.items():(args.hosted/(k+'.json')).write_text(json.dumps({**meta,'rows':rows},separators=(',',':')))
 (args.hosted/'manifest.json').write_text(json.dumps({**meta,'count':count,'keys':sorted(tiles)},separators=(',',':')))
print(f'DfT {year}: {count} numbered road records, {len(tiles)} regional cells; {len(seed)} bundled')
