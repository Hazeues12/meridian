import test from 'node:test';
import assert from 'node:assert/strict';
import {CrashWatch,lastCrash} from '../src/core/crashwatch.js';

test('recovered graphics reset stays in diagnostics without becoming an unexpected close',()=>{
 const old={};const keys=['localStorage','addEventListener','document','navigator','innerWidth','innerHeight','devicePixelRatio'];
 const events=new EventTarget(),doc=new EventTarget(),data=new Map();
 doc.hidden=false;
 for(const k of keys)old[k]=Object.getOwnPropertyDescriptor(globalThis,k);
 const install=(k,v)=>Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true});
 install('localStorage',{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v))});
 install('addEventListener',events.addEventListener.bind(events));install('document',doc);
 install('navigator',{userAgent:'test'});install('innerWidth',390);install('innerHeight',844);install('devicePixelRatio',1);
 try{
  const cw=new CrashWatch({});cw.started=Date.now()-20000;
  cw.fail('webgl-context-lost');
  assert.equal(lastCrash().failure,'webgl-context-lost');
  assert.equal(cw.recover('other'),false);
  assert.equal(lastCrash().failure,'webgl-context-lost');
  assert.equal(cw.recover('webgl-context-lost'),true);
  assert.equal(cw.recover('webgl-context-lost'),false);
  assert.equal(CrashWatch.log().length,1);
  assert.equal(CrashWatch.log()[0].recovered,true);
  assert.equal(CrashWatch.log()[0].failure,'webgl-context-lost');
  assert.equal(CrashWatch.light(),true);
  events.dispatchEvent(new Event('pagehide'));
  assert.equal(lastCrash(),null);
  CrashWatch.setLight(false);
  assert.equal(CrashWatch.light(),false);
  const next=new CrashWatch({});
  assert.equal(next.notice(),null);
  assert.equal(CrashWatch.log().length,1);
  // A fatal error must not be mistaken for graphics recovery.
  next.fail('repeated-frame-errors');
  assert.equal(next.recover('webgl-context-lost'),false);
  events.dispatchEvent(new Event('pagehide'));
  assert.equal(lastCrash().failure,'repeated-frame-errors');
 }finally{for(const k of keys)if(old[k])Object.defineProperty(globalThis,k,old[k]);else delete globalThis[k];}
});
