// Compact ODbL source snapshot: delta-coded numeric identity and exact rounded
// centroid, then eight unsigned architecture fields. No network/decompression
// dependency, and preserves the standalone Claude artifact size.
export function decodeArchitecture(data,nyc=false){
 const b=Uint8Array.from(atob(data),c=>c.charCodeAt(0));let at=0;
 function u(){let v=0,s=1;while(at<b.length){const n=b[at++];v+=(n&127)*s;if(n<128)return v;s*=128;}throw Error('Invalid architecture snapshot');}
 const s=()=>{const n=u();return n%2?-(n+1)/2:n/2;},out={};
 const groups=u();for(let g=0;g<groups;g++){
  const x=u(),y=u(),n=u(),rows={};let id=0,lat=0,lon=0;
  for(let j=0;j<n;j++){
   if(!nyc)id+=s();
   lat+=s();lon+=s();
   const coord=(lat/1e5).toFixed(5)+','+(lon/1e5).toFixed(5),key=nyc?coord+','+u()+','+u():id+'|'+coord;
   rows[key]=Array.from({length:8},u);
  }
  if(nyc)Object.assign(out,rows);else out[x+'/'+y]=rows;
 }
 if(at!==b.length)throw Error('Trailing architecture snapshot bytes');return out;
}
export function encodeArchitecture(data,nyc=false){
 const bytes=[],u=n=>{while(n>=128){bytes.push(n%128+128);n=Math.floor(n/128);}bytes.push(n);},s=n=>u(n>=0?n*2:-n*2-1);
 const groups=nyc?[[0,0,data]]:Object.entries(data).map(([k,v])=>[...k.split('/').map(Number),v]);
 u(groups.length);for(const [x,y,rows]of groups){u(x);u(y);const a=Object.entries(rows).map(([key,value])=>{
  if(nyc){const [lat,lon,h,mh]=key.split(',').map(Number);return {id:0,lat:Math.round(lat*1e5),lon:Math.round(lon*1e5),h,mh,value};}
  const [id,c]=key.split('|'),[lat,lon]=c.split(',').map(Number);return {id:Number(id),lat:Math.round(lat*1e5),lon:Math.round(lon*1e5),value};
 }).sort((a,b)=>a.id-b.id||a.lat-b.lat||a.lon-b.lon);
 u(a.length);let id=0,lat=0,lon=0;for(const row of a){if(!nyc){s(row.id-id);id=row.id;}s(row.lat-lat);s(row.lon-lon);lat=row.lat;lon=row.lon;if(nyc){u(row.h);u(row.mh);}row.value.forEach(u);}
 }
 // Used only by the offline build tool; byte string in chunks avoids argument limits.
 let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.slice(i,i+8192));return btoa(str);
}
