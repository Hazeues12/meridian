import '../core/fast-math.js';
// CPU-only exact city geometry: the same existing building builder, with
// immutable per-tile snapshots. No rendering, collision or map data changes.
import {buildBuildings} from './citygeo.js';
import {Frame} from '../core/geo.js';
self.onmessage=({data:m})=>{
 try{
  const frame=m.frame?new Frame(m.frame.lat0,m.frame.lon0):null;
  const geo=buildBuildings(m.index,m.ids,{cx:m.cx,cz:m.cz,frame,districts:m.districts});
  // Geometry builder may return sliced views. Transfer only their actual
  // backing buffers (once each) without copying them onto the render thread.
  self.postMessage({id:m.id,geo},[...new Set(Object.values(geo).filter(ArrayBuffer.isView).map(a=>a.buffer))]);
 }catch(e){self.postMessage({id:m.id,error:String(e?.message??e)});}
};
