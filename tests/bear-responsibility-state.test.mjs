// One read-only record per responsibility: engine, plan, agent, understanding, hand-over, prepared, relief, permissions.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {createCapture} from '../lib/bear/services/capture.ts';
import {maybeAutoSetup} from '../lib/bear/services/auto-setup.ts';
import {detailView} from '../lib/bear/rre/service.ts';
import {grantStanding} from '../lib/bear/engine/standing.ts';
import {responsibilityState} from '../lib/bear/services/responsibility-state.ts';

const USER='40404040-4040-4404-8404-404040404040';const NOW=new Date('2026-11-03T09:00:00+11:00');
const CAMP='Hi parents, Lily’s Year 5 camp is on 18 November. Permission forms are due 10 November. Payment of $180 is due 12 November.';
async function world(){const s=new MemoryBackend().for(USER);await ensureProfile(s);await saveProfile(s,{name:'Sarah',areas:['family'],onboardingComplete:true,people:[{role:'child',name:'Lily'}]});
 const {extraction}=await createCapture(s,null,{method:'text',text:CAMP,referenceYear:2026});const task=(await maybeAutoSetup(s,extraction,NOW)).task;return {s,task};}
const snapshot=async s=>JSON.stringify(await Promise.all(['tasks','profiles','responsibility_events'].map(t=>s.list(t))));

test('a part that has not been made yet is null, and reading never makes it or writes anything',async()=>{
 const {s,task}=await world();await s.update('tasks',task.id,{rre:null});const before=await snapshot(s);
 const v=await responsibilityState(s,task.id,NOW,{});
 assert.equal(v.title,task.title);assert.equal(v.plan,null,'no plan built here');assert.equal(v.agent,null,'no agent started here');assert.equal(v.handover,null);
 assert.ok(v.engine.state);assert.equal(typeof v.relief.achieved,'number');assert.ok(v.relief.level);
 assert.equal(await snapshot(s),before,'read-only');
 assert.equal(await responsibilityState(s,'00000000-0000-4000-8000-000000000000',NOW,{}),null);
});

test('shows the plan, the hand-over answer, what Bear understood and a standing permission side by side',async()=>{
 const {s,task}=await world();await detailView(s,task.id,NOW);   // the plan is made where it always is
 await s.update('tasks',task.id,{sharedOut:{shareId:'sh1',mode:'action',to:'Dan',status:'accepted'},understood:{schema:'lbuit-1',labels:['event'],condition:null,owner:{who:'Dan',kind:'proposed'},unsureDate:false,tentative:false}});
 const prof=(await s.list('profiles',{limit:1}))[0];await s.update('profiles',prof.id,{standingPermissions:grantStanding([],{actionType:'create_calendar_event'},NOW).list});
 const before=await snapshot(s);
 const v=await responsibilityState(s,task.id,NOW,{BEAR_STANDING_PERMISSION:'on'});
 assert.ok(v.plan&&v.plan.status&&v.plan.statusText&&v.plan.way,'plan summarised');
 assert.deepEqual(v.handover,{direction:'out',to:'Dan',mode:'action',answer:'accepted'});
 assert.deepEqual(v.understood.owner,{who:'Dan',kind:'proposed'});
 assert.ok(v.permissions.calendarWithoutAsking?.until,'the standing yes shows');
 assert.equal((await responsibilityState(s,task.id,NOW,{BEAR_STANDING_PERMISSION:'off'})).permissions.calendarWithoutAsking,null,'switched off: none');
 assert.equal(await snapshot(s),before,'still read-only');
});
