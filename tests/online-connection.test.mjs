import test from 'node:test';
import assert from 'node:assert/strict';
import { Online } from '../src/net/online.js';
class Socket {
 static made=[];
 constructor(){this.readyState=0;this.sent=[];this.closed=0;Socket.made.push(this);}
 send(s){this.sent.push(JSON.parse(s));}
 close(){this.closed++;this.readyState=3;this.onclose?.({reason:''});}
 open(){this.readyState=1;this.onopen?.();}
 hear(m){this.onmessage?.({data:JSON.stringify(m)});}
}
const setup=(online=false)=>{Socket.made=[];const g={state:{flags:{online,onlineRoom:'ABCD'},character:{}},bus:{on(){}},ui:{toast(){}}};return new Online(g,{Socket});};
test('turning off online before saved-session boot cancels the pending join',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const o=setup(true);o.stop();t.mock.timers.tick(7000);assert.equal(Socket.made.length,0);assert.equal(o.g.state.flags.online,false);
});
test('a stalled handshake closes the socket and exposes retry, leaving cancels it',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const o=setup();o.start('ABCD');const ws=Socket.made[0];ws.open();assert.equal(o.state,'joining');
 t.mock.timers.tick(12000);assert.equal(o.state,'off');assert.ok(o.why);assert.equal(ws.closed,1);
 o.stop();t.mock.timers.tick(70000);assert.equal(Socket.made.length,1);assert.equal(o.g.state.flags.online,false);
});
test('a delayed welcome refreshes the status; stale sockets and rosters do not survive room changes',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const o=setup();const seen=[];o.onChange=()=>seen.push(o.state);
 o.start('ABCD');const a=Socket.made[0];a.open();t.mock.timers.tick(3000);a.hear(['w','1','Codename']);assert.equal(o.state,'on');assert.equal(seen.at(-1),'on');a.hear(['r',[['a','friend']]]);assert.ok(o.roster);
 o.start('EFGH');const b=Socket.made[1];assert.equal(o.roster,null);a.hear(['w','old','Old']);assert.equal(o.state,'joining');b.open();b.hear(['w','2','Fresh']);t.mock.timers.tick(15000);assert.equal(o.state,'on');assert.equal(b.closed,0);o.stop();
});
