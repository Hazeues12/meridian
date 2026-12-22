# Real national figures for the street economy and the people in it: World Bank Open Data (CC BY 4.0), latest year available.
# Output src/data/local/economy.json: { isoNumeric: [priceLevel vs US, GDP per head US$, farm %, industry %, services %, unemployed %, under 15 %, over 64 %] }
import json, urllib.request, pycountry
IND=['NY.GDP.PCAP.CD','NY.GDP.PCAP.PP.CD','SL.AGR.EMPL.ZS','SL.IND.EMPL.ZS','SL.SRV.EMPL.ZS','SL.UEM.TOTL.ZS','SP.POP.0014.TO.ZS','SP.POP.65UP.TO.ZS']
rows={}
for k,i in enumerate(IND):
    d=json.load(urllib.request.urlopen(f'https://api.worldbank.org/v2/country/all/indicator/{i}?format=json&mrnev=1&per_page=400',timeout=60))
    for r in d[1]:
        if r['value'] is not None: rows.setdefault(r['countryiso3code'],[None]*len(IND))[k]=r['value']
out={}
for iso,v in rows.items():
    c=pycountry.countries.get(alpha_3=iso)
    if not c or v[0] is None: continue
    price=v[0]/v[1] if v[1] else None
    out[str(int(c.numeric))]=[round(price,3) if price else None,round(v[0])]+[round(x,1) if x is not None else None for x in v[2:]]
json.dump(out,open('src/data/local/economy.json','w'),separators=(',',':'))
print(len(out),{k:out[k] for k in ('840','392','566','356','756')})
