// Offline bundled census snapshot. Explicit maintenance command, not a dependency on every release.
// WorldPop Global2, University of Southampton CC BY 4.0, https://api.worldpop.org/v3/documentation
// GeoNames countryInfo, CC BY 4.0, https://www.geonames.org/export/
import {crowdCells,crowdBatch,validateCrowdBatch} from '../src/data/live-crowds.js';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const api='https://api.worldpop.org/v3/';
const year=2026,baseYear=2020;
const curl=(url,args=[])=>execFileSync('curl',['-fsSL','--max-time','25',...args,url],{encoding:'utf8',timeout:30000,maxBuffer:2e6});
const places=[['Tokyo',35.681,139.767],['Shibuya',35.659,139.701],['Osaka',34.6937,135.5023],['Kyoto',35.0116,135.7681],['Biei',43.588,142.467],['Chicago',41.881,-87.63],['New York',40.758,-73.9855],['London',51.507,-.128],['Nairobi',-1.286,36.817],['Sydney',-33.869,151.209],['São Paulo',-23.55,-46.633],['Mexico City',19.4328,-99.1334],['Delhi',28.6139,77.209],['Cairo',30.0444,31.2357],['Jakarta',-6.2088,106.8456],['Saguache',38.087,-106.142],['Murchison',-41.8,172.33]];
const readCountries=y=>{
 const res=JSON.parse(curl(api+'countries?year='+y));
 if(res.data_year!==y||res.countries.length<230)throw Error('Unexpected country response');
 return new Map(res.countries.map(r=>[r.iso3,r.total_population]));
};
const a=readCountries(baseYear),b=readCountries(year),codes=new Map();
for(const line of curl('https://download.geonames.org/export/dump/countryInfo.txt').split(/\r?\n/)){
 if(!line||line.startsWith('#'))continue;
 const [,iso,n]=line.split('\t');if(iso&&+n>0)codes.set(iso,+n);
}
codes.set('XKX',383);
const regions={};
for(const [iso3,p26] of b){
 const p20=a.get(iso3),id=codes.get(iso3);
 if(!id||!Number.isFinite(p20)||!Number.isFinite(p26)||p20<0||p26<0)continue;
 regions[id]={iso3,p20:Math.round(p20),p26:Math.round(p26)};
}
if(Object.keys(regions).length<230)throw Error('Incomplete national census snapshot');
const rows=new Map(),checked=[];
for(const [name,lat,lon] of places){
 const cells=crowdCells(lat,lon),body=JSON.stringify(crowdBatch(cells,year));
 const data=JSON.parse(curl(api+'batch',['-H','Content-Type: application/json','--data-binary',body]));
 const result=validateCrowdBatch(data,cells,year);
 if(result.size!==cells.length)throw Error('Incomplete local census cells: '+name);
 for(const [id,d] of result)rows.set(id,[id,year,d,Date.now()]);
 checked.push({name,cells:result.size,min:Math.min(...result.values()),max:Math.max(...result.values())});
 console.log(name,result.size);
}
writeFileSync('src/data/local/census-national.json',JSON.stringify({source:'WorldPop Global2 /countries?year=2020,2026, CC BY 4.0; ISO mapping GeoNames countryInfo CC BY 4.0',regions})+'\n');
writeFileSync('src/data/local/census-starters.json',JSON.stringify({source:'WorldPop Global2, 2026 population estimates, CC BY 4.0',places:checked,rows:[...rows.values()]})+'\n');
