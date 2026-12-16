// The agent, applied: a capture becomes ONE responsibility (the existing task), Bear works out the outcome, uses what she has
// already said and what it is allowed to check, does the work it can, and carries the next step into another app when that
// is where it happens. Afterwards it remembers what is outstanding and who acts next. Plans, workflow ids and routine
// states stay behind the scenes: what she sees is one useful result, one next action, or one genuinely necessary question.
import {flags} from '../flags.ts';
import {createHash} from 'node:crypto';
import {addDays,formatAU,todayISO} from '../domain/dates.ts';
import type {Capture,Profile,Task} from '../domain/types.ts';
import {newId,stamp,type BearStore} from '../store/store.ts';
import {ensureProfile} from '../services/profile.ts';
import {withoutExpired} from '../memory/context.ts';
import {completeSchema,completeTask} from '../services/completion.ts';
import {sortOne} from '../services/sorter.ts';
import {ensureReminder} from '../services/sort-service.ts';
import {createOne,openTasks} from '../board/service.ts';
import {interpret,type PersonFact,type Reading} from './interpret.ts';
import {mailtoHref,mapsHref,ROUTES,type RouteKey,type Transport} from './routes.ts';
import {prepareRoute,type DelegationPackage} from './routeAdapters.ts';
import {canMove,duplicateGuard,evidenceLabel,MAX_QUESTIONS,pendingQuestions,questionsToAsk,type AgentState,type Blocker,type Draft,type Handoff,type HandoffState,type Recipient} from './state.ts';
import type {Mailer,MeetingLookup} from './mail.ts';
import {sync,evidenceBadge} from './sync.ts';
import {mirrorAgent} from './mirror.ts';
import {authorise,guard,type ProposedAction} from './mandateGuard.ts';
import type {Researcher} from '../services/lookup.ts';
import {applyRoute,type Routed} from '../lists/service.ts';
import {listsOf} from '../board/logic.ts';
import {listOp} from './listOps.ts';
import {isListName} from '../lists/router.ts';

export interface AgentDeps{mailer?:Mailer|null;meetings?:MeetingLookup|null;researcher?:Researcher|null}
export interface Intake{say:string;taskId:string|null;action:{label:string;href:string}|null;question:{taskId:string;id:string;text:string}|null;created:boolean;routed?:Routed|null}
const sha=(s:string)=>createHash('sha256').update(s).digest('hex').slice(0,32);
const first=(n:string)=>n.split(/\s+/)[0];
const longDate=(d:string)=>`${Number(d.slice(8,10))} ${formatAU(d,'long').replace(/^\D*\d+\s+/,'').replace(/\s+\d{4}$/,'')}`;   // "21 December"
const ctxOf=async(store:BearStore,now:Date)=>{const profile=withoutExpired(await ensureProfile(store),now);const tz=profile.lifeRhythm.timezone||'Australia/Sydney';return {profile,tz,today:todayISO(tz,now)};};
const blank=(workflow:AgentState['workflow'],intent:AgentState['intent'],outcome:string,endpoint:string,now:Date):AgentState=>({v:1,workflow,intent,outcome,endpoint,milestone:'captured',facts:{},questions:[],unresolved:[],draft:null,handoffs:[],waitingFor:null,nextOwner:'you',slot:null,log:[{at:now.toISOString(),what:'Captured'}]});
const note=(s:AgentState,what:string,now:Date)=>{s.log=[...s.log,{at:now.toISOString(),what}].slice(-40);};
// Every save keeps the goal DAG, the workflow/route keys and the watches in step with what happened.
async function save(store:BearStore,t:Task,s:AgentState,patch:Partial<Task>={}){const at=s.log.at(-1)?.at;const now=at?new Date(at):new Date();
 const saved=await store.update('tasks',t.id,{agent:sync({...t,...patch},s,now),...patch});
 // A date set by the agent gets the same reminder plan as any dated task (once: ensureReminder never adds a second).
 if(patch.dueAt&&!t.dueAt)await ensureReminder(store,saved,now).catch(()=>null);
 await mirrorAgent(store,saved).catch(()=>null);   // indexed copy for watchers and the evidence audit; never blocks her
 return saved;}
// The mandate guard decides; this records the decision with the action so every external effect has its reason on file.
function check(s:AgentState,a:ProposedAction,label:string,tapped:boolean,now:Date){
 const d=guard(a,[],now);const r=authorise(d,tapped);
 s.guardLog=[...(s.guardLog||[]),{at:now.toISOString(),action:label,tier:d.tier,decision:d.decision,approved:r.ok,reasons:d.reasons}].slice(-30);return r;}
const keepCapture=(store:BearStore,text:string,via:'text'|'voice')=>store.insert('captures',stamp<Capture>(store.userId,{method:via,status:'verified',text,documentId:null,extractionId:null,error:null,isDemo:false}));
const taskHref=(id:string,open?:string)=>`/bear/brain/${id}${open?`?open=${open}`:''}`;

// ---------- Memory: what she has told Bear about people and dates ----------
async function remember(store:BearStore,profile:Profile,people:PersonFact[],leaveFrom:string|null,source:'said'|'answer',now:Date){
 const known=[...(profile.knownPeople||[])];
 for(const p of people){const i=known.findIndex(k=>k.role===p.role);const rec={name:p.name,role:p.role,email:i>=0&&known[i].name===p.name?known[i].email:null,source,at:now.toISOString()};if(i>=0)known[i]=rec;else known.push(rec);}
 await store.update('profiles',profile.id,{knownPeople:known.slice(-50),...(leaveFrom?{leaveFrom:{date:leaveFrom,at:now.toISOString()}}:{})});
 return {...profile,knownPeople:known,leaveFrom:leaveFrom?{date:leaveFrom,at:now.toISOString()}:profile.leaveFrom};
}
// Addresses only from places she authorised: her Share Bear people, the cancelled invitation, or one she typed. Never
// made up from a name.
function recipientsFor(profile:Profile,name:string,fromCalendar:Recipient[]):Recipient[]{
 const n=name.toLowerCase();const out:Recipient[]=[];
 for(const k of profile.knownPeople||[])if(k.email&&k.name.toLowerCase()===n)out.push({name:k.name,email:k.email,source:k.source==='calendar'?'calendar':'said'});
 for(const h of profile.household||[])if(h.email&&first(h.name).toLowerCase()===first(n))out.push({name:h.name,email:h.email,source:'household'});
 for(const c of fromCalendar)if(first(c.name).toLowerCase()===first(n)||!c.name)out.push(c);
 return out.filter((r,i)=>out.findIndex(x=>x.email.toLowerCase()===r.email.toLowerCase())===i);
}

// ---------- Reschedule a cancelled meeting ----------
async function advanceReschedule(store:BearStore,t:Task,s:AgentState,profile:Profile,deps:AgentDeps,now:Date):Promise<{say:string;question:Intake['question']}>{
 const role=s.facts.role?.value||'';let who=s.facts.who?.value||'';const topic=s.facts.topic?.value||'meeting';
 if(!who&&role){const k=(profile.knownPeople||[]).find(p=>p.role===role);if(k){who=k.name;s.facts.who={value:k.name,source:'profile',at:now.toISOString(),verified:true};}}
 // The cancelled invitation, when she connected her calendar: it names who it was with and their address.
 let fromCal:Recipient[]=[];
 if(deps.meetings&&!s.facts.invite){const m=await deps.meetings.cancelledMeeting(topic.split(/\s+/),now).catch(()=>'unavailable' as const);
  if(m&&m!=='unavailable'){s.facts.invite={value:m.subject,source:'calendar',at:now.toISOString(),verified:true};fromCal=m.attendees.map(a=>({name:a.name,email:a.email,source:'calendar' as const}));
   if(!who&&fromCal.length===1&&fromCal[0].name){who=fromCal[0].name;s.facts.who={value:who,source:'calendar',at:now.toISOString(),verified:true};}
   if(fromCal.length)s.facts.inviteAttendees={value:JSON.stringify(fromCal),source:'calendar',at:now.toISOString(),verified:true};note(s,`Found the cancelled invitation: ${m.subject}`,now);}
  else note(s,m==='unavailable'?'Couldn’t check the calendar (not connected or not available)':'No cancelled invitation found in the calendar',now);}
 else if(s.facts.inviteAttendees)fromCal=JSON.parse(s.facts.inviteAttendees.value);
 const blockers:Blocker[]=[];if(!who)blockers.push({field:'who',text:role?`Who’s your ${role}?`:`Who is the ${topic} with?`,decisive:true});
 const {ask,unresolved}=questionsToAsk(s,blockers);s.unresolved=unresolved;
 const leave=profile.leaveFrom?.date&&profile.leaveFrom.date>=todayISO(profile.lifeRhythm.timezone||'Australia/Sydney',now)?profile.leaveFrom.date:null;
 if(leave)s.facts.boundary={value:leave,source:'profile',at:now.toISOString(),verified:false};   // a preference, not a confirmed slot
 // Independent preparation goes ahead whatever is missing: the message is drafted now, with or without his name.
 const options=who?recipientsFor(profile,who,fromCal):[];
 const me=first(profile.name||'');
 const body=`Hi${who?` ${first(who)}`:''},\n\nCould we find another time for our ${topic}${leave?` before I go on leave on ${longDate(leave)}`:''}? What time would suit you?\n\nThanks${me?`,\n${me}`:''}`;
 const prev=s.draft;
 if(!prev||!prev.editedByUser)s.draft={version:(prev?.version||0)+1,to:options.length===1?options[0].email:prev?.to&&options.some(o=>o.email===prev.to)?prev.to:'',toOptions:options,
  subject:`Rescheduling our ${topic}`,body,editedByUser:false,threadId:prev?.threadId||null,savedAt:now.toISOString()};
 else s.draft={...prev,toOptions:options,to:prev.to||(options.length===1?options[0].email:'')};
 const title=`Reschedule ${topic} with ${who||(role?`your ${role}`:'them')}`.replace(/^./,c=>c.toUpperCase());
 s.outcome=`A new time for your ${topic}${who?` with ${who}`:''}, agreed and in your calendar${leave?`, ideally before your leave on ${longDate(leave)}`:''}`;
 s.endpoint='Replacement time agreed and recorded';
 const asked=ask.map(b=>({id:newId(),field:b.field,text:b.text,askedAt:now.toISOString(),answer:null,answeredAt:null}));s.questions=[...s.questions,...asked];
 if(!['waiting_person','agreed','recorded','verified'].includes(s.milestone))s.milestone=s.draft?'ready':'prepared';
 await save(store,t,s,{title:title.slice(0,120),kind:'message'});
 const q=asked[0]?{taskId:t.id,id:asked[0].id,text:asked.map(a=>a.text).join(' ')}:null;
 const say=q?`I’ve started a message to reschedule your ${topic}. ${q.text}`
  :`I’ve drafted a message to ${who?first(who):'them'} to find another time${leave?` before your leave on ${longDate(leave)}`:''}.${s.draft?.to?'':who?` I don’t have ${first(who)}’s address, so you’ll pick it when you send.`:''}`;
 return {say,question:q};
}
async function newResponsibility(store:BearStore,title:string,text:string,captureId:string,today:string,now:Date){
 const s=sortOne(text,today);return createOne(store,{...s,title,original:text,deadline:null,time:null},captureId,today,-1,null,now);
}

// ---------- Intake: the start of every text capture path ----------
export async function agentIntake(store:BearStore,text:string,opts:{via:'text'|'voice';deps?:AgentDeps},now=new Date()):Promise<Intake|null>{
 const deps=opts.deps||{};const {profile,today}=await ctxOf(store,now);
 const open=(await openTasks(store)).filter(t=>t.agent);
 // An answer to the question Bear asked: kept, and the work resumes by itself. Never "shall I go ahead?" afterwards.
 const waiting=open.flatMap(t=>pendingQuestions(t.agent!).map(q=>({t,q}))).filter(x=>Date.parse(x.q.askedAt)>now.getTime()-3*864e5).sort((a,b)=>b.q.askedAt.localeCompare(a.q.askedAt))[0];
 // A list said by name ("Appointments to reschedule", "Launch checklist: …") is a list: the list router has it, not the agent.
 const head=/^([^:\n]{2,80}):/.exec(text.trim())?.[1]||text.trim().replace(/[.!]+$/,'');
 if(isListName(head))return null;
 const reading=interpret(text,today,{openReschedules:open.filter(t=>t.agent!.workflow==='reschedule'&&!['recorded','verified'].includes(t.agent!.milestone)).map(t=>({id:t.id,who:t.agent!.facts.who?.value||''}))});
 if(waiting&&text.split(/\s+/).length<=14&&(!reading||reading.kind==='facts'))return answerQuestion(store,waiting.t.id,waiting.q.id,text,deps,now);
 if(!reading){
  // Updates that depend on what's already on her lists (ticked off, corrected, asked about, a constraint for the last thing).
  const op=await listOp(store,text,today,now);
  return op?{say:op.say,taskId:op.taskId||null,action:null,question:null,created:false,routed:op.routed||null}:null;
 }
 // Bear taking on a responsibility by itself (rescheduling a meeting, writing to the school) only when switched on
 // (flags.agentAuto): otherwise Drop Bear saves it as a job like any other and Bear does that work when she asks on the job.
 // Facts, kits, agendas and notices kept as records still work as always.
 if((reading.kind==='reschedule'||reading.kind==='opt_out')&&!flags.agentAuto())return null;
 const cap=await keepCapture(store,text,opts.via);
 const out=await applyReading(store,reading,text,cap.id,profile,today,deps,now);
 if(flags.agentAuto())try{const {runWatchers}=await import('./backgroundWatcher.ts');await runWatchers(store,now,{mailer:deps.mailer});}catch{/* the next open runs them */}
 return out;
}
async function applyReading(store:BearStore,r:Reading,text:string,captureId:string,profile:Profile,today:string,deps:AgentDeps,now:Date):Promise<Intake>{
 const open=(await openTasks(store)).filter(t=>t.agent);
 switch(r.kind){
  case 'facts':{
   const p=await remember(store,profile,r.people,r.leaveFrom,'said',now);
   // Facts can unblock a responsibility already waiting on them.
   for(const t of open.filter(x=>x.agent!.workflow==='reschedule'&&!x.agent!.facts.who&&r.people.some(pp=>pp.role===x.agent!.facts.role?.value))){const out=await advanceReschedule(store,t,t.agent!,p,deps,now);return {say:out.say,taskId:t.id,action:{label:'Review & send',href:taskHref(t.id,'compose')},question:out.question,created:false};}
   const bits=[...r.people.map(x=>`${x.name} is your ${x.role}`),...(r.leaveFrom?[`you go on leave on ${longDate(r.leaveFrom)}`]:[])];
   return {say:`Got it: ${bits.join(', and ')}. I’ll use that when it’s needed.`,taskId:null,action:null,question:null,created:false};
  }
  case 'reschedule':{
   const p=r.people.length||r.leaveFrom?await remember(store,profile,r.people,r.leaveFrom,'said',now):profile;
   // One responsibility: saying it twice updates the one already open.
   const same=open.find(t=>t.agent!.workflow==='reschedule'&&t.agent!.facts.topic?.value===r.topic&&!['recorded','verified'].includes(t.agent!.milestone));
   const t=same||await newResponsibility(store,`Reschedule ${r.topic}`,text,captureId,today,now);
   const s:AgentState=same?.agent||blank('reschedule','arrange','','',now);
   s.facts.topic={value:r.topic,source:'said',at:now.toISOString(),verified:true};
   if(r.whoIsRole)s.facts.role={value:r.who.toLowerCase(),source:'said',at:now.toISOString(),verified:true};else if(r.who)s.facts.who={value:r.who,source:'said',at:now.toISOString(),verified:true};
   const out=await advanceReschedule(store,t,s,p,deps,now);
   return {say:out.say,taskId:t.id,action:out.question?null:{label:'Review & send',href:taskHref(t.id,'compose')},question:out.question,created:!same};
  }
  case 'slot':{
   const cand=open.filter(t=>t.agent!.workflow==='reschedule'&&!['recorded','verified'].includes(t.agent!.milestone));
   const t=cand.find(x=>x.agent!.facts.who&&new RegExp(`\\b${first(x.agent!.facts.who.value)}\\b`,'i').test(text))||cand[0];
   const s=t.agent!;
   if(r.weekdayClash){const {ask}=questionsToAsk(s,[{field:'slot_date',text:`${formatAU(r.date,'short')} is a ${formatAU(r.date,'weekday')}. Is it ${formatAU(r.date,'weekday')} ${formatAU(r.date,'short')}, or a different day?`,decisive:true}]);
    if(ask[0]){const q={id:newId(),field:'slot_date',text:ask[0].text,askedAt:now.toISOString(),answer:null,answeredAt:null};s.questions=[...s.questions,q];s.facts.slot_pending={value:JSON.stringify({date:r.date,time:r.time,text:r.text}),source:'said',at:now.toISOString(),verified:false};await save(store,t,s);
     return {say:q.text,taskId:t.id,action:null,question:{taskId:t.id,id:q.id,text:q.text},created:false};}
    s.unresolved=[...new Set([...s.unresolved,'which day'])];}
   s.slot={date:r.date,time:r.time,text:r.text,source:'said'};s.milestone='agreed';s.waitingFor=null;s.nextOwner='you';
   note(s,`Agreed: ${formatAU(r.date,'weekday')} ${formatAU(r.date,'short')}${r.time?` at ${r.time}`:''}`,now);await save(store,t,s,{dueAt:r.date,dueTime:r.time});
   return {say:`${formatAU(r.date,'weekday')} ${formatAU(r.date,'short')}${r.time?` at ${r.time}`:''} it is. Add it to your calendar and this one’s done.`,taskId:t.id,action:{label:'Review calendar change',href:taskHref(t.id,'calendar')},question:null,created:false};
  }
  case 'kit':case 'agenda':{
   // The collection itself goes through Bear's list routing (same feedback card, same Undo); each member then carries
   // its own agent state: the kit's destination and deadline, or the agenda's privacy.
   const lists=listsOf(profile);const kit=r.kind==='kit';
   const title=kit?(r.event?`${r.event.replace(/^./,c=>c.toUpperCase())} kit`:`Things for ${r.destination}`):`Questions for my ${r.who}`;
   const existing=lists.find(l=>l.title.toLowerCase()===title.toLowerCase());
   const due=kit?r.by:r.when;
   const routed=await applyRoute(store,{kind:'route',loose:[],groups:[{action:existing?'append':'create',listId:existing?.id||null,title,icon:kit?'🎒':'🩺',members:r.items.map(i=>({title:kit?i.replace(/^./,c=>c.toUpperCase()):i.replace(/^./,c=>c.toUpperCase()),due,call:false})),explicit:false,why:kit?'kit':'agenda'}]},
    {captureId,today,now,create:(x,listId,rank)=>createOne(store,x,captureId,today,rank,listId,now)});
   const g=routed.groups[0];
   for(const m of g.added){const t=await store.get('tasks',m.id);if(!t||t.agent)continue;
    const st=kit?blank('kit_item','obtain',`${m.title} at ${r.destination} by ${r.byText}`,`${m.title} confirmed at ${r.destination} in time`,now)
     :blank('agenda','prepare',`Ready to ask your ${r.who} about ${m.title.toLowerCase()}`,'Agenda saved privately; an answer only when one is recorded',now);
    if(kit){st.facts.destination={value:r.destination,source:'said',at:now.toISOString(),verified:true};st.facts.by={value:r.byText,source:'said',at:now.toISOString(),verified:true};st.facts.item={value:m.title,source:'said',at:now.toISOString(),verified:true};st.milestone='captured';}
    else{st.facts.audience={value:'private',source:'said',at:now.toISOString(),verified:true};st.milestone='verified';note(st,'Saved privately',now);}
    await save(store,t,st);}
   const n=g.added.length;
   const say=kit?`I’ve made ${g.title}: ${r.items.join(' and ')}, at ${r.destination} by ${r.byText}. Tell me which ones are already there and I’ll look into the rest.`
    :`${n?`Saved ${n===1?'that':'those'} for your ${r.who}`:'Already on your list'}, privately, in your own words. Nothing is shared unless you choose to.`;
   return {say,taskId:g.added[0]?.id||null,action:g.listId?{label:`Open ${g.title}`,href:`/bear/brain?open=${encodeURIComponent(g.listId)}`}:null,question:null,created:n>0,routed};
  }
  case 'opt_out':{
   // Her choice is the authority; the school notice isn't. Bear drafts to the teacher it names; sending is her tap.
   const t=await newResponsibility(store,`Opt ${r.child} out of ${r.what}`,text,captureId,today,now);
   const s=blank('opt_out','transfer',`${r.teacher||'The school'} knows ${r.child} won’t take part in ${r.what}`,'Notification sent; the school’s acknowledgement is separate',now);
   s.facts.who={value:r.teacher||'the teacher',source:'said',at:now.toISOString(),verified:!!r.teacher};s.facts.topic={value:r.what,source:'said',at:now.toISOString(),verified:true};
   const me=first(profile.name||'');
   s.draft={version:1,to:r.email||'',toOptions:r.email&&r.teacher?[{name:r.teacher,email:r.email,source:'said'}]:[],subject:`${r.child}: ${r.what}`,body:`Hi ${r.teacher||'there'},\n\nPlease note that ${r.child} won’t be taking part in ${r.what}.\n\nThanks${me?`,\n${me}`:''}`,editedByUser:false,threadId:null,savedAt:now.toISOString()};
   s.milestone='ready';await save(store,t,s,{kind:'message'});
   return {say:`I’ve drafted a note to ${r.teacher||'the school'} saying ${r.child} won’t take part. Check it and send it when you’re ready.`,taskId:t.id,action:{label:'Review & send',href:taskHref(t.id,'compose')},question:null,created:true};
  }
  case 'no_action':return {say:r.past?`No action needed. ${r.reason} I’ve kept the notice as a record.`:`No action needed. ${r.reason} I’ve kept the notice in case you change your mind.`,taskId:null,action:null,question:null,created:false};
  case 'venue_change':{
   // Surface the change straight away; the calendar edit waits until the date is verified.
   const times=r.finishes.map(f=>`${f.group} finishes ${f.time}`).join(', ');
   const said=`${r.activity.replace(/^./,c=>c.toUpperCase())} pickup has moved to the ${r.venue}${times?`. ${times}`:''}.`;
   const t=await newResponsibility(store,`${r.activity.replace(/^./,c=>c.toUpperCase())} pickup at the ${r.venue}`,text,captureId,today,now);
   const s=blank('notice_change','interpret',`Pick up from the ${r.venue}${times?` (${times})`:''}`,'The right pickup in your calendar: date, venue and time',now);
   s.facts.venue={value:r.venue,source:'notice',at:now.toISOString(),verified:true};s.facts.finishes={value:JSON.stringify(r.finishes),source:'notice',at:now.toISOString(),verified:true};
   if(r.dateStated)s.facts.date={value:r.dateStated,source:'notice',at:now.toISOString(),verified:true};
   const {ask}=questionsToAsk(s,r.dateStated?[]:[{field:'date',text:`Is that for today, ${formatAU(today,'weekday')} ${formatAU(today,'short')}?`,decisive:true}]);
   const q=ask.map(b=>({id:newId(),field:b.field,text:b.text,askedAt:now.toISOString(),answer:null,answeredAt:null}));s.questions=q;
   s.milestone=r.dateStated?'ready':'blocked';s.unresolved=r.dateStated?[]:['date'];note(s,'Calendar change held until the date is checked',now);
   await save(store,t,s,{dueAt:r.dateStated||null,location:r.venue});
   return {say:q[0]?`${said} ${q[0].text} I’ll hold the calendar change until then.`:said,taskId:t.id,action:r.dateStated?{label:'Review calendar change',href:taskHref(t.id,'calendar')}:null,question:q[0]?{taskId:t.id,id:q[0].id,text:q[0].text}:null,created:true};
  }
 }
}

// ---------- Answers ----------
export async function answerQuestion(store:BearStore,taskId:string,questionId:string,answer:string,deps:AgentDeps,now=new Date()):Promise<Intake>{
 const t=await store.get('tasks',taskId);if(!t?.agent)throw new Error('not_found');const s=t.agent;const q=s.questions.find(x=>x.id===questionId);if(!q)throw new Error('not_found');
 const {profile,today}=await ctxOf(store,now);const a=answer.trim();
 q.answer=a;q.answeredAt=now.toISOString();
 if(q.field==='who'){const name=(/\b([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\b/.exec(a)?.[1])||a.replace(/^(?:it'?s|its|that'?s)\s+/i,'').split(/[\s,.]/)[0];
  s.facts.who={value:name.charAt(0).toUpperCase()+name.slice(1),source:'answer',at:now.toISOString(),verified:true};
  const role=s.facts.role?.value;const p=role?await remember(store,profile,[{name:s.facts.who.value,role}],null,'answer',now):profile;
  const out=await advanceReschedule(store,t,s,p,deps,now);return {say:out.say,taskId:t.id,action:out.question?null:{label:'Review & send',href:taskHref(t.id,'compose')},question:out.question,created:false};}
 if(q.field==='date'&&s.workflow==='notice_change'){
  const yes=/^(y|yes|yep|yeah|correct|today|that'?s right)\b/i.test(a);const d=yes?today:(sortOne(a,today).deadline);
  if(d){s.facts.date={value:d,source:'answer',at:now.toISOString(),verified:true};s.unresolved=s.unresolved.filter(f=>f!=='date');s.milestone='ready';note(s,`Date checked: ${d}`,now);await save(store,t,s,{dueAt:d});
   return {say:`Thanks. The change is ready for your calendar: just ${formatAU(d,'weekday')}’s pickup, not the whole series.`,taskId:t.id,action:{label:'Review calendar change',href:taskHref(t.id,'calendar')},question:null,created:false};}
  s.unresolved=[...new Set([...s.unresolved,'date'])];await save(store,t,s);
  return {say:'No problem. I’ve kept the gym change, and I won’t touch your calendar until the date is clear.',taskId:t.id,action:null,question:null,created:false};
 }
 if(q.field==='slot_date'&&s.facts.slot_pending){const pend=JSON.parse(s.facts.slot_pending.value) as {date:string;time:string|null;text:string};
  const yes=/^(y|yes|yep|yeah|correct|that'?s right|the \d+)/i.test(a);const d=yes?pend.date:(sortOne(a,today).deadline);
  if(d){s.slot={date:d,time:pend.time,text:pend.text,source:'answer'};s.milestone='agreed';s.waitingFor=null;s.nextOwner='you';delete s.facts.slot_pending;note(s,`Agreed: ${d}${pend.time?` at ${pend.time}`:''}`,now);await save(store,t,s,{dueAt:d,dueTime:pend.time});
   return {say:`${formatAU(d,'weekday')} ${formatAU(d,'short')}${pend.time?` at ${pend.time}`:''} it is. Add it to your calendar and this one’s done.`,taskId:t.id,action:{label:'Review calendar change',href:taskHref(t.id,'calendar')},question:null,created:false};}}
 s.facts[q.field]={value:a,source:'answer',at:now.toISOString(),verified:true};await save(store,t,s);
 return {say:'Thanks, got it.',taskId:t.id,action:null,question:null,created:false};
}

// ---------- The task page: one next action and what the evidence shows ----------
export interface AgentView{delegation:DelegationPackage|null;evidence:'verified'|'reported'|'awaiting'|null;listId:string|null;workflow:AgentState['workflow'];outcome:string;milestone:AgentState['milestone'];status:string;who:string|null;
 next:{label:string;open:'compose'|'calendar'|'reconcile'|'return'|'directions'|'locate'|'basket'|'received'|'arrived'|'share'|'payment'|null}|null;
 basket:{answer:string|null;links:{title:string;url:string}[];checked:boolean}|null;payment:{biller:string;amount:string|null;reference:string|null;due:string|null}|null;draft:Draft|null;question:{id:string;text:string}|null;unresolved:string[];
 questionsLeft:number;handoffs:{id:string;route:RouteKey;transport:Transport;state:HandoffState;label:string;at:string;account:string|null}[];
 slot:AgentState['slot'];hold:{title:string;start:string;end:string|null;all_day:boolean;location:string|null}|null;accounts:{outlookMail:boolean};directions:string|null;log:AgentState['log']}
export function viewOf(t:Task,accounts:{outlookMail:boolean}={outlookMail:false}):AgentView|null{
 const s=t.agent;if(!s)return null;const who=s.facts.who?.value||null;const c=s.handoffs.filter(h=>h.route==='C');const lastC=c[c.length-1];
 const q=pendingQuestions(s)[0]||null;
 let status='';let next:AgentView['next']=null;
 if(s.workflow==='reschedule'||s.workflow==='opt_out'){
  if(s.workflow==='opt_out'&&(lastC?.state==='provider_confirmed'||lastC?.state==='user_reported')){status=`Sent to ${who||'the school'}${lastC.state==='user_reported'?' (you said so)':''} · their acknowledgement is separate`;next=null;}
  else if(s.milestone==='recorded'||s.milestone==='verified')status='Done: the new time is agreed and in your calendar';
  else if(s.slot){status=`Agreed: ${formatAU(s.slot.date,'weekday')} ${formatAU(s.slot.date,'short')}${s.slot.time?` at ${s.slot.time}`:''}`;next={label:'Review calendar change',open:'calendar'};}
  else if(lastC?.state==='provider_confirmed'){status=`Waiting for ${who?first(who):'a reply'} · sent, confirmed by ${lastC.account||'your mail'}`;next=null;}
  else if(lastC?.state==='user_reported'){status=`Waiting for ${who?first(who):'a reply'} · you said it’s sent`;next=null;}
  else if(lastC?.state==='unknown'){status='Not sure it sent yet';next={label:'Did it send?',open:'reconcile'};}
  else if(lastC?.state==='opened'){status='Opened in your mail app';next={label:'Did it send?',open:'return'};}
  else if(q){status='One question first';next=null;}
  else{status='Message ready for you to check';next={label:'Review & send',open:'compose'};}
 }else if(s.workflow==='notice_change'){
  const cal=s.handoffs.filter(h=>h.route==='CAL').pop();
  if(cal&&['user_reported','provider_confirmed'].includes(cal.state)){status='In your calendar';next=s.facts.venue?{label:'Open directions',open:'directions'}:null;}
  else if(s.facts.date){status='Calendar change ready';next={label:'Review calendar change',open:'calendar'};}
  else{status='Change noted · calendar edit on hold until the date is checked';next=null;}
 }else if(s.workflow==='kit_item'){
  const dest=s.facts.destination?.value||'where it’s needed';const sh=s.handoffs.filter(h=>h.route==='S').pop();
  if(s.milestone==='at_destination'){status=`At ${dest}`;next=null;}
  else if(s.milestone==='received'){status=`Got it · still needs to get to ${dest}`;next={label:`It’s at ${dest}`,open:'arrived'};}
  else if(s.milestone==='ordered'){status='Ordered · not received yet';next={label:'It’s arrived',open:'received'};}
  else if(sh?.state==='opened'){status='Basket opened · not ordered yet';next={label:'Did you order it?',open:'return'};}
  else if(s.milestone==='prepared'){status='Ready to get';next={label:'Review basket',open:'basket'};}
  else{status=`Is it already at ${dest}?`;next={label:'Already there',open:'locate'};}
 }else if(s.workflow==='agenda'){status='Saved privately';next={label:'Share questions',open:'share'};}
 else if(s.workflow==='payment'){
  const y=s.handoffs.filter(h=>h.route==='Y').pop();
  if(y?.state==='user_reported'){status=`You said it’s paid${y.externalRef?` (reference ${y.externalRef})`:''} · Bear hasn’t seen your bank`;next=null;}
  else if(y?.state==='unknown'){status='Not sure it went through · check your bank before paying again';next={label:'Did it go through?',open:'reconcile'};}
  else if(y?.state==='opened'){status='Payment opened · not confirmed';next={label:'Did it go through?',open:'return'};}
  else{status='Ready to pay';next={label:'Review payment',open:'payment'};}
 }else status=s.milestone;
 const venue=s.facts.venue?.value||null;
 const hold=s.workflow==='reschedule'&&s.slot?{title:t.title.replace(/^Reschedule\s+/i,'').replace(/^./,ch=>ch.toUpperCase()),start:s.slot.time?`${s.slot.date}T${s.slot.time}`:s.slot.date,end:null,all_day:!s.slot.time,location:null}
  :s.workflow==='notice_change'&&s.facts.date?{title:t.title,start:(()=>{const f=JSON.parse(s.facts.finishes?.value||'[]') as {time:string}[];return f[0]?`${s.facts.date!.value}T${f[0].time}`:s.facts.date!.value;})(),end:null,all_day:!JSON.parse(s.facts.finishes?.value||'[]').length,location:venue}:null;
 const research=s.facts.research?JSON.parse(s.facts.research.value) as {answer:string;sources:{title:string;url:string}[]}:null;
 const item=s.facts.item?.value||t.title;
 const basket=s.workflow==='kit_item'?{answer:research?.answer||null,checked:!!research,links:research?.sources?.length?research.sources:[{title:`Search shops for “${item}”`,url:`https://www.google.com/search?tbm=shop&q=${encodeURIComponent(item+' Australia')}`}]}:null;
 const payment=s.workflow==='payment'?{biller:s.facts.biller?.value||t.title,amount:s.facts.amount?.value||null,reference:s.facts.reference?.value||null,due:t.dueAt||null}:null;
 const there=s.goal?.nodes.find(n=>n.id.endsWith('-there'));
 const delegation=s.workflow==='kit_item'&&s.milestone!=='at_destination'?prepareRoute('D',{taskId:t.id,recipient:null,scope:`Take the ${item.toLowerCase()} to ${s.facts.destination?.value} by ${s.facts.by?.value||'the day it’s needed'}`,
  checklist:[research?.answer?`Where to get it: ${research.answer}`:s.milestone==='received'||s.milestone==='ordered'?'It’s with me: collect it from home':'Check with me where it is first'],portalUrl:research?.sources?.[0]?.url||null,
  fallbackDeadline:there?.latestSafeEscalation||null,acceptanceMeans:`Saying yes means taking it all the way to ${s.facts.destination?.value}, not just collecting it.`}).delegationPackage||null:null;
 return {delegation,evidence:evidenceBadge(s),listId:t.listId??null,basket,payment,workflow:s.workflow,outcome:s.outcome,milestone:s.milestone,status,who,next,draft:s.draft,question:q?{id:q.id,text:q.text}:null,unresolved:s.unresolved,questionsLeft:Math.max(0,MAX_QUESTIONS-s.questions.length),
  handoffs:s.handoffs.map(h=>({id:h.id,route:h.route,transport:h.transport,state:h.state,label:evidenceLabel[h.state],at:h.updatedAt,account:h.account})),slot:s.slot,hold,accounts,directions:venue?mapsHref(venue):null,log:s.log};
}

// A bill gets the payment contract the first time its page is opened: the payee, amount and reference Bear read, the
// trusted payment flow, and the rule that only her report (or a matched transaction) says it's paid.
export async function ensureAgent(store:BearStore,t:Task,now=new Date()):Promise<Task>{
 if(t.agent||t.status!=='open')return t;
 const bill=(await store.list('bills',{where:[{column:'task_id',value:t.id}],limit:1}))[0];
 if(!bill&&t.rre?.kind!=='bill')return t;
 const s=blank('payment','arrange',`${t.title}: paid, with a receipt matched to the bill`,'Settlement evidence matched to the bill; scheduled is not paid',now);
 if(bill){s.facts.biller={value:bill.biller,source:'notice',at:now.toISOString(),verified:true};
  if(bill.amountCents)s.facts.amount={value:`$${(bill.amountCents/100).toFixed(2)}`,source:'notice',at:now.toISOString(),verified:true};}
 s.milestone='ready';return save(store,t,s);
}

// ---------- Actions from the task page ----------
export type AgentAction=
 |{action:'save_draft';to:string;subject:string;body:string}
 |{action:'open';route:RouteKey;transport:Transport}
 |{action:'send'}
 |{action:'return';handoffId:string;outcome:'sent'|'not_sent'|'unsure'|'saved'|'paid'|'ordered'|'received'|'arrived';reference?:string|null}
 |{action:'answer';questionId:string;answer:string}
 |{action:'locate';where:'there'|'need'}
 |{action:'share';taskIds:string[]};
function draftKey(t:Task,d:Draft){return sha(`${t.id}|C|${d.to.toLowerCase()}|${d.subject}|${d.body}`);}
function move(h:Handoff,to:HandoffState,now:Date,why?:string){if(!canMove(h.state,to))throw new Error(`bad_transition:${h.state}->${to}`);h.state=to;h.updatedAt=now.toISOString();h.history=[...h.history,{state:to,at:h.updatedAt,...(why?{note:why}:{})}];}
export async function agentAct(store:BearStore,taskId:string,a:AgentAction,deps:AgentDeps,now=new Date()):Promise<{view:AgentView|null;href?:string;message?:string;blocked?:'already_done'|'reconcile_first'|'no_recipient'}>{
 const t=await store.get('tasks',taskId);if(!t?.agent)throw new Error('not_found');const s=t.agent;const accounts={outlookMail:!!deps.mailer};
 const out=async(extra:Omit<Awaited<ReturnType<typeof agentAct>>,'view'>={},patch:Partial<Task>={})=>{const saved=await save(store,t,s,patch);return {view:viewOf(saved,accounts),...extra};};
 if(a.action==='answer'){await answerQuestion(store,taskId,a.questionId,a.answer,deps,now);const fresh=await store.get('tasks',taskId);return {view:viewOf(fresh!,accounts)};}
 if(a.action==='locate'){
  if(a.where==='there'){s.milestone='at_destination';s.nextOwner='nobody';note(s,`You said it’s already at ${s.facts.destination?.value||'the right place'}`,now);return out({message:'Good: that one’s sorted.'});}
  // Getting it is now the job: research the exact item where a public fact could change what she does next.
  s.intent='obtain';s.milestone='prepared';const item=s.facts.item?.value||t.title;
  if(deps.researcher){
   // Only the item goes into the search, never her name, her child, the house or the address.
   const q=`Where can I buy a ${item.toLowerCase()} in Australia with in-store pickup or delivery by ${s.facts.by?.value||'this week'}? Give the exact product, total price and whether it can be picked up today or tomorrow.`.replace(/\b(?:her|his|my)\s+\w+[’']?s\b/gi,'');
   try{const r=await deps.researcher(q,todayISO('Australia/Sydney',now));
    if(r.finding){s.facts.research={value:JSON.stringify({answer:r.finding.answer,sources:r.finding.sources.slice(0,3)}),source:'research',at:now.toISOString(),verified:false};note(s,'Looked it up (not checked live: stock and prices change)',now);}
    else note(s,'Looked it up; nothing clear came back',now);}
   catch{note(s,'Couldn’t look it up just now',now);}
  }else note(s,'Web lookup isn’t on, so Bear prepared a search instead',now);
  return out();
 }
 if(a.action==='share'){
  // Only the questions she picked, from her own private list, go into the export. Dismissing it changes nothing.
  const picked=(await Promise.all(a.taskIds.map(id=>store.get('tasks',id)))).filter((x):x is Task=>!!x&&x.listId===t.listId&&x.agent?.workflow==='agenda');
  const allowed=check(s,{workflowKey:'Q',routeKey:'Q',effect:'share',riskTier:'Heightened',audience:'external',privateMaterial:true,promotedByUser:picked.length>0,provenance:'user'},`share ${picked.length} chosen question(s)`,picked.length>0,now);
  if(!allowed.ok)return out({message:'Pick which questions to share first. The rest stay private.'});
  const body=picked.map(x=>`• ${x.title}`).join('\n');
  const h:Handoff={id:newId(),route:'Q',transport:'share',account:null,draftVersion:null,effect:`Share ${picked.length} question${picked.length===1?'':'s'}`,expected:ROUTES.Q.evidence,state:'prepared',key:sha(`${t.id}|Q|${body}`),externalRef:null,createdAt:now.toISOString(),updatedAt:now.toISOString(),history:[{state:'prepared',at:now.toISOString()}]};
  move(h,'opened',now);s.handoffs=[...s.handoffs,h];note(s,`Shared ${picked.length} selected question${picked.length===1?'':'s'}`,now);
  return out({href:`share:${body}`,message:body});
 }
 if(a.action==='save_draft'){
  // Her edits are kept exactly; Bear never rewrites a draft she has touched.
  const d=s.draft;const changed=!d||d.to!==a.to||d.subject!==a.subject||d.body!==a.body;
  s.draft={version:(d?.version||0)+(changed?1:0),to:a.to.trim(),toOptions:d?.toOptions||[],subject:a.subject,body:a.body,editedByUser:(d?.editedByUser||false)||changed,threadId:d?.threadId||null,savedAt:now.toISOString()};
  const live=s.handoffs.filter(h=>h.route==='C'&&h.state==='opened').pop();if(live&&changed)move(live,'draft_saved',now,'Edited after opening');
  return out();
 }
 if(a.action==='send'||a.action==='open'&&a.route==='C'){
  const d=s.draft;if(!d)throw new Error('no_draft');
  const g=duplicateGuard(s,'C');if(!g.ok)return out({blocked:g.reason,message:g.reason==='already_done'?'This message has already gone. Bear won’t send it twice.':'Check first whether the last one went: Bear won’t send it twice.'});
  const transport:Transport=a.action==='send'?'graph_mail':a.transport;
  if(transport==='graph_mail'&&!deps.mailer)return out({message:'Outlook mail isn’t connected, so this opens in your mail app instead.'});
  if(transport==='graph_mail'&&!d.to.includes('@'))return out({blocked:'no_recipient',message:'Choose who it goes to first.'});
  // Persist before opening anything: the handoff, its draft version, intended effect, account and expected evidence.
  const key=draftKey(t,d);let h=s.handoffs.find(x=>x.key===key&&x.route==='C'&&!['user_cancelled','failed'].includes(x.state));
  if(!h){h={id:newId(),route:'C',transport,account:transport==='graph_mail'?deps.mailer!.account:'Your mail app',draftVersion:d.version,effect:`Email ${d.to||'(recipient to choose)'}: ${d.subject}`,
   expected:ROUTES.C.evidence,state:'prepared',key,externalRef:null,createdAt:now.toISOString(),updatedAt:now.toISOString(),history:[{state:'prepared',at:now.toISOString()}]};s.handoffs=[...s.handoffs,h];}
  if(transport==='mailto'){check(s,{workflowKey:'C',routeKey:'C',effect:'prepare',riskTier:s.riskTier||'Moderate',audience:'private',provenance:'user'},'open a prefilled draft in your mail app',true,now);if(h.state==='prepared'||h.state==='draft_saved')move(h,'opened',now);note(s,'Opened in your mail app',now);return out({href:mailtoHref(d)});}
  const household=(await ensureProfile(store)).household||[];const inHouse=household.some(x=>x.email&&x.email.toLowerCase()===d.to.toLowerCase());
  const ok=check(s,{workflowKey:'C',routeKey:'C',effect:'external_message',riskTier:s.riskTier||'Moderate',audience:inHouse?'household':'external',recipient:{name:s.facts.who?.value||d.to,household:inHouse},provenance:'user'},`send email to ${d.to}`,true,now);
  if(!ok.ok)return out({message:'That needs your OK first.'});
  await save(store,t,s);   // written before the provider is called, so a crash mid-send is reconciled, never repeated blind
  const r=await deps.mailer!.send({to:d.to,subject:d.subject,body:d.body,threadId:d.threadId},key);
  if(r.state==='provider_confirmed'){move(h,'provider_confirmed',now);h.externalRef=r.ref;s.milestone='waiting_person';s.waitingFor=s.facts.who?.value||'a reply';s.nextOwner=s.waitingFor;note(s,`Sent from ${h.account}; Outlook confirmed it`,now);
   return out({message:`Sent. Now waiting for ${s.facts.who?first(s.facts.who.value):'a reply'}.`},{readiness:'waiting'});}
  if(r.state==='unknown'){move(h,'unknown',now,'No confirmation from Outlook');note(s,'Send not confirmed yet',now);return out({message:'Outlook didn’t confirm it yet. Bear will check Sent Items before trying again.'});}
  move(h,'failed',now,r.error);return out({message:r.error==='no_recipient'?'Choose who it goes to first.':'That didn’t send. Your draft is kept.'});
 }
 if(a.action==='open'){
  if(a.route==='Y')check(s,{workflowKey:'Y',routeKey:'Y',effect:'payment',riskTier:'Heightened',audience:'external',provenance:'user'},'open your bank to pay',true,now);
  const g=duplicateGuard(s,a.route);if(!g.ok&&a.route!=='MAP')return out({blocked:g.reason,message:a.route==='Y'?'Check your bank first: did the last payment go through? Bear won’t start a second one until you say.':g.reason==='already_done'?'That’s already done.':'Check the last attempt first.'});
  const h:Handoff={id:newId(),route:a.route,transport:a.transport,account:null,draftVersion:null,effect:ROUTES[a.route].button,expected:ROUTES[a.route].evidence,state:'prepared',key:sha(`${t.id}|${a.route}|${now.toISOString()}`),externalRef:null,createdAt:now.toISOString(),updatedAt:now.toISOString(),history:[{state:'prepared',at:now.toISOString()}]};
  move(h,'opened',now);s.handoffs=[...s.handoffs,h];note(s,`Opened: ${ROUTES[a.route].button}`,now);return out({message:a.route==='CAL'?'Save it in your calendar, then come back and tell Bear.':undefined});
 }
 // Coming back. Only what she reports (or a provider confirms) moves the milestone; coming back alone proves nothing.
 const h=s.handoffs.find(x=>x.id===a.handoffId);if(!h)throw new Error('not_found');
 if(h.route==='C'){
  if(a.outcome==='sent'){move(h,'user_reported',now);s.milestone='waiting_person';s.waitingFor=s.facts.who?.value||'a reply';s.nextOwner=s.waitingFor;note(s,'You said the message was sent',now);return out({message:`Thanks. Waiting for ${s.facts.who?first(s.facts.who.value):'a reply'} now.`},{readiness:'waiting'});}
  if(a.outcome==='not_sent'){move(h,h.state==='unknown'?'user_cancelled':'draft_saved',now,'Not sent');if(h.state==='user_cancelled'){/* a new attempt can start */}return out({message:'Your draft is kept, ready when you are.'});}
  move(h,'unknown',now,'Not sure');return out({message:'No problem. Check your Sent folder when you can: Bear won’t send it twice.'});
 }
 if(h.route==='CAL'){
  if(a.outcome==='saved'){move(h,'user_reported',now);note(s,'You said it’s in your calendar',now);
   if(s.workflow==='reschedule'&&s.slot){s.milestone='recorded';s.nextOwner='nobody';await save(store,t,s,{readiness:null});await completeTask(store,completeSchema.parse({taskId:t.id,method:null}),now);const fresh=await store.get('tasks',t.id);await mirrorAgent(store,fresh!).catch(()=>null);return {view:viewOf(fresh!,accounts),message:'Done. The new time is agreed and in your calendar.'};}
   s.milestone='recorded';return out({message:'Thanks. Bear has the change.'});}
  move(h,'user_cancelled',now);return out({message:'Nothing changed in your calendar.'});
 }
 if(h.route==='Y'){
  if(a.outcome==='paid'){move(h,'user_reported',now,a.reference?`Reference ${a.reference}`:undefined);h.externalRef=a.reference||null;s.milestone='awaiting_evidence';note(s,`You said it’s paid${a.reference?` (reference ${a.reference})`:''}; Bear hasn’t seen the bank`,now);return out({message:'Thanks. Marked as paid by you. Bear hasn’t seen your bank.'});}
  if(a.outcome==='not_sent'){move(h,'user_cancelled',now,'Not paid');return out({message:'Nothing was paid. You can try again.'});}
  move(h,'unknown',now,'Result unknown');note(s,'Payment result unknown: reconcile before trying again',now);return out({message:'Check your bank for this reference before trying again.'});
 }
 if(h.route==='S'){
  if(a.outcome==='ordered'){move(h,'user_reported',now,'Ordered');s.milestone='ordered';note(s,'You said it’s ordered',now);return out({message:'Ordered. Bear will keep track until it’s where it needs to be.'});}
  if(a.outcome==='not_sent'){move(h,'user_cancelled',now);return out();}
  // Received and arrived are later milestones of the same purchase: the order evidence stays as it was.
  if(a.outcome==='received'){s.milestone='received';note(s,'You said it’s arrived',now);return out();}
  if(a.outcome==='arrived'){s.milestone='at_destination';s.nextOwner='nobody';note(s,`You said it’s at ${s.facts.destination?.value||'the right place'}`,now);return out();}
  move(h,'unknown',now);return out();
 }
 if(a.outcome==='received'){s.milestone='received';note(s,'Received',now);return out();}
 if(a.outcome==='arrived'){s.milestone='at_destination';note(s,'At the destination',now);return out();}
 move(h,a.outcome==='not_sent'?'user_cancelled':'user_reported',now);return out();
}
export const nowDay=(now:Date,tz='Australia/Sydney')=>todayISO(tz,now);
export const dayAfter=addDays;
