// Fictional game system; abstract civic response, not actual policing/military procedure.
// Events must carry explicit player attribution: existing building:collapsed is ambiguous.
const MAX_CASES=128, MAX_RECENT=64;
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const number=(v,f=0)=>Number.isFinite(v)?v:f;
const validDistrict=v=>typeof v==='string'&&/^-?\d{1,6},-?\d{1,6}$/.test(v);
const fresh=()=>({version:1,seq:0,cases:[]});
export const civicLevel=score=>score>=24?4:score>=12?3:score>=5?2:score>0?1:0;
export const CIVIC=['clear','review','public safety response','regional disaster support','Meridian Guard emergency support'];
export class CivicResponse {
 constructor(saved){ this.s=saved&&saved.version===1&&Array.isArray(saved.cases)?saved:fresh();
  this.s.seq=Math.max(0,number(this.s.seq));const used=new Set();this.s.cases=this.s.cases.filter(c=>c&&validDistrict(c.district)&&!used.has(c.district)&&used.add(c.district)).slice(-MAX_CASES).map(c=>({district:c.district,score:clamp(number(c.score),0,100),repairDebt:clamp(number(c.repairDebt),0,1000),last:Math.max(0,number(c.last)),events:Math.max(0,Math.floor(number(c.events))),recent:Array.isArray(c.recent)?c.recent.filter(x=>typeof x==='string'&&x.length<=80).slice(-MAX_RECENT):[]}));}
 _case(district,create=false){let c=this.s.cases.find(x=>x.district===district);
  if(!c&&create&&validDistrict(district)){ if(this.s.cases.length>=MAX_CASES){const i=this.s.cases.reduce((j,x,i,a)=>x.score<=a[j].score&&x.repairDebt<=a[j].repairDebt?i:j,0);this.s.cases.splice(i,1);}
   c={district,score:0,repairDebt:0,last:0,events:0,recent:[]};this.s.cases.push(c);
  }return c;}
 record({district,by,weight,eventKey,time,training=false,quiet=false}={}){
  if(by!=='hero'||training||quiet||!validDistrict(district)||!Number.isFinite(weight)||weight<=0)return null;
  const c=this._case(district,true);if(eventKey&&typeof eventKey==='string'&&eventKey.length<=80&&c.recent.includes(eventKey))return null;
  const old=civicLevel(c.score);const w=clamp(weight,.25,8);
  c.score=clamp(c.score+w,0,100);c.repairDebt=clamp(c.repairDebt+w,0,1000);c.events++;c.last=Math.max(c.last,number(time));this.s.seq++;
  if(typeof eventKey==='string'&&eventKey.length<=80){c.recent.push(eventKey);if(c.recent.length>MAX_RECENT)c.recent.shift();}
  return {from:old,...this.status(district)};
 }
 // Time alone cannot erase restitution; this is a separate, explicit completion action.
 restitution(district,amount){const c=this._case(district);if(!c||!Number.isFinite(amount)||amount<=0)return this.status(district);const paid=Math.min(c.repairDebt,amount);c.repairDebt-=paid;c.score=Math.max(0,c.score-paid);return this.status(district);}
 status(district){const c=this._case(district),score=c?.score??0,level=civicLevel(score);return {district,level,label:CIVIC[level],score,repairDebt:c?.repairDebt??0,events:c?.events??0};}
}
// Existing Traffic._services honors maxCars and adds at most one per role per poll.
// This only adjusts ambient response presence; no targeting or tactical procedures.
export function civicServiceCaps(base,level,maxCars){
 const budget=Math.max(0,Math.min(4,Math.floor(number(maxCars)/28)));
 const police=Math.max(0,Math.floor(number(base?.police)));
 const relief=Math.max(0,Math.floor(number(base?.relief)));
 const n=clamp(Math.floor(number(level)),0,4);
 return {police:police+Math.min(budget,n>=3?2:n>=2?1:0),relief:relief+Math.min(budget,n>=4?2:n>=3?1:0)};
}
