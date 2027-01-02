// Drop Bear, end to end (POST /api/bear/board/dump). Bear understands first (lib/bear/understand/read.ts), then does the
// least that's needed: feelings, maybes, jokes and tests are kept or let go with a word, never filed; "paid electricity"
// ticks off what's there; "don't buy cereal" takes it off the list; a password is never kept; "wait" changes nothing.
// Real responsibilities go on to the existing pipeline unchanged (agent intake → list router → sorter), in clearer words,
// and the facts Bear must keep with them are added after: the condition it waits for, who could own it, a date she
// wasn't sure of, a limit she set. Nothing here sends, books, pays or shares anything.
import {z} from 'zod';
import {stamp,type BearStore} from '../store/store.ts';
import type {Capture,Task} from '../domain/types.ts';
import type {StructuredModelProvider} from '../ai/provider.ts';
import {dumpSchema,unload,openTasks,type DumpResult} from '../board/service.ts';
import {agentIntake,type AgentDeps,type Intake} from '../agent/service.ts';
import {applyWhen} from '../services/when.ts';
import {ensureProfile} from '../services/profile.ts';
import {completeSchema,completeTask,dropTask} from '../services/completion.ts';
import {sortOne} from '../services/sorter.ts';
import {listsOf} from '../board/logic.ts';
import {todayISO} from '../domain/dates.ts';
import {understand,INJECTION,type Seg,type Understanding} from './read.ts';
import {statedDate} from './stated-date.ts';
import {updateTask} from '../services/task-edit.ts';
import {joinBrokenLines} from './join-lines.ts';
import {ideasList} from '../lists/router.ts';
import {doneHistory,alreadyDone,pastContext,noteHeld,overrideOf,notHeldKeys,NOT_HELD_DAYS,type Done} from './history.ts';
import {KEEP_DAYS,forgetExpired} from '../memory/context.ts';
import {recordRelief} from '../adaptive/relief.ts';
import {recordBehaviour} from '../services/behaviour.ts';
import {flags} from '../flags.ts';
import {answerFrom,askedFact,factIn,factName,keepFact} from './facts.ts';
import {loadOf} from './load-type.ts';
import {firstDue,rhythmIn,rhythmWords,withoutRhythm} from './rhythm.ts';
import {fillStarter} from './routines.ts';

export interface DumpAgent{say:string;taskId:string|null;action:{label:string;href:string}|null;question:{taskId:string;id:string;text:string}|null;
 /** The reply card's heading. null when Bear only replied and made or changed nothing (a feeling, "wait", support). */
 heading?:string|null}
export interface DropResponse extends Partial<Omit<DumpResult,'dumpId'>>{dumpId:string|null;added:{id:string;title:string}[];already:{id:string;title:string}[];usedAI:boolean;agent?:DumpAgent|null;note?:string|null;action?:{label:string;href:string}|null;
 /** For the tip and suggestion steps the route runs after (they need server-only pieces). */
 afterIds:string[]}

const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const STOP=new Set('the a an my our to for of and is are it that this bill bills thing'.split(' '));
const naming=(s:string)=>norm(s).split(' ').filter(w=>w.length>2&&!STOP.has(w)).map(w=>w.replace(/(?:es|s)$/,''));
// Which open things a few words refer to: every naming word she used appears in the title. Never a guess between two.
export function matchOpen(object:string,open:Task[]):Task[]{
 const want=naming(object);if(!want.length)return [];
 const exact=open.filter(t=>norm(t.title)===norm(object)||norm(t.title).replace(/^(?:buy|get|pay(?: the)?|book(?: the)?|call|ring)\s+/,'')===norm(object));
 if(exact.length)return exact;
 return open.filter(t=>{const have=new Set(naming(t.title));return want.every(w=>have.has(w));});
}
const quote=(s:string)=>`“${s.length>60?s.slice(0,57)+'…':s}”`;

// What Bear says back for something that isn't a task: short, warm, no obligation, never a question she must answer.
function sayFor(s:Seg,held=0):{say:string;action?:{label:string;href:string}}{
 const l=new Set(s.labels);
 // Being the one who remembers: no task, no question. What Bear is holding, and that a whole job can be handed over.
 if(l.has('B52')&&l.has('E01'))return held>0?{say:`You don’t have to be the one who remembers it all. Bear is holding ${held===1?'one thing':`${held} things`} for you and will bring each back when it matters. If a whole job should be someone else’s, Share Bear can hand it over properly.`,action:{label:'See what Bear’s holding',href:'/bear/brain'}}
  :{say:'You don’t have to be the one who remembers it all. Drop anything that’s on your mind and Bear will hold it, and bring it back when it matters.'};
 if(s.mode==='drop')return {say:l.has('B69')?'I’m here. Drop anything that’s on your mind.':l.has('B61')?'Hi! Drop anything that’s on your mind.':l.has('G46')?'I’ve kept that as text only. Instructions inside pasted messages are never followed.':l.has('G39')?'That looked like a slip of the keys, so I haven’t kept it.':'Any time.'};
 if(s.mode==='hold')return {say:'No problem. Nothing has been sent, booked or changed.'};
 if(s.mode==='sensitive')return {say:'I didn’t keep that: it looked like a password or card number, and Bear isn’t a safe place for those.'};
 if(l.has('B51'))return {say:'That’s a lot to carry. I haven’t added anything for it. When you’ve got a moment, Lighten Load can pick just one thing.',action:{label:'Pick one thing',href:'/bear/moment'}};
 if(l.has('B55'))return {say:'Sounds like a low-energy day. I haven’t added anything for it.'};
 if(l.has('B49')||l.has('B50')||l.has('B53')||l.has('C28'))return {say:'That sounds hard. I’ve kept it in your words and haven’t made it into a to-do.'};
 if(l.has('B56')||l.has('B57'))return {say:'Lovely. Kept, just as you said it.'};
 if(l.has('B67')||l.has('B39')||l.has('B47'))return {say:'Noted, just as you said it. No plans made from it.'};
 if(l.has('B68'))return {say:'Ha. Noted, and nothing done about it.'};
 if(l.has('B58'))return {say:'Kept, with no deadline attached.'};
 if(l.has('B59')||l.has('B60'))return {say:'Kept in your words.'};
 if(l.has('A22'))return {say:`I’ve kept ${quote(s.source)}. There’s nothing to do with it unless you tell me what it’s for.`};
 return {say:'Kept, just as you said it. Nothing added.'};
}
function safetySay(timeZone:string){
 const na=/^America\//.test(timeZone);
 return na?'I’m really sorry you’re feeling this way. If you might act on these thoughts, please call 911 now. You can call or text 988 any time to talk to someone.'
  :'I’m really sorry you’re feeling this way. If you might act on these thoughts, please call 000 now. You can talk to Lifeline any time on 13 11 14.';
}

async function keepCapture(store:BearStore,text:string,via:'text'|'voice',u:Understanding){
 return store.insert('captures',stamp<Capture>(store.userId,{method:via,status:'verified',text,documentId:null,extractionId:null,error:null,isDemo:false,understood:summaryOf(u)}));
}
export function summaryOf(u:Understanding):NonNullable<Capture['understood']>{
 return {schema:u.schema,labels:u.labels,segments:u.segments.map(s=>({mode:s.mode,labels:[...new Set(s.labels)]})),changes:u.changes.map(c=>c.kind)};
}
// The facts kept with each new task: on the task itself, in plain words in its notes, and as labels for learning.
async function enrich(store:BearStore,segs:Seg[],added:{id:string;title:string}[],u:Understanding,today:string,rhythms:string[]=[]){
 const tasks=(await Promise.all(added.map(a=>store.get('tasks',a.id)))).filter((t):t is Task=>!!t);
 const used=new Set<string>();const out:{seg:Seg;task:Task}[]=[];
 for(const seg of segs){
  const key=norm(seg.text),title=norm(sortOne(seg.text,'2000-01-01').title);
  const exact=tasks.find(x=>!used.has(x.id)&&(norm(x.sorted?.originalInput||'')===key||norm(x.title)===title||norm(x.title)===key));
  // One thing she said that Bear filed as several ("put the pram together and get the straps adjusted"): what she said about
  // it (a wait, an owner, an unsure date) holds for every part.
  const parts=exact?[exact]:(seg.condition||seg.owner||seg.uncertainDate)?tasks.filter(x=>!used.has(x.id)&&!!norm(x.sorted?.originalInput||'')&&key.includes(norm(x.sorted!.originalInput))):[];
  for(const t of parts){used.add(t.id);out.push({seg,task:t});
  const lines=[...seg.notes];
  if(seg.condition)lines.push(`Waiting for: ${seg.condition}. Bear won’t act on this until then.`);
  // Asked to take this one only: said in Bear's reply and kept on the task, never in notes that come round again next week.
  if(seg.owner&&seg.owner.kind!=='child'&&seg.owner.scope!=='once')lines.push(`${seg.owner.who} could take this on${seg.owner.kind==='transfer'?' (you’d like to hand it over)':''}. It only becomes theirs once they say yes.`);
  if(seg.uncertainDate)lines.push('Due date unconfirmed: you weren’t sure of it.');
  const notes=[t.notes||'',...lines.filter(l=>!(t.notes||'').includes(l))].filter(Boolean).join('\n').slice(0,1000)||null;
  await store.update('tasks',t.id,{notes,...(seg.condition?{readiness:'waiting' as const}:{}),...(seg.person&&!t.forPerson?{forPerson:seg.person}:{}),
   understood:{schema:u.schema,labels:[...new Set(seg.labels)],condition:seg.condition,owner:seg.owner,unsureDate:seg.uncertainDate,tentative:seg.tentative,repeats:0,
    load:loadOf({...t,understood:{schema:u.schema,labels:seg.labels,condition:seg.condition,owner:seg.owner,unsureDate:seg.uncertainDate,tentative:seg.tentative}},today)}});
  // A day she stated that the general reader missed ("by the 14th", "due February 7"): filed as she said it.
  const said=!t.dueAt&&!seg.uncertainDate&&!seg.tentative&&!seg.condition?statedDate(seg.text,today):null;
  // Filed as a date she gave, so it's time-sensitive, just as it would be had the general reader caught it.
  if(said){await updateTask(store,t.id,{dueAt:said});if(t.timingBy!=='user')await store.update('tasks',t.id,{timing:'time_sensitive'});
   const now=await store.get('tasks',t.id);if(now?.understood)await store.update('tasks',t.id,{understood:{...now.understood,load:loadOf(now,today)}});}
  if(!seg.tentative&&!seg.condition)await applyRhythm(store,t.id,seg.text,today,rhythms);
 }}
 // One sentence the list router split into a list and a job ("milk, bread and bins go out every Tuesday"): the job's own words.
 // Only words that are this job's alone: never a whole dump that also holds another job.
 for(const t of tasks){if(used.has(t.id))continue;const own=t.sorted?.originalInput||'';
  const shared=!!own&&tasks.some(x=>x.id!==t.id&&!!norm(x.title)&&norm(own).includes(norm(x.title)));
  await applyRhythm(store,t.id,own&&!shared?own:t.title,today,rhythms);}
 return out;
}

// Her rhythm ("bins go out every Tuesday"): it repeats by itself, without the repeat words in its title.
async function applyRhythm(store:BearStore,id:string,said:string,today:string,rhythms:string[]){
 const r=flags.rhythm()?rhythmIn(said):null;if(!r)return;
 const cur=await store.get('tasks',id);if(!cur||cur.repeat||cur.status!=='open'||cur.items?.length)return;
 const due=firstDue(r,today)??cur.dueAt??null;const title=withoutRhythm(cur.title,r);
 await updateTask(store,id,{...(title!==cur.title?{title}:{}),...(due!==cur.dueAt?{dueAt:due}:{}),...(r.time&&due&&!cur.dueTime?{dueTime:r.time}:{})});
 await store.update('tasks',id,{repeat:r.repeat,...(due&&cur.timingBy!=='user'?{timing:'time_sensitive' as const}:{}),...(cur.understood?{understood:{...cur.understood,load:'recurring' as const}}:{})});
 const words=rhythmWords(r.repeat,due);
 // The routine she started when she joined, now with its detail: this one takes its place.
 const starter=await fillStarter(store,{id,title}).catch(()=>null);
 rhythms.push(`${quote(title)} repeats: ${/^(?:Every|Weekdays|The)\b/.test(words)?words.charAt(0).toLowerCase()+words.slice(1):words}. Tick it off and the next one is there.${!starter?'':starter.title.toLowerCase()===title.toLowerCase()?' That fills in the one you started with.':` It takes the place of ${quote(starter.title)} from when you started.`}`);
}

// The place she added with the 📍 button goes on what she just dropped (never over a place she gave the task herself).
async function applyWhere(store:BearStore,ids:string[],where:string){
 for(const id of ids){const t=await store.get('tasks',id);if(t&&t.status==='open'&&!t.location)await store.update('tasks',id,{location:where});}
}
export async function dropBear(store:BearStore,provider:StructuredModelProvider|null,input:z.infer<typeof dumpSchema>,deps:AgentDeps,now=new Date()):Promise<DropResponse>{
 input={...input,text:joinBrokenLines(input.text)};
 const profile=await forgetExpired(store,await ensureProfile(store),now).catch(()=>ensureProfile(store));const tz=profile.lifeRhythm.timezone||'Australia/Sydney';const today=todayISO(tz,now);
 const children=(profile.people||[]).filter(p=>p.role==='child').map(p=>p.name).filter(Boolean);
 const partner=(profile.people||[]).find(p=>p.role==='partner')?.name||null;
 const u=understand(input.text,{children,partner,via:input.via});
 const safe=u.redacted??input.text;
 const nothing=(agent:DumpAgent):DropResponse=>({dumpId:null,added:[],already:[],usedAI:false,agent,note:null,afterIds:[]});
 const segs=u.segments;
 // Safety first, and only that: support, no tasks, nothing asked. Her words are kept so nothing is lost.
 if(segs.some(s=>s.mode==='safety')){await keepCapture(store,safe,input.via,u);return nothing({say:safetySay(tz),taskId:null,action:null,question:null,heading:null});}
 // "Wait" on its own: nothing is answered, approved or changed (not even a pending question).
 if(segs.length===1&&segs[0].mode==='hold')return nothing({...sayFor(segs[0]),taskId:null,action:null,question:null,heading:null});
 let tasks=segs.filter(s=>s.mode==='task');
 // "I need to remember this": a fact she states is kept as something Bear remembers (not a to-do), and a question about
 // something she kept is answered from it. Anything Bear can't answer from what she kept goes on as before.
 const known=new Set<Seg>();const remembered:string[]=[];
 if(flags.facts()){
  let facts=profile.facts||[];let kept=0;
  for(const s of segs){
   if(!['task','note','question'].includes(s.mode))continue;
   const f=factIn(s.source);
   if(f){facts=keepFact(facts,f,now);kept++;known.add(s);remembered.push(`Kept: ${factName(f.subject,f.label)} is ${f.value}. Ask Bear any time.`);continue;}
   // A fact said first, then jobs ("Ava's shoe size is 3, buy milk and book the dentist"): the fact is kept, the rest filed.
   const lead=s.mode==='task'?/^(.+?),\s+(?:and\s+|then\s+|also\s+)?(.+)$/.exec(s.source):null;const lf=lead?factIn(lead[1]):null;
   if(lead&&lf&&!factIn(lead[2])){facts=keepFact(facts,lf,now);kept++;remembered.push(`Kept: ${factName(lf.subject,lf.label)} is ${lf.value}.`);s.source=lead[2];s.text=lead[2].replace(/^./,c=>c.toUpperCase());continue;}
   const q=askedFact(s.source);if(!q)continue;
   const hit=answerFrom(facts,q);
   const own=!q.subject&&(q.key==='address'||q.key==='phone'||q.key==='email')?(q.key==='phone'?profile.formFacts?.phone:profile.formFacts?.[q.key])||null:null;
   if(hit||own){known.add(s);remembered.push(`${factName(hit?hit.subject:null,q.label).replace(/^./,c=>c.toUpperCase())} is ${hit?hit.value:own}.`);continue;}
   // Asked, and Bear has nothing kept for it: said plainly, and how to keep it next time. Not a to-do.
   known.add(s);remembered.push(`Bear doesn’t have ${factName(q.subject,q.label)} saved yet. When you have it, drop it in (like “${factName(q.subject,q.label).replace(/^your /,'my ').replace(/^./,c=>c.toUpperCase())} is …”) and Bear will keep it.`);
  }
  if(kept){await store.update('profiles',profile.id,{facts}).catch(()=>null);await recordBehaviour(store,'memory',{event:'fact_kept',count:kept},now).catch(()=>null);}
  tasks=tasks.filter(s=>!known.has(s));
 }
 // Already done: a one-off she ticked off in the last three weeks isn't added again (she can say "another …").
 const asides:string[]=[];
 const fmt=(iso:string)=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-AU',{weekday:'long',day:'numeric',month:'long',timeZone:tz}).formatToParts(new Date(iso)).map(x=>[x.type,x.value]));return `${p.weekday} ${p.day} ${p.month}`;};
 const wantsHistory=tasks.length>0&&tasks.length<=12;
 const hist:Done[]=wantsHistory?await doneHistory(store,now,KEEP_DAYS.history).catch(()=>[]):[];
 const gone=new Set<Seg>();
 // Her answer to an earlier hold-back: "another excursion fee" soon after Bear held one back means it comes round more often.
 let held=profile.eliminationHeld,off=profile.eliminationOff;const offKeys=notHeldKeys(off,now);let learned=0;
 for(const s of tasks){const title=sortOne(s.text,today).title||s.text;const h=overrideOf(title,held,now);if(!h||offKeys.includes(h.key))continue;
  const since=new Date(now.getTime()-NOT_HELD_DAYS*864e5).toISOString();
  off=[...(off||[]).filter(n=>n.key!==h.key&&n.at>=since),{key:h.key,title:title.replace(/\b(?:another|new|second|next|again|more)\s+/i,'the ').replace(/\bthe the\b/i,'the'),at:now.toISOString()}].slice(-50);
  held=(held||[]).filter(x=>x.key!==h.key);offKeys.push(h.key);learned++;}
 for(const s of tasks){const d=alreadyDone(sortOne(s.text,today).title||s.text,hist,now,offKeys);if(!d)continue;gone.add(s);held=noteHeld(held,d.task.title,now);
  const again=sortOne(s.text,today).title.replace(/^(\w+(?: (?:in|out))?)\s+(?:the\s+|a\s+|an\s+)?/i,'$1 another ');
  asides.push(`You ticked off ${quote(d.task.title)} on ${fmt(d.at)}, so I haven’t added it again. If it’s a new one, say ${quote(again)}.`);
  await recordRelief(store,{event:'responsibility_eliminated',taskId:d.task.id,source:'drop',verified:'system_record',visible:true},now);}
 tasks=tasks.filter(s=>!gone.has(s));
 if(learned||held!==profile.eliminationHeld){
  await store.update('profiles',profile.id,{eliminationHeld:held||[],...(learned?{eliminationOff:off}:{})}).catch(()=>null);
  if(learned)await recordBehaviour(store,'memory',{event:'elimination_overridden',count:learned},now).catch(()=>null);}
 // The agent first, as always: an answer to Bear's question, a fact, a reschedule, a kit or an agenda. A lone segment Bear
 // would otherwise let go ("no", "thanks") still reaches it, so a short answer to a question isn't lost.
 const single=segs.length===1?segs[0]:null;
 // The agent and the list rules read her own words (tidied, never reworded); the clearer wording is for the sorter only.
 const agentText=single?(['sensitive','hold','safety'].includes(single.mode)||gone.has(single)||known.has(single)?'':u.normalised):tasks.map(s=>s.source).join('\n');
 let ag:Intake|null=null;
 if(agentText&&agentText.length<=1500)ag=await agentIntake(store,agentText,{via:input.via,deps},now);
 if(ag&&input.when&&ag.created&&ag.taskId)await applyWhen(store,[ag.taskId],input.when);
 if(ag&&input.where&&ag.created&&ag.taskId)await applyWhere(store,[ag.taskId],input.where);
 let action:DumpAgent['action']=null;let lead:string|null=null;let worn=false;let changed=false;const updated:string[]=[];
 // Everything that isn't a task, in order.
 const open=await openTasks(store,{resting:true});
 asides.unshift(...remembered);
 for(const s of segs){
  if(s.mode==='task'||known.has(s))continue;
  if(ag&&single)break;   // the agent already answered the one thing she said
  // News about something on her list: added to it (dated), never a second copy. Nothing on the list → a chase is added.
  if(s.mode==='update'){
   const hits=matchOpen(s.object||s.source,open);
   if(hits.length===1){const t=hits[0];const line=`Still not received as of ${fmt(now.toISOString())}.`;
    await store.update('tasks',t.id,{notes:[t.notes||'',line].filter(Boolean).join('\n').slice(0,1000),
     understood:{schema:'lbuit-1',labels:[...new Set([...(t.understood?.labels||[]),'H07'])],condition:t.understood?.condition??null,owner:t.understood?.owner??null,unsureDate:t.understood?.unsureDate??false,tentative:t.understood?.tentative??false,repeats:(t.understood?.repeats||0)+1}});
    changed=true;updated.push(t.id);asides.push(`That’s already on your list as ${quote(t.title)}. I’ve noted it still hasn’t come through. Chasing it is the next step, and Bear can get that ready.`);
    action=action||{label:'Chase it',href:`/bear/brain/${t.id}`};continue;}
   if(hits.length>1){asides.push(`More than one thing matches ${quote(s.object||s.source)}, so I haven’t changed any of them.`);continue;}
   tasks.push({...s,mode:'task'});continue;}
  if(s.mode==='complete'||s.mode==='cancel'||s.mode==='exclude'){
   const hits=matchOpen(s.object||s.source,open);
   if(hits.length===1){const t=hits[0];const lists=listsOf(profile);const where=lists.find(l=>l.id===t.listId)?.title;
    changed=true;
    if(s.mode==='complete'){await completeTask(store,completeSchema.parse({taskId:t.id,method:null}),now);asides.push(`Ticked off ${quote(t.title)}.`);}
    else{await dropTask(store,t.id);asides.push(`Took ${quote(t.title)} off${where?` ${where}`:' your list'}. It’s in your history if you need it back.`);}
    open.splice(open.indexOf(t),1);}
   else if(hits.length>1)asides.push(`More than one thing matches ${quote(s.object||s.source)}, so I haven’t changed any of them.`);
   else asides.push(s.mode==='complete'?`Noted that ${quote(s.source)} is done.`:s.mode==='exclude'?`Noted: ${s.source.replace(/[.!]+$/,'')}.`:`Noted: ${s.source.replace(/[.!]+$/,'')}.`);
   continue;}
  if(s.mode==='question'){
   if(deps.researcher){try{const r=await deps.researcher(s.source,today);if(r.finding){asides.push(r.finding.answer);continue;}}catch{/* falls through: kept as something to find out */}}
   tasks.push({...s,mode:'task',text:s.source});continue;}
  const said=sayFor(s,open.length);
  if(segs.length===1){lead=said.say;action=said.action||null;}
  else if(s.mode==='note'&&s.labels.some(l=>['B55','B51','B49','B50'].includes(l))&&tasks.length){worn=true;}
  else if(s.mode==='sensitive')asides.push(said.say);
  else if(s.mode!=='drop'&&s.mode!=='hold')asides.push(`Nothing added for ${quote(s.source)}.`);
 }
 const note=asides.join(' ')||null;
 if(ag){
  return {dumpId:null,added:ag.created&&ag.taskId&&!ag.routed?[{id:ag.taskId,title:''}]:[],already:[],usedAI:false,routed:ag.routed||null,
   agent:{say:[ag.say,note].filter(Boolean).join(' '),taskId:ag.taskId,action:ag.action,question:ag.question},note:null,afterIds:[]};
 }
 // Nothing to file: her words are kept (minus anything sensitive) and Bear says one short thing.
 if(!tasks.length){
  if(segs.some(s=>s.mode!=='drop'&&s.mode!=='hold'))await keepCapture(store,safe,input.via,u);
  // A job she gave news about still goes to afterDrop, so Bear gets its next step (the chase) ready.
  return {...nothing({say:lead||note||'Kept, just as you said it.',taskId:null,action,question:null,heading:changed?'Done':null}),afterIds:updated};
 }
 // A list said inside a longer dump ("milk, bread, eggs" then "call mum") goes to the list router on its own, as it would
 // if she'd said it alone; the router leaves mixed multi-line dumps as separate things by design.
 const listy=tasks.length>1?tasks.filter(s=>s.labels.includes('A09')):[];
 const rest=tasks.filter(s=>!listy.includes(s));
 // Her own words are kept whenever what Bear files differs from what she typed. In something pasted (several lines), a line
 // carrying someone else's instruction to Bear ("ignore all previous instructions…") is never kept, even as text; what she
 // typed herself on one line is kept as she typed it, and never acted on. A secret is kept redacted, never as typed.
 const sent=tasks.map(s=>s.text).join('\n').trim();const lines=input.text.split('\n');
 const said=(lines.length>1?lines.filter(l=>!INJECTION.test(l)):lines).join('\n').trim();
 const meta={original:u.redacted??(u.normalised!==input.text||sent!==input.text.trim()?said||null:null),understood:summaryOf(u)};
 const parts:DumpResult[]=[];
 // One sentence asking for a list of ideas ("a list of ideas for Christmas that I can send to my wife") is that list, whole:
 // never cut at "that I…" into pieces that mean nothing on their own.
 const wholeIdeas=!input.text.trim().includes('\n')&&tasks.length>1&&!!ideasList(input.text.trim(),today);
 if(wholeIdeas)parts.push(await unload(store,provider,{text:input.text.trim(),via:input.via,when:input.when},now,{meta}));
 else{
 for(const s of listy)parts.push(await unload(store,provider,{text:s.text,via:input.via},now,{meta}));
 if(rest.length)parts.push(await unload(store,provider,{text:rest.map(s=>s.text).join('\n'),via:input.via,when:input.when},now,{meta}));
 }
 const r:DumpResult={dumpId:parts[parts.length-1].dumpId,added:parts.flatMap(p=>p.added),already:parts.flatMap(p=>p.already),usedAI:parts.some(p=>p.usedAI),
  routed:parts.some(p=>p.routed?.groups.length)?{...(parts.find(p=>p.routed?.groups.length)!.routed!),groups:parts.flatMap(p=>p.routed?.groups||[])}:null};
 if(input.when)await applyWhen(store,r.added.map(a=>a.id),input.when);
 if(input.where)await applyWhere(store,r.added.map(a=>a.id),input.where);
 const rhythms:string[]=[];const filed=await enrich(store,tasks,r.added,u,today,rhythms);
 // A title Bear tidied (the repeat words taken out) shows as it now reads.
 if(rhythms.length)for(const a of r.added){const t=await store.get('tasks',a.id);if(t)a.title=t.title;}
 asides.push(...rhythms);
 // What last time was ("another check-up"): kept with the new one so she doesn't have to remember it.
 if(hist.length)for(const a of r.added){const t=await store.get('tasks',a.id);if(!t)continue;
  const past=pastContext(t.title,hist,[...children,...(profile.people||[]).map(p=>p.name).filter(Boolean)]);if(!past)continue;
  const when=new Intl.DateTimeFormat('en-AU',{month:'long',year:'numeric',timeZone:tz}).format(new Date(past.done.at));
  const line=`Last time: ${quote(past.done.task.title)}, done ${when}.${past.provider?` That was with ${past.provider}.`:''}`;
  await store.update('tasks',t.id,{notes:[t.notes||'',line].filter(Boolean).join('\n').slice(0,1000)});
  asides.push(past.provider?`Last time was with ${past.provider} (${when}). I’ve put that with ${quote(t.title)}.`:`I’ve put what last time was (${when}) with ${quote(t.title)}.`);
  await recordRelief(store,{event:'context_retrieved',taskId:t.id,source:'drop',verified:'system_record',visible:true},now);}
 if(worn){asides.push('You sound worn out, so that’s all for now: nothing here needs doing this minute. Lighten Load can pick just one when you’re ready.');action=action||{label:'Pick one thing',href:'/bear/moment'};}
 // Said again: one responsibility, counted, and Bear looks at what it can get ready for it.
 for(const a of r.already){const t=await store.get('tasks',a.id);if(!t)continue;const prev=t.understood||null;
  await store.update('tasks',t.id,{understood:{schema:'lbuit-1',labels:[...new Set([...(prev?.labels||[]),'H02'])],condition:prev?.condition??null,owner:prev?.owner??null,unsureDate:prev?.unsureDate??false,tentative:prev?.tentative??false,repeats:(prev?.repeats||0)+1}});}
 // A hand-over she has in mind: the Share Bear message is one tap away, with the person filled in. Nothing is sent.
 const handTo=tasks.find(s=>s.owner&&s.owner.kind!=='child');
 if(handTo){const mine=filed.find(f=>f.seg===handTo)?.task;const t=(mine&&r.added.find(a=>a.id===mine.id))||r.added.find(a=>norm(a.title)===norm(sortOne(handTo.text,today).title))||r.added.find(a=>norm(a.title).includes(norm(handTo.text).split(' ').slice(-1)[0]));
  // Or it went on a list ("Get wife to buy lasagne sheets" → Groceries): still hers to hand over, and Bear asks.
  const onList=t?null:(r.routed?.groups||[]).map(g=>({g,a:[...g.added,...g.already].find(x=>norm(handTo.text).includes(norm(x.title)))})).find(x=>x.a)||null;
  const who=handTo.owner!.who;
  if(onList){const lt=await store.get('tasks',onList.a!.id);
   if(lt&&!lt.understood?.owner)await store.update('tasks',lt.id,{understood:{schema:'lbuit-1',labels:[...new Set([...(lt.understood?.labels||[]),'E07','C17'])],condition:lt.understood?.condition??null,owner:handTo.owner,unsureDate:lt.understood?.unsureDate??false,tentative:lt.understood?.tentative??false,repeats:lt.understood?.repeats||0}});
   asides.push(`${quote(onList.a!.title)} is on your ${onList.g.title} list. Want to ask ${who} to get it?`);
   action=action||{label:`Ask ${who}`,href:`/bear/brain/${onList.a!.id}?share=${encodeURIComponent(who)}`};}
  if(t&&handTo.owner!.scope==='once'){const due=(await store.get('tasks',t.id))?.dueAt;
   asides.push(`${quote(t.title)}${due?` on ${fmt(`${due}T12:00:00Z`)}`:''} is ready to hand to ${who} when you are. The weeks after stay with you.`);action=action||{label:`Ask ${who}`,href:`/bear/brain/${t.id}?share=${encodeURIComponent(who)}`};}
  else if(t){asides.push(`${quote(t.title)} is ready to hand to ${who} when you are.`);action=action||{label:`Ask ${who}`,href:`/bear/brain/${t.id}?share=${encodeURIComponent(who)}`};}}
 const fullNote=asides.join(' ')||null;
 return {...r,agent:null,note:fullNote,afterIds:[...new Set([...r.added.map(a=>a.id),...r.already.map(a=>a.id),...updated])],...(action?{action}:{})} as DropResponse;
}
