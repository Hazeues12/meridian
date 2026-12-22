import test from 'node:test';
import assert from 'node:assert/strict';
import { InputMap } from '../src/core/input.js';

const fakeTarget = () => {
  const listeners = new Map();
  return { addEventListener(type, fn) { listeners.set(type, fn); }, emit(type, e = {}) { listeners.get(type)?.(e); } };
};
const keyEvent = (code, tagName = 'DIV') => ({code,target:{tagName},preventDefault(){}});
const pad = (axes = [0,0,0,0], pressed = []) => ({connected:true,index:0,id:'Test standard',axes,buttons:Array.from({length:16},(_,i)=>({pressed:pressed.includes(i),value:pressed.includes(i)?1:0}))});
const withPads = (get, fn) => {
  const original = Object.getOwnPropertyDescriptor(navigator,'getGamepads');
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:get});
  try { fn(); } finally { if(original)Object.defineProperty(navigator,'getGamepads',original);else delete navigator.getGamepads; }
};

test('blur clears held inputs, unconsumed press edges, look and touch axes', () => {
  const t=fakeTarget(), i=new InputMap(t);
  i.hold('KeyW','Space');i.tap('KeyQ');i.look(25,-30);i.mouse.buttons=1;i.mouse.wheel=1;i.touch.throttle=.9;
  t.emit('blur');
  const s=i.snapshot();
  assert.equal(s.throttle,0);assert.equal(s.jump,false);assert.equal(s.grab,false);assert.equal(s.lookX,0);assert.equal(s.lookY,0);assert.equal(s.fire1,false);assert.equal(s.tierDelta,0);
});

test('typing or keyboard activating a menu control does not also operate the hero', () => {
  const t=fakeTarget(),i=new InputMap(t);
  for(const tag of ['INPUT','TEXTAREA','SELECT','BUTTON']){
    t.emit('keydown',keyEvent('Space',tag));t.emit('keydown',keyEvent('KeyQ',tag));t.emit('keydown',keyEvent('Tab',tag));
  }
  const s=i.snapshot();assert.equal(s.jump,false);assert.equal(s.grab,false);assert.equal(s.menu,false);
  t.emit('keydown',keyEvent('Escape','BUTTON'));assert.equal(i.snapshot().menu,true);
});

test('changing bindings clears old held key so a remapped action cannot stay stuck',()=>{
  const i=new InputMap();i.hold('KeyW');assert.equal(i.snapshot().throttle,1);
  i.setBinds({KeyW:'KeyI'});assert.equal(i.snapshot().throttle,0);
});

test('controller API failures and limited axes never poison the physics input',()=>{
  const i=new InputMap();
  withPads(()=>{throw Error('not permitted')},()=>{i.hold('KeyW');assert.equal(i.snapshot().throttle,1);i.release('KeyW')});
  withPads(()=>[pad([NaN])],()=>{const s=i.snapshot();for(const k of ['throttle','strafe','lift','lookX','lookY'])assert.ok(Number.isFinite(s[k]),k)});
});

test('controller right stick cancels camera idle and has frame-rate-independent motion; A jumps once',()=>{
  const i=new InputMap(),p=pad([0,0,.8,-.4],[0]);
  withPads(()=>[p],()=>{
    const a=i.snapshot(1/30);assert.equal(a.jump,true);assert.equal(a.mouseMoved,true);assert.equal(a.any,true);
    const b=i.snapshot(1/60),c=i.snapshot(1/60);assert.equal(b.jump,false);assert.equal(c.jump,false);
    assert.ok(Math.abs(a.lookX-b.lookX-c.lookX)<1e-10);
    assert.equal(a.lift,1);
  });
});

test('disconnect and reconnect does not retain stale gamepad button edges',()=>{
  const i=new InputMap();let p=pad([0,0,0,0],[5]);
  withPads(()=>p?[p]:[],()=>{
    assert.equal(i.snapshot().grab,true);assert.equal(i.snapshot().grab,false);p=null;assert.equal(i.snapshot().grabHeld,false);
    p=pad([0,0,0,0],[5]);assert.equal(i.snapshot().grab,true);
  });
});
