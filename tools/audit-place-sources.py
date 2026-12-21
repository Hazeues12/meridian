"""Usage: python tools/audit-place-sources.py NATURAL_EARTH_GEOJSON GEONAMES_CITIES500_ZIP OUTPUT_DIR
See docs/world-coverage.md for data URLs. Run from the repository root.
"""
import json,collections,zipfile,unicodedata,re,math,sys
from pathlib import Path
if len(sys.argv)!=4: raise SystemExit(__doc__)
ne,gn,out=sys.argv[1:]; out=Path(out);out.mkdir(parents=True,exist_ok=True)
R=json.load(open('src/data/world-places.json'))
N=json.load(open(ne))['features']
def norm(s):
 return ' '.join(''.join(c for c in unicodedata.normalize('NFKD',s.casefold()) if not unicodedata.combining(c)).replace('ß','ss').replace('ł','l').replace('ø','o').replace('đ','d').split()) 
def words(s):return re.sub(r'[^\w]+',' ',norm(s)).strip()
NE=collections.defaultdict(list)
for f in N:
 p=f['properties']; x,y=f['geometry']['coordinates'];NE[words(p['NAME'])].append((y,x,p))
grid=collections.defaultdict(list)
with zipfile.ZipFile(gn) as z:
 for line in z.open('cities500.txt'):
  a=line.decode().strip().split('\t'); y,x=map(float,a[4:6]); k=(math.floor(y*2),math.floor(x*2)); grid[k].append((y,x,{words(q) for q in [a[1],a[2],*a[3].split(',')] if q.strip()},a[1],a[8],a[15]))
checked=[];ga=[];modified=[];invalid=[];count=collections.Counter()
for r in R:
 name,region,country,y,x,pop,*aliases=r
 ns={words(q) for q in [name,*re.split(r'[|;]',aliases[0] if aliases else '')] if q.strip()}
 n=NE[words(name)]
 near=[(abs(y-yy)+abs(x-xx),p) for yy,xx,p in n]
 if near:
  d,p=min(near,key=lambda q:q[0])
  if d<.00002:
   count['natural_earth_exact']+=1
   nr=p.get('ADM1NAME') or ''
   if nr!=region: modified.append([r,nr])
  else: count['natural_earth_same_name_different_point']+=1
 else:count['natural_earth_name_unmatched']+=1
 ky,kx=math.floor(y*2),math.floor(x*2)
 m=[]
 for dy in range(-1,2):
  for dx in range(-2,3):
   k=(ky+dy,((kx+dx+360)%720)-360)
   for yy,xx,nn,ref,rc,rp in grid[k]:
    if ns&nn:
     d=111.2*math.hypot(y-yy,((x-xx+180)%360-180)*math.cos(math.radians(y)))
     if d<=25:m.append((d,ref,rc,rp))
 if m:
  best=min(m);count['geonames_within_25km']+=1
  if best[0]<=10:count['geonames_within_10km']+=1
  ga.append([r,*best])
 else:invalid.append(r)
 checked.append({'name':name,'region':region,'country':country,'lat':y,'lon':x,'naturalEarthExact':bool(near and min(q[0] for q in near)<.00002),'geoNamesNearest':list(min(m)) if m else None})
json.dump(checked,open(out/'checked.json','w'),ensure_ascii=False)
json.dump(modified,open(out/'region-review.json','w'),ensure_ascii=False)
json.dump(invalid,open(out/'unmatched.json','w'),ensure_ascii=False)
print('rows',len(R),'source',len(N),'countries',len(set(r[2] for r in R)),count,'modified',len(modified));print('region samples',modified[:15]);print('unmatched',invalid[:15])
