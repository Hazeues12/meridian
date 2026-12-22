// Design coefficients, not measured visibility. Sunlight attenuates with depth;
// suspended sediment reduces contrast even in daylight.
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function diveOptics(type,id,depth,night=0,rain=0,disturbance=0,manual=false){
 const clarity=({reef:46,kerama:37,solimoes:3.7,negro:4.5,thames:4.2,greatlakes:13}[id]??
  {sea:34,river:6,lake:11,pond:3.8}[type]??8)/(1+clamp(rain,0,1)*.38+clamp(disturbance,0,1)*.55);
 const d=Math.max(0,depth);
 const sun=(1-clamp(night,0,1)*.98)*Math.exp(-d*(.010+(.19/clarity)));
 const range=clarity*(.45+.55*Math.sqrt(sun));
 const sensor=manual||range<7||sun<.20;
 return {sun,range,sensor,reach:sensor?clamp(range*.94+7,9,33):0};
}
