// Runtime wiring: staged triage batches with critic flags and one Approve; the indexed mirror (goals, evidence, watches);
// honest evidence badges; the delegation package; watchers on capture.
// These cover Bear taking on responsibilities by itself, which is off unless BEAR_AGENT_AUTO=on (lib/bear/flags.ts).
process.env.BEAR_AGENT_AUTO='on';
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {unload,openTasks} from '../lib/bear/board/service.ts';
import {agentIntake,agentAct,viewOf} from '../lib/bear/agent/service.ts';
import {stageBatch,commitBatch} from '../lib/bear/agent/staged.ts';

const NOW=new Date('2026-11-24T10:00:00+11:00');const later=m=>new Date(NOW.getTime()+m*60000);
async function user(){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});return s;}

test('a staged batch carries the critic’s flags; one Approve commits it and drops what she removed; twice changes nothing',async()=>{
 const s=await user();
 const a=await unload(s,null,{text:'Swim pickup on Tuesday 24 Nov',via:'text'},NOW);const existing=await s.get('tasks',a.added[0].id);
 await s.update('tasks',existing.id,{dueTime:'16:00',location:'Aquatic Centre',estimatedMinutes:30});
 const b=await unload(s,null,{text:'Library return\nBuy goggles',via:'text'},NOW);const [lib,gog]=b.added;
 await s.update('tasks',lib.id,{dueAt:'2026-11-24',dueTime:'16:40',location:'Library',estimatedMinutes:15});
 const st=await stageBatch(s,[{ref:'c1',taskId:lib.id,title:'Library return',dueAt:'2026-11-24',dueTime:'16:40',minutes:15,location:'Library'},{ref:'c2',taskId:gog.id,title:'Buy goggles',dueAt:'2026-11-24'},{ref:'c3',taskId:null,title:'Swim pickup',dueAt:'2026-11-25'}],NOW);
 assert.equal(st.stored,true);assert.equal(st.flags.c1[0].kind,'tight_transit');assert.match(st.flags.c1[0].text,/Only 10 min after “Swim pickup”/);
 assert.equal(st.flags.c3[0].kind,'duplicate','the same pickup a day later is flagged, not written twice');
 const r=await commitBatch(s,st.batchId,{commitKey:'k',drop:[gog.id]});assert.deepEqual([r.committed,r.dropped,r.via],[2,1,'app']);
 assert.equal((await s.get('tasks',gog.id)).status,'dropped');assert.equal((await s.get('tasks',lib.id)).status,'open');
 const again=await commitBatch(s,st.batchId,{commitKey:'k',drop:[]});assert.equal(again.already,true);
});

test('the mirror indexes the goal, its evidence and its watches; the badge never claims more than the evidence',async()=>{
 const s=await user();
 await agentIntake(s,'Gavin is my discipline lead. Probably need to meet before I go on leave on 21 Dec',{via:'text'},NOW);
 const {taskId}=await agentIntake(s,'I cancelled the workload conversation with my discipline lead and need to reschedule this.',{via:'text'},later(1));
 let g=await s.get('goals',taskId);assert.equal(g.workflowKey,'B');assert.equal(g.routeKey,'C');assert.equal(g.status,'open');assert.deepEqual(g.goal.nodes.map(n=>n.id),['send','reply','record']);
 const o=await agentAct(s,taskId,{action:'open',route:'C',transport:'mailto'},{},later(2));
 const sent=await agentAct(s,taskId,{action:'return',handoffId:o.view.handoffs[0].id,outcome:'sent'},{},later(3));
 assert.equal(sent.view.evidence,null,'her word that it sent doesn’t close anything');
 const ev=await s.list('evidence_records',{where:[{column:'goal_id',value:taskId}]});assert.deepEqual(ev.map(e=>[e.nodeId,e.kind]),[['send','user_report']]);
 const w=await s.list('watches');assert.equal(w.length,1);assert.equal(w[0].kind,'await_reply');assert.equal(w[0].latestSafeEscalation,'2026-12-21T00:00:00.000Z');
 await agentIntake(s,'Gavin says Wednesday 16 Dec at 2pm works',{via:'text'},later(60));
 const cal=await agentAct(s,taskId,{action:'open',route:'CAL',transport:'ics'},{},later(61));
 const done=await agentAct(s,taskId,{action:'return',handoffId:cal.view.handoffs.find(h=>h.route==='CAL').id,outcome:'saved'},{},later(62));
 const t=await s.get('tasks',taskId);assert.equal(t.status,'done');assert.equal(viewOf(t).evidence,'reported','done on her word: shown as “You confirmed”, not “Verified”');
 g=await s.get('goals',taskId);assert.equal(g.status,'closed');
 assert.ok(t.agent.guardLog.some(x=>x.action.startsWith('open a prefilled draft')&&x.tier===1),'the guard decided, and its reason is on file');
});

test('a kit item offers a self-contained delegation package for Share Bear',async()=>{
 const s=await user();const r=await agentIntake(s,'For the performance we need the red scrunchie and black shoes at her dad’s by Thursday night.',{via:'text'},NOW);
 const scr=r.routed.groups[0].added[0];const v=(await agentAct(s,scr.id,{action:'locate',where:'need'},{},later(1))).view;
 assert.equal(v.delegation.scope,'Take the red scrunchie to her dad’s by Thursday night');assert.match(v.delegation.acceptanceMeans,/all the way to her dad’s, not just collecting it/);
 assert.ok(v.delegation.fallbackDeadline,'the latest safe moment is included');
});

test('a capture also runs the watchers: an uncertain send is flagged for her to check, never re-sent',async()=>{
 const s=await user();await agentIntake(s,'Gavin is my discipline lead.',{via:'text'},NOW);
 const {taskId}=await agentIntake(s,'I cancelled the workload conversation with my discipline lead and need to reschedule this.',{via:'text'},later(1));
 const o=await agentAct(s,taskId,{action:'open',route:'C',transport:'mailto'},{},later(2));await agentAct(s,taskId,{action:'return',handoffId:o.view.handoffs[0].id,outcome:'unsure'},{},later(3));
 await agentIntake(s,'Swimming has moved to the gym this afternoon.',{via:'text'},later(4));
 const t=await s.get('tasks',taskId);assert.ok(t.agent.watches.some(w=>w.kind==='reconcile_send'&&w.dataAccess===false),'says plainly it can’t see her Sent folder');
 assert.equal(t.agent.handoffs[0].state,'unknown');
});
