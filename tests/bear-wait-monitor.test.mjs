// While a job waits on a delivery or a reply, Bear holds a contract for it (lib/bear/rre/monitor.ts): when it's expected, the
// last safe day to switch, and the other way. From it Bear warns ahead of time (planned for the phone, no app opening needed),
// the top of Drop Bear says where it stands, and the job's page says what Bear is watching for. Nothing is chased or bought.
import test from 'node:test';
import assert from 'node:assert/strict';
import {person,NOW} from '../scripts/relief-benchmark.mjs';
import {unload} from '../lib/bear/board/service.ts';
import {giveToBear,stepAction,detailView} from '../lib/bear/rre/service.ts';
import {waitContract,warnOn,waitNotices,dayLabel} from '../lib/bear/rre/monitor.ts';
import {buildMessages,fitMessages} from '../lib/bear/services/messages.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {homeAttention} from '../lib/bear/attention/arbiter.ts';

async function ordered(text='Order a red scrunchie for Sarah by Friday 18 December'){
 const s=await person();const r=await unload(s,null,{text,via:'text'},NOW);const id=r.added[0].id;
 await giveToBear(s,null,id,NOW);const d=await stepAction(s,id,{action:'done'},NOW);return {s,id,d,t:await s.get('tasks',id)};
}

test('ordered online: the contract knows when it’s expected, the last safe day, and the other way (with a day’s margin)',async()=>{
 const {t,d}=await ordered();const c=waitContract(t,'2026-12-10');
 assert.equal(c.kind,'delivery');assert.equal(c.expectedBy,'2026-12-12');assert.equal(c.outcomeBy,'2026-12-18');
 assert.deepEqual(c.fallback,{pathwayId:'shop',label:'Buy it locally',actBy:'2026-12-17'});assert.equal(warnOn(c),'2026-12-16');
 assert.deepEqual(['2026-12-10','2026-12-14','2026-12-16','2026-12-19'].map(x=>waitContract(t,x).state),['watching','overdue','at_risk','late']);
 assert.match(d.watch.line,/expected by Sat 12 Dec\. If it hasn’t come by Thu 17 Dec, the other way is to buy it locally, still in time for Fri 18 Dec\. Bear will check with you the day before\./);
});

test('the warning is planned for the phone ahead of time, and goes even on a full day (it protects a date)',async()=>{
 const {s,t}=await ordered();const p=await ensureProfile(s);
 const w=buildMessages({tasks:[t],profile:p,now:NOW}).filter(m=>m.kind==='watch');
 assert.equal(w.length,1);assert.equal(w[0].at,'2026-12-15T23:00:00.000Z','10 am Wed 16 Dec in Sydney');assert.equal(w[0].essential,true);
 assert.match(w[0].body,/hasn’t come by Thu 17 Dec, you can still buy it locally in time for Fri 18 Dec/);
 const other=k=>({id:`o${k}`,kind:'checkin',taskId:`x${k}`,at:'2026-12-16T01:00:00.000Z',title:'',body:'',url:'',category:null,essential:false});
 const fitted=fitMessages([other(1),other(2),other(3),w[0]],{tz:'Australia/Sydney',quiet:{startMinute:0,endMinute:0},now:NOW});
 assert.ok(fitted.some(m=>m.kind==='watch'),'the warning is not crowded out');
});

test('once it arrives, the contract and its warning are gone',async()=>{
 const {s,id}=await ordered();const later=new Date('2026-12-13T10:00:00+11:00');
 await stepAction(s,id,{action:'arrived'},later);const t=await s.get('tasks',id);
 assert.equal(waitContract(t,'2026-12-14'),null);assert.equal(buildMessages({tasks:[t],profile:await ensureProfile(s),now:later}).filter(m=>m.kind==='watch').length,0);
});

test('the top of Drop Bear: nothing while it’s on time, “has it come?” once late, a warning with the other way near the last safe day',async()=>{
 const {t}=await ordered();
 assert.equal(waitNotices([t],'2026-12-11',dayLabel).length,0);
 const [late]=waitNotices([t],'2026-12-14',dayLabel);assert.equal(late.kind,'waiting');assert.match(late.text,/expected by Sat 12 Dec and it hasn’t arrived\. Has it come\?/);
 const [risk]=waitNotices([t],'2026-12-16',dayLabel);assert.equal(risk.kind,'escalate');assert.equal(risk.essential,true);
 assert.match(risk.text,/To still have it by Fri 18 Dec, buy it locally by Thu 17 Dec\./);
 const top=homeAttention([{taskId:t.id,essential:false,message:'Check it arrived'}],[risk]);
 assert.equal(top.notices.length,1);assert.equal(top.due.length,0,'one note per job: the warning, not also the check-back');
});

test('a reply Bear’s agent is waiting on: warned two days before her boundary, planned ahead',async()=>{
 const s=await person();const p=await ensureProfile(s);
 const t={id:'t-gavin',title:'Reschedule the review with Gavin',status:'open',isDemo:false,notes:null,dueAt:null,remind:null,listId:null,createdAt:NOW.toISOString(),updatedAt:NOW.toISOString(),
  agent:{milestone:'waiting_person',waitingFor:'Gavin',slot:null,facts:{boundary:{value:'2026-12-18'}},handoffs:[],watches:[]}};
 const w=buildMessages({tasks:[t],profile:p,now:NOW}).filter(m=>m.kind==='watch');
 assert.equal(w.length,1);assert.equal(w[0].title,'No reply from Gavin yet');assert.equal(w[0].at,'2026-12-15T23:00:00.000Z');assert.equal(w[0].essential,true);
});
