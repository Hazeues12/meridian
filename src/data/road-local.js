// Visual conventions, not a surveyed inventory of paint or a driving guide.
// Each explicit country example is source-backed in docs/mason-library-lessons.md.
const YELLOW=new Set([76,124,404,840]);
const MPH=new Set([826,840]);
const MODULE=new Map([[826,1],[36,2],[554,3]]);
export const cityMarkModule=id=>MODULE.get(id)??0;
export const yellowOpposing=id=>YELLOW.has(id);
export const roadSpeed=(mps,id,driving=false)=>{
 if(!driving&&mps>=340)return `Mach ${(mps/340).toFixed(mps>3400?0:1)}`;
 const mph=driving&&MPH.has(id);
 return `${Math.round(mps*(mph?2.236936:3.6))} ${mph?'mph':'km/h'}`;
};

// 1: yellow opposing line, 2: white opposing, 3: white same-way lane,
// 4: edge only. Higher groups select a jurisdiction's paint module.
// South Africa groups 4/5/6 distinguish two-way, forward and reversed
// carriageways so the yellow shoulder line stays on the actual left.
export function markingCode({c,form=0,surface=0,lanes=0,oneWay=false,direction=1,id=0,yellow=false}){
 if(surface===2||c<1||c>=5)return 0;
 // The manual specifies yellow left and white right edge lines. Apply
 // the approximation only to major roads and known one-way ramps.
 if(id===710&&(c<=2||form===3)&&surface!==2){
  if(!oneWay&&form!==3&&lanes!==1)return 18; // white opposing, yellow shoulders
  if(oneWay){const family=direction<0?6:5;const kind=form===3||lanes===1||(!lanes&&form!==1)?4:3;return kind+family*4;}
 }
 let kind=0;
 if(form===3)kind=4;
 else if(oneWay)kind=c<=3&&lanes!==1&&(lanes>=2||form===1)?3:0;
 else if(lanes!==1)kind=yellow||yellowOpposing(id)?1:2;
 return kind?kind+cityMarkModule(id)*4:0;
}

export function placeLabel(place,near){
 if(!place?.name)return near??'';
 const native=place.nativeName?.trim();
 const show=native&&native!==place.name?`${native} · ${place.name}`:place.name;
 return near&&near!==place.name&&near!==native?`${show}, ${near}`:show;
}
