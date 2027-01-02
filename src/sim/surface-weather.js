// Local, visited-region game surface history. NOT a pavement-temperature
// observation or real-world road-condition forecast. All rates are tuned to
// game time; unvisited cells are not secretly simulated during absence.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const finite=(x,f=0)=>Number.isFinite(x)?x:f;
const unit=x=>clamp(finite(x),0,1);
const MAX=128, STEP=.25;
const DRY=Object.freeze({snow:0,water:0,ice:0,rain:0,pavement:15,visualCover:0});
const NO_CAUTION=Object.freeze({speed:1,headway:0,ped:1});
export function surfaceCell(lat,lon){
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90)return null;
 const x=((lon+180)%360+360)%360,y=clamp(lat+90,0,180-1e-9);
 return Math.floor(y/STEP)+':'+Math.floor(x/STEP);
}
const validKey=k=>typeof k==='string'&&/^\d{1,3}:\d{1,4}$/.test(k)&&Number(k.split(':')[0])<720&&Number(k.split(':')[1])<1440;
export function frozenGrip(surface){return Math.max(.16,1-.48*unit(surface?.snow)-.8*unit(surface?.ice));}
/** Game-scale speed and following-distance choices; no real-world guidance. */
export function weatherTravel(surface){
 const r=Math.max(unit(surface?.rain),unit(surface?.water)*.5),s=unit(surface?.snow),i=unit(surface?.ice);
 if(r===0&&s===0&&i===0)return NO_CAUTION;
 return {speed:Math.max(.35,1-.22*r-.32*s-.5*i),headway:Math.min(8,3*r+5*s+8*i),ped:Math.max(.48,1-.13*r-.25*s-.4*i)};
}
export function nearbyWeatherReading(lat,lon,at,maxKm=45){
 if(at==null||![lat,lon,at.lat,at.lon].every(Number.isFinite))return false;
 const dl=((lon-at.lon+180)%360+360)%360-180;
 return Math.hypot((lat-at.lat)*111.195,dl*111.195*Math.cos((lat+at.lat)*Math.PI/360))<=maxKm;
}
export class SurfaceWeather {
 constructor(saved){this.cells=new Map();
  if(saved?.v===1&&Array.isArray(saved.cells))for(const row of saved.cells.slice(-MAX)){
   if(!Array.isArray(row)||!validKey(row[0]))continue;
   const [key,snow,water,ice,pavement,visualCover]=row;
   this.cells.set(key,{snow:unit(snow),water:unit(water),ice:unit(ice),pavement:clamp(finite(pavement,15),-80,80),rain:0,visualCover:unit(visualCover)});
  }
 }
 at(lat,lon){return this.cells.get(surfaceCell(lat,lon))??DRY;}
 advance(dtRaw,lat,lon,reading={}){
  const key=surfaceCell(lat,lon),dt=clamp(finite(dtRaw),0,1);if(key===null||!dt)return this.at(lat,lon);
  if(this.active!==key){const prior=this.cells.get(this.active);if(prior)prior.rain=0;this.active=key;} // precipitation is current, surface history persists
  const rain=unit(reading.rain),snowfall=unit(reading.snow),cloud=unit(reading.cloud),temp=clamp(finite(reading.temp,15),-80,80);
  // Air temperature is just a proxy. A slowly responding pavement state and
  // a small clear-sky offset prevent one frame of cold air from freezing all.
  const target=clamp(temp+(1-cloud)*2,-80,80);
  let s=this.cells.get(key);
  if(!s){s={snow:unit(reading.observedSnow),water:0,ice:0,pavement:target,rain:0,visualCover:unit(reading.arrived?reading.cover:0)};}
  else if(reading.arrived&&unit(reading.cover)>s.visualCover)s.visualCover=unit(reading.cover); // snow that fell while he was away
  if(this.cells.has(key))this.cells.delete(key); // deterministic LRU bound; no wall-clock weather invention
  s.pavement+=(target-s.pavement)*(1-Math.exp(-dt/180));s.rain=rain;s.visualCover=unit(s.visualCover+(unit(reading.cover)-s.visualCover)*(1-Math.exp(-dt/60)));
  s.water=unit(s.water+rain*dt/90);
  if(s.pavement<1)s.snow=unit(s.snow+snowfall*dt/900);
  else {const melt=Math.min(s.snow,dt*(.0003+.00004*s.pavement));s.snow-=melt;s.water=unit(s.water+melt*.7);}
  if(s.pavement<-.5){const freeze=Math.min(s.water,dt*Math.min(.012,.0015*(-s.pavement)));s.water-=freeze;s.ice=unit(s.ice+freeze);}
  else if(s.pavement>1){const thaw=Math.min(s.ice,dt*(.0004+.00006*s.pavement));s.ice-=thaw;s.water=unit(s.water+thaw);}
  if(s.pavement>0&&rain<.05)s.water=Math.max(0,s.water-dt*(.00025+.00003*s.pavement));
  this.cells.set(key,s);while(this.cells.size>MAX)this.cells.delete(this.cells.keys().next().value);
  return s;
 }
 snapshot(){return {v:1,cells:[...this.cells].map(([key,s])=>[key,s.snow,s.water,s.ice,s.pavement,s.visualCover])};}
}
