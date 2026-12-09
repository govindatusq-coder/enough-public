// One rule for what is worth her attention (lib/bear/attention/arbiter.ts), used by the iPhone planner, browser push and
// the top of Drop Bear: hers always; one per job; most important first; a small allowance; nothing thrown away.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ATTENTION,arbitrateHome,arbitrateDay} from '../lib/bear/attention/arbiter.ts';
import {commsFilter} from '../lib/bear/adaptive/comms.ts';
import {fitMessages} from '../lib/bear/services/messages.ts';

const c=(id,kind,taskId=null,essential=false)=>({id,kind,taskId,essential});
const ids=r=>r.show.map(x=>x.id);

test('top of Drop Bear: what could go wrong first, one per job, three at once, the rest kept behind “more”',()=>{
 const r=arbitrateHome([c('chk','checkin','t1'),c('due1','due','t2'),c('reply','reply','t3'),c('esc','escalate','t4',true),c('rec','reconcile','t5',true),c('due2','due','t4'),c('due3','due','t6',true)]);
 assert.deepEqual(ids(r),['rec','esc','due3']);
 assert.equal(r.later.find(l=>l.item.id==='due2').why,'same_job','the same job never shows twice');
 assert.equal(r.later.length,4,'nothing is dropped');assert.ok(r.later.every(l=>['same_job','over_allowance'].includes(l.why)));
});

test('on a hard day only what matters today is put in front of her',()=>{
 const r=arbitrateHome([c('due','due','t1'),c('wait','waiting','t2'),c('reply','reply','t3'),c('soon','due','t4',true)],{hardDay:true});
 assert.deepEqual(ids(r),['soon','reply']);assert.deepEqual(r.later.map(l=>l.why),['hard_day','hard_day']);
});

test('the phone: hers always and free; two of Bear’s; a third only for something due within a day; one per job',()=>{
 assert.deepEqual(ids(arbitrateDay([c('a','due','t1'),c('b','checkin','t2'),c('c','help',null)])),['a','b']);
 assert.deepEqual(ids(arbitrateDay([c('a','due','t1'),c('b','checkin','t2'),c('c','due','t3',true),c('d','due','t4',true)])),['c','d','a'],'never a fourth');
 assert.deepEqual(ids(arbitrateDay([c('mine','own','t1'),c('x','due','t1'),c('a','due','t2'),c('b','due','t3')])),['mine','a','b'],'hers does not use up Bear’s two');
 assert.deepEqual(ids(arbitrateDay([c('a','due','t1'),c('b','due','t2',true)],{onlyOne:true})),['b']);
 assert.equal(ATTENTION.pushPerDay,2);
});

test('browser push and the iPhone now keep the same number on the same day',()=>{
 const day='2026-12-10';const at=h=>`${day}T${String(h).padStart(2,'0')}:00:00+11:00`;
 const web=[9,11,13].map((h,i)=>({reminder:{scheduledFor:at(h)},task:{id:`t${i}`,dueAt:'2026-12-20'}}));
 assert.equal(commsFilter(web,null,'Australia/Sydney').length,2,'was three in the browser');
 const iphone=[9,11,13].map((h,i)=>({id:`m${i}`,kind:'remind',taskId:`t${i}`,at:at(h),title:'',body:'',url:'',category:null,essential:false}));
 assert.equal(fitMessages(iphone,{tz:'Australia/Sydney',quiet:{startMinute:0,endMinute:0},now:new Date('2026-12-09T10:00:00+11:00')}).length,2);
 const urgent=[...web,...[14,15,16].map((h,i)=>({reminder:{scheduledFor:at(h)},task:{id:`u${i}`,dueAt:day}}))];
 assert.equal(commsFilter(urgent,null,'Australia/Sydney').length,3,'urgent ones were unlimited in the browser; now three at most, as on the iPhone');
 const mine=[...web,{reminder:{scheduledFor:at(18)},task:{id:'own',dueAt:null},own:true}];
 assert.ok(commsFilter(mine,null,'Australia/Sydney').some(i=>i.own),'a time she chose always goes');
});

test('the top of Drop Bear from its real sources: a due reminder and a notice about the same job show once',async()=>{
 const {homeAttention}=await import('../lib/bear/attention/arbiter.ts');
 const due=[{taskId:'gas',essential:true,message:'Gas bill'},{taskId:'books',essential:false,message:'Library books'},{taskId:'slip',essential:false,message:'Slip'}];
 const notices=[{id:'w',taskId:'gas',kind:'escalate',essential:true,text:'No reply yet'},{id:'s',kind:'reply',essential:false,text:'Dan said yes'}];
 const r=homeAttention(due,notices);
 assert.deepEqual(r.notices.map(n=>n.id),['w']);assert.deepEqual(r.due.map(d=>d.taskId),['books','slip']);
 assert.equal(r.due.length+r.notices.length,3);assert.equal(r.later.due.length+r.later.notices.length,2,'the gas reminder and Dan’s reply wait behind “more”');
 assert.deepEqual(r.later.notices.map(n=>n.id),['s']);
 assert.ok(r.later.due.some(d=>d.taskId==='gas'),'same job, once');
});
