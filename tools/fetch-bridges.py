# Real bridges of the world from Wikidata (CC0): where, what kind, how long, main span, height, clearance. -> src/data/local/bridges.json
import json, time, urllib.parse, urllib.request
def q(s):
    u='https://query.wikidata.org/sparql?format=json&query='+urllib.parse.quote(s)
    for k in range(4):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'MeridianGameBake/1.0 (https://github.com/Hazeues12/meridian)'}),timeout=90))['results']['bindings']
        except Exception as e: print('retry',str(e)[:90]); time.sleep(8*(k+1))
    return []
TYPES=[('suspension','Q12570'),('cable','Q158555'),('cable','Q1385169'),('suspension','Q7448015'),('suspension','Q12570'),('through','Q5592057'),('through','Q818882'),('lift','Q1898246'),('bascule','Q911663'),('swing','Q950431'),('cantilever','Q1429218'),('covered','Q1825472'),('truss','Q158218'),('arch','Q158438'),('viaduct','Q181348'),('girder','Q1735471'),('girder','Q1055465'),('girder','Q158626')]
rows={}
def num(b,k):
    try: return float(b[k]['value'])
    except: return None
def take(bs,kind):
    n=0
    for b in bs:
        i=b['b']['value'].rsplit('/',1)[1]
        try: lon,lat=map(float,b['c']['value'][6:-1].split())
        except: continue
        r=rows.setdefault(i,{'lat':lat,'lon':lon,'k':None,'n':b.get('l',{}).get('value','')})
        if kind and not r['k']: r['k']=kind; n+=1
        for k in ('len','span','h','cl'):
            v=num(b,k)
            if v and v>1: r[k]=max(r.get(k,0),v) if k!='cl' else v
    return n
SEL='SELECT ?b ?c ?l (MAX(?a1) AS ?len) (MAX(?a2) AS ?span) (MAX(?a3) AS ?h) (MAX(?a4) AS ?cl) WHERE { %s ?b wdt:P625 ?c. OPTIONAL{?b p:P2043/psn:P2043/wikibase:quantityAmount ?a1} OPTIONAL{?b p:P2787/psn:P2787/wikibase:quantityAmount ?a2} OPTIONAL{?b p:P2048/psn:P2048/wikibase:quantityAmount ?a3} OPTIONAL{?b p:P2793/psn:P2793/wikibase:quantityAmount ?a4} OPTIONAL{?b rdfs:label ?l. FILTER(LANG(?l)="en")} } GROUP BY ?b ?c ?l'
for kind,t in TYPES:
    for prop in ('P31','P279'):
        if prop=='P279': w='?t wdt:P279 wd:%s. ?b wdt:P31 ?t.'%t
        else: w='{?b wdt:P31 wd:%s.} UNION {?b wdt:P1880 wd:%s.}'%(t,t)
        bs=q(SEL%w); print(kind,prop,len(bs),take(bs,kind))
bs=q(SEL%'?b wdt:P31/wdt:P279? wd:Q12280. ?b wdt:P2043 ?x. FILTER(?x>300)'); print('long, no kind',len(bs),take(bs,None))
out=[]
for i,r in rows.items():
    L=r.get('len',0); S=r.get('span',0)
    if L>170000 or S>2200: continue
    if not r['k'] and L<300: continue
    if max(L,S)<20 and r['k'] not in ('covered','lift','bascule','swing'): continue
    out.append([round(r['lat'],5),round(r['lon'],5),r['k'] or '',round(L),round(S),round(r.get('h',0)),round(r.get('cl',0)),(r['n'] or '')[:46]])
out.sort(); json.dump({'source':'Wikidata (CC0)','rows':out},open('src/data/local/bridges.json','w'),ensure_ascii=False,separators=(',',':')); from collections import Counter
print(len(out),Counter(o[2] for o in out)); print([o for o in out if 'Golden Gate' in o[7] or 'Brooklyn Bridge' in o[7] or 'Skyway' in o[7] or 'Millau' in o[7] or 'Akashi' in o[7] or 'Forth Bridge'==o[7]])
