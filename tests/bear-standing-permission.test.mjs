// Standing permission: a time-limited, revocable "yes" for one kind of action in the person's own account.
// Off unless switched on; never money, forms, bookings or messages to other people; a "no" to the exact action wins.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {createCapture} from '../lib/bear/services/capture.ts';
import {maybeAutoSetup} from '../lib/bear/services/auto-setup.ts';
import {calendarConfig} from '../lib/bear/calendar/config.ts';
import {authorizeUrl,pkce,newState} from '../lib/bear/calendar/graph.ts';
import {completeConnection,requestCalendarAdd,calendarRequestFor} from '../lib/bear/calendar/service.ts';
import {decideApproval,executeAction,requestApproval} from '../lib/bear/engine/execution.ts';
import {grantStanding,revokeStanding,standingFor,tidy,STANDING_MAX_DAYS} from '../lib/bear/engine/standing.ts';
import {startFakeMicrosoft} from './support/fake-microsoft.mjs';

const KEY=randomBytes(32).toString('base64');const USER='30303030-3030-4303-8303-303030303030';const NOW=new Date('2026-11-03T09:00:00+11:00');
const CAMP='Hi parents, Lily’s Year 5 camp is on 18 November. Permission forms are due 10 November. Payment of $180 is due 12 November.';
const ON={BEAR_STANDING_PERMISSION:'on'};
const envFor=(ms,extra={})=>({BEAR_CALENDAR_ENABLED:'on',BEAR_MS_CLIENT_ID:ms.state.clientId,BEAR_MS_CLIENT_SECRET:ms.state.secret,BEAR_TOKEN_KEY:KEY,BEAR_MS_AUTHORITY:ms.authority,BEAR_GRAPH_BASE_URL:ms.graphBase,BEAR_MS_TENANT:'consumers',...extra});
async function world(extra){const ms=await startFakeMicrosoft();const env=envFor(ms,extra);const cfg=calendarConfig(env);
 const s=new MemoryBackend().for(USER);await ensureProfile(s);await saveProfile(s,{name:'Sarah',areas:['family'],onboardingComplete:true,people:[{role:'child',name:'Lily'}]});
 const {extraction}=await createCapture(s,null,{method:'text',text:CAMP,referenceYear:2026});const task=(await maybeAutoSetup(s,extraction,NOW)).task;
 const {verifier,challenge}=pkce();const state=newState();const redirectUri='http://localhost:3000/api/bear/calendar/callback';const d={cfg,f:fetch,env,now:NOW};
 const res=await fetch(authorizeUrl(cfg,{redirectUri,state,challenge}),{redirect:'manual'});const loc=new URL(res.headers.get('location'));
 await completeConnection(s,d,{code:loc.searchParams.get('code'),redirectUri,verifier});return {ms,s,task,d};}
async function give(s,req){const p=(await s.list('profiles',{limit:1}))[0];const g=grantStanding(p.standingPermissions,req,NOW);assert.ok(g.ok);await s.update('profiles',p.id,{standingPermissions:g.list});return g.permission;}

test('rules: allowed kinds only, 1 to 90 days, same scope replaces, revoke ends it, ended ones fade after 30 days',()=>{
 assert.equal(grantStanding([],{actionType:'make_payment'},NOW).reason,'not_allowed','money is never covered');
 for(const t of ['submit_form','book_appointment','send_message','contact_provider','share_information'])assert.equal(grantStanding([],{actionType:t},NOW).ok,false,t);
 assert.equal(grantStanding([],{actionType:'create_calendar_event',days:STANDING_MAX_DAYS+1},NOW).reason,'bad_days');
 const a=grantStanding([],{actionType:'create_calendar_event',pattern:'school_event',days:30},NOW);assert.ok(a.ok);
 const b=grantStanding(a.list,{actionType:'create_calendar_event',pattern:'school_event',days:60},NOW);assert.equal(b.list.length,1,'same scope replaces');
 assert.equal(standingFor(b.list,'create_calendar_event','school_event',NOW,{}),null,'switched off: covers nothing');
 assert.ok(standingFor(b.list,'create_calendar_event','school_event',NOW,ON));
 assert.equal(standingFor(b.list,'create_calendar_event','bill',NOW,ON),null,'a pattern-scoped yes covers only that pattern');
 assert.equal(standingFor(b.list,'create_calendar_event','school_event',new Date(NOW.getTime()+61*86400000),ON),null,'it ends on its own');
 const r=revokeStanding(b.list,b.permission.id,NOW);assert.ok(r.ok);assert.equal(standingFor(r.list,'create_calendar_event','school_event',NOW,ON),null,'withdrawn');
 assert.equal(revokeStanding(r.list,b.permission.id,NOW).ok,false,'already stopped');
 assert.equal(tidy(r.list,new Date(NOW.getTime()+31*86400000)).length,0,'ended ones are dropped after 30 days');
});

test('switched on with a standing yes: the event is added straight away, recorded as covered by it',async()=>{
 const w=await world(ON);try{await give(w.s,{actionType:'create_calendar_event',days:30});
  const out=await requestCalendarAdd(w.s,w.task.id,w.d);assert.equal(out.status,'done');assert.match(out.message,/without asking/);assert.equal(w.ms.state.createCount,1);
  const log=await w.s.list('responsibility_events',{where:[{column:'responsibility_id',value:w.task.id}]});
  assert.ok(log.some(e=>e.eventType==='approval_granted'&&e.actor==='system'&&typeof e.metadata.standingId==='string'),'the log says why it ran');
  assert.equal((await requestCalendarAdd(w.s,w.task.id,w.d)).status,'already_done','never twice');assert.equal(w.ms.state.createCount,1);
 }finally{await w.ms.close();}
});

test('switched off, or withdrawn, or scoped to another kind: it asks as before',async()=>{
 const off=await world({});try{await give(off.s,{actionType:'create_calendar_event'});
  assert.equal((await requestCalendarAdd(off.s,off.task.id,off.d)).status,'needs_approval');assert.equal(off.ms.state.createCount,0);}finally{await off.ms.close();}
 const w=await world(ON);try{const p=await give(w.s,{actionType:'create_calendar_event'});
  const prof=(await w.s.list('profiles',{limit:1}))[0];await w.s.update('profiles',prof.id,{standingPermissions:revokeStanding(prof.standingPermissions,p.id,NOW).list});
  assert.equal((await requestCalendarAdd(w.s,w.task.id,w.d)).status,'needs_approval');assert.equal(w.ms.state.createCount,0);}finally{await w.ms.close();}
 const x=await world(ON);try{await give(x.s,{actionType:'create_calendar_event',pattern:'bill_due'});
  assert.equal((await requestCalendarAdd(x.s,x.task.id,x.d)).status,'needs_approval');assert.equal(x.ms.state.createCount,0);}finally{await x.ms.close();}
});

test('a "no" to the exact action beats a standing yes; category C is never covered even if handed one',async()=>{
 const w=await world(ON);try{const r=calendarRequestFor(await w.s.get('tasks',w.task.id));
  await requestApproval(w.s,r.request,NOW);await decideApproval(w.s,r.request,'decline',NOW);
  await give(w.s,{actionType:'create_calendar_event'});
  assert.equal((await requestCalendarAdd(w.s,w.task.id,w.d)).status,'needs_approval');assert.equal(w.ms.state.createCount,0,'her no stands');
 }finally{await w.ms.close();}
 const s=new MemoryBackend().for(USER);let called=0;
 const forged={id:'x',actionType:'make_payment',pattern:null,grantedAt:NOW.toISOString(),expiresAt:new Date(NOW.getTime()+86400000).toISOString(),revokedAt:null};
 const out=await executeAction(s,{responsibilityId:'t1',actionType:'make_payment',details:{amount:180}},{env:ON,now:NOW,standing:forged,
  capabilityOf:()=>({actionType:'make_payment',category:'C',available:true,state:'AVAILABLE',integrationRequired:true,requiresUserApproval:true,riskLevel:'high',supportsVerification:true,needs:'pay'}),
  adapter:{perform:async()=>{called++;return {ok:true,reference:'r'};}}});
 assert.equal(out.status,'needs_approval');assert.equal(called,0,'money always needs a yes for the exact payment');
});
