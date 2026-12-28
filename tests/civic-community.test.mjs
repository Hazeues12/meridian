import {test} from 'node:test';
import assert from 'node:assert/strict';
import { CivicResponse, civicLevel } from '../src/sim/civic-response.js';
import { localCivilDay,dutyDay } from '../src/sim/citizen-calendar.js';
test('only explicit attributed incidents raise levels; training/online/ambiguous ignored',()=>{
 let c=new CivicResponse();const d='4075,-7399';
 for(const opts of [{by:'incident'},{by:'hero',quiet:true},{by:'hero',training:true},{by:undefined}]) assert.equal(c.record({district:d,weight:8,...opts}),null);
 assert.equal(c.status(d).level,0);
 let i=0;for(const [weight,level] of [[1,1],[4,2],[7,3],[8,3],[4,4]]) {let r=c.record({district:d,by:'hero',weight,eventKey:'e'+i++});assert.equal(r.level,level);}
 assert.equal(c.record({district:d,by:'hero',weight:8,eventKey:'e0'}),null);
 assert.equal(c.status(d).repairDebt,24);assert.equal(c.status('4076,-7399').level,0);
});
test('save reload preserves debt; explicit restitution de-escalates',()=>{
 let c=new CivicResponse();let d='1,2';c.record({district:d,by:'hero',weight:8});
 c=new CivicResponse(JSON.parse(JSON.stringify(c.s)));
 assert.equal(c.status(d).repairDebt,8);assert.equal(c.restitution(d,4).level,1);
 assert.equal(c.restitution(d,40).level,0);
});
test('bounded storage; failed/invalid inputs do not accumulate',()=>{
 const c=new CivicResponse();for(let i=0;i<1000;i++)c.record({district:i+',2',by:'hero',weight:1});
 assert.equal(c.s.cases.length,128);assert.equal(c.record({district:'constructor',by:'hero',weight:3}),null);
 assert.equal(c.record({district:'1,2',by:'hero',weight:NaN}),null);
});
test('calendar respects local date across midnight; worker and school closures; continuous jobs rotate',()=>{
 const fri=localCivilDay(Date.UTC(2026,11,25,22),0),sat=localCivilDay(Date.UTC(2026,11,25,22),9);
 const child={s:100,type:'child',job:{cat:'school'}},office={...child,type:'worker',job:{cat:'office'}},doctor={...office,job:{cat:'hospital'}};
 assert.equal(sat,fri+1);assert.equal(dutyDay(child,fri,840),true);assert.equal(dutyDay(child,sat,840),false);
 assert.equal(dutyDay(office,fri,682),false);
 let work=0;for(let day=0;day<7;day++)work+=+dutyDay(doctor,fri+day,840);
 assert.equal(work,5);assert.equal(dutyDay(doctor,fri,840),dutyDay(doctor,fri+7,840));
});
import { Citizens } from '../src/sim/citizens.js';
test('actual citizen planner uses local weekday and retains overnight shift',()=>{
 const c=new Citizens();c.country=840;
 const mon=localCivilDay(Date.UTC(2026,11,28),0);
 let p={s:44,type:'worker',home:{x:0,z:0},job:{x:300,z:0,cat:'office'},from:9,to:17};
 c.civilDay=mon;assert.equal(c.plan(p,10).st,'work');
 c.civilDay=mon-1;assert.equal(c.plan(p,10).st,'home');
 // Artificial night-job schedule isolates midnight handling, independently of category hours.
 p={...p,from:22,to:30};c.civilDay=mon+1;assert.equal(c.plan(p,2).st,'work');
 c.civilDay=mon;assert.equal(c.plan(p,2).st,'home'); // Sunday duty closed
});
test('actual citizen bind never assigns indoors or duplicates; changing schedule updates walker destination',()=>{
 const c=new Citizens();c.country=840;c.civilDay=localCivilDay(Date.UTC(2026,11,28),0);
 let p={s:44,type:'worker',home:{x:0,z:0},job:{x:100,z:0,cat:'office'},from:9,to:17,st:'home'};
 c.people=[p];const a={id:19,x:0,z:0},b={id:20,x:0,z:0};
 assert.equal(c.bind(a),null);assert.equal(a.citizen,null);
 p.st='out';p.to2=p.job;assert.equal(c.bind(a),p);assert.equal(c.bind(b),null);
 c.sweep(18,true);assert.equal(a.dest,p.home);
});
import { civicServiceCaps } from '../src/sim/civic-response.js';
test('fictional patrol and relief presence respects traffic budgets',()=>{
 const base={police:1,relief:0};
 assert.deepEqual(civicServiceCaps(base,0,120),base);
 assert.deepEqual(civicServiceCaps(base,2,120),{police:2,relief:0});
 assert.deepEqual(civicServiceCaps(base,4,120),{police:3,relief:2});
 assert.deepEqual(civicServiceCaps(base,4,20),base);
});
