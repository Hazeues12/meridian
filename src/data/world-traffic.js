// Simulation estimates, not measured traffic. Local census-derived resident density and actual
// mapped road class/lanes/surface set demand; use official counts wherever a road matches.
const BASE={1:34000,2:15500,3:9000,4:3600,5:950,6:110,7:80};
const RURAL={1:.52,2:.29,3:.18,4:.10,5:.055,6:.045,7:.045};
const BASE_LANES={1:4,2:2,3:2,4:2,5:2,6:1,7:1};
export function estimateTraffic(cls,{density,lanes=0,surface=0,oneway=false,form=0}={}){
  if(!BASE[cls])return {aadt:0,trucks:0,speed:0};
  const d=density==null?650:Math.max(0,density);
  const urban=Math.min(2.1,Math.log1p(d/80)/Math.log(1+3000/80));
  const mult=RURAL[cls]+urban*(1-RURAL[cls]);
  const laneScale=lanes?Math.max(.32,Math.min(2.5,lanes/BASE_LANES[cls])):1;
  const rough=surface===2;
  const aadt=BASE[cls]*mult*laneScale*(rough ? .4 : 1)*(form===3 ? .45 : 1)*(oneway&&!lanes ? .65 : 1);
  // Expected moving speed (m/s), not a posted speed limit. Dense streets
  // are slower than a free-flow intercity arterial, increasing visible queues.
  const city=Math.min(1,Math.sqrt(d/5500)),fast=({1:24,2:17,3:14,4:11,5:8,6:4.5,7:5})[cls],slow=({1:17,2:9.5,3:8,4:7,5:6,6:3.5,7:4})[cls];
  const speed=rough?(cls>=6?3.5:7):fast+(slow-fast)*city;
  return {aadt:Math.round(Math.max(cls>=6?1:5,aadt)),trucks:cls===1?.095:cls===2?.055:cls===3?.038:cls===4?.025:.012,speed};
}
export function neighborhoodVehicleLimit(density, arterialCount=0){
  if(density==null)return Infinity;
  const d=Math.max(0,density);
  // Low-density streets are quiet, but major mapped intercity links can still be busy.
  return Math.round(9+d/48+1.4*Math.sqrt(d)+Math.min(145,Math.max(0,arterialCount)));
}
export function roadHalfWidth(cls,lanes,form,oneway){
  if(lanes&&cls<6)return Math.min(16,(lanes*3.3+(form===1?2.4:.7))*.5);
  if(form===3)return 2.8;
  if(form===1&&oneway)return 6.9;
  return ({1:8,2:5.5,3:4.5,4:3.75,5:3,6:2.25,7:1.8,9:.95})[cls]??3;
}
// Positive distances are to the locally valid driving side, negative on the opposite
// side of the centreline only for a mapped one-way carriageway with multiple lanes.
export function laneOffset(cls,lanes,form,oneway,laneIndex=0){
  const half=roadHalfWidth(cls,lanes,form,oneway);
  if(oneway){
    if(!lanes)return form===3?0:Math.min(half*.3,1.6);
    const count=Math.max(1,Math.min(8,lanes)),i=Math.min(count-1,Math.max(0,laneIndex|0));
    return Math.max(-half+1.15,Math.min(half-1.15,((count-1)/2-i)*3.3));
  }
  if(lanes<3)return Math.min(half*.45,2.4);
  const count=Math.max(1,Math.floor(lanes/2)),i=Math.min(count-1,Math.max(0,laneIndex|0));
  return Math.min(half-1.15,1.65+3.3*i);
}
