import {needsLight,freshStart} from './crashwatch.js';
// Input type and render workload are independent. A desktop can use the
// efficient renderer without gaining a phone's touch overlay.
const mm = (q) => typeof matchMedia === 'function' && matchMedia(q).matches;
const browser=typeof location!=='undefined'&&typeof document!=='undefined';
const query=browser?new URLSearchParams(location.search):new URLSearchParams();
const force=query.get('touch');
export const TOUCH=force==='1'?true:force==='0'?false:mm('(pointer: coarse)');
const ls=k=>{try{return typeof localStorage!=='undefined'?localStorage.getItem(k):null;}catch{return null;}};
// Start fast by default on PCs. Full-detail mode is a deliberate, reversible
// choice in Options, not inferred from a GPU name or number of processors.
const pref=query.get('perf'),lightQ=query.get('light');
if(browser)freshStart();
export const RECOVERY_LIGHT=lightQ==='1'||lightQ!=='0'&&(ls('meridian.light')==='1'||browser&&needsLight());
export const PC_FAST=browser&&!TOUCH&&(RECOVERY_LIGHT||pref==='1'||pref!=='0'&&ls('meridian.pcDetail')!=='full');
export const LOW_POWER=TOUCH||PC_FAST;
export const LIGHT=RECOVERY_LIGHT||PC_FAST;
export function setPcDetail(fast){
 try{localStorage.setItem('meridian.pcDetail',fast?'fast':'full');return true;}catch{return false;}
}
