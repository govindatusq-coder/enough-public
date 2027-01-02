// Turns checked triage cards into tasks (one per card, deduplicated like everything else) with what Bear prepared attached.
import type {StructuredModelProvider} from '../ai/provider.ts';
import type {AIInference,AreaKey} from '../domain/types.ts';
import {stamp,type BearStore} from '../store/store.ts';
import {ensureProfile} from './profile.ts';
import {classify,lightFor,suggestStart,type Light} from './sorter.ts';
import {lookUp,placeSorted,type SortedItem} from './sort-service.ts';
import {updateTask} from './task-edit.ts';
import {formatAU} from '../domain/dates.ts';
import type {Researcher} from './lookup.ts';

// A question Bear can try to answer from the web: about the world (when, where, how much, contact details), not about the
// family's own plans or people.
export function webAnswerable(q:string,names:string[]=[]):boolean{
 if(names.some(n=>n&&new RegExp(`\\b${n.replace(/[^\w]/g,'')}\\b`,'i').test(q)))return false;
 if(/\b(you|your|yours|who (?:is|will|should)|which of|how many (?:adults|people|of you|children)|anyone|allerg|medical|sign|consent|permission|prefer|want|would)\b/i.test(q))return false;
 return /\b(when|what time|what date|which day|where|address|venue|location|how much|cost|price|fee|email|phone|contact|website|link|open|close|start|finish)\b/i.test(q);
}
import {anchorsFor,checkTriage,cleanEmailInput,triageJsonSchema,triageSystemPrompt,type CheckedCard,type FamilyMember} from './triage-core.ts';
import {providerName} from '../ai/models.ts';

export const NOTE_MARK='The parent’s own note about what they’ve sent:';
export interface TriageInput{images:{mime:string;bytes:Uint8Array}[];documents:{mime:string;bytes:Uint8Array}[];text:string|null;note?:string|null}
// conflict_flags: the deterministic critic's duplicates, clashes and tight transit for this card (amber pills).
export interface TriageCardView{conflict_flags?:{kind:string;text:string}[];lookedUp?:{question:string;answer:string;source:{title:string;url:string}}|null;linkedFrom?:string|null;card_id:string;family_member:string|null;action_type:string;urgency:Light;hard_deadline:string|null;card_headline:string;ai_work_completed:string;execution_payload:CheckedCard['execution_payload'];confidence_score:number;missing_blocker:string|null;taskId:string|null;area:AreaKey;when:string;already:boolean}
// items: what Bear wrote down from the source (so the person can see nothing was missed). unplaced: lines read but not yet filed
// because the reading ran out of time; the app files them through the ordinary typed route straight away.
export interface TriageResult{batchId?:string|null;reasoning:string;summary:string;cards:TriageCardView[];items:{seen:number;todo:number;done:number;unclear:number};unplaced:string[];timing:{readMs:number;totalMs:number}}
// The route may run for 300 s. Filing stops in time to answer; web lookups are skipped once the reading has taken a while.
const FILE_BY_MS=230_000,LOOKUP_UNTIL_MS=140_000;
export class TriageError extends Error{readonly code:string;readonly status:number;constructor(message:string,code:string,status=502){super(message);this.code=code;this.status=status;}}
export const DAILY_TRIAGE=100;

export async function familyOf(store:BearStore):Promise<{family:FamilyMember[];parentName:string;timeZone:string}>{
 const p=await ensureProfile(store);
 const fam:FamilyMember[]=p.family?.length?p.family:(p.people||[]).filter(x=>x.name&&(x.role==='child'||x.role==='partner')).map(x=>({name:x.name,relation:x.role==='partner'?'partner' as const:'child' as const,age:null,yearLevel:null,school:null,allergies:null,notes:null}));
 return {family:fam,parentName:(p.name||'').split(/\s+/)[0]||'',timeZone:p.lifeRhythm.timezone||'Australia/Sydney'};
}
export async function triage(store:BearStore,provider:StructuredModelProvider|null,input:TriageInput,now=new Date(),researcher:Researcher|null=null):Promise<TriageResult>{
 if(!provider)throw new TriageError('Bear’s reading service isn’t connected (no AI key is set), so it can’t read photos, PDFs or emails yet.','missing_key',503);
 if(!input.images.length&&!input.documents.length&&!input.text?.trim())throw new TriageError('There was nothing to read.','empty',400);
 const since=now.getTime()-24*3600000;
 const used=(await store.list('ai_inferences',{where:[{column:'service',value:'Triage'}]})).filter(i=>Date.parse(i.createdAt)>=since).length;
 if(used>=DAILY_TRIAGE)throw new TriageError('That’s a lot of reading for one day. Bear will take more tomorrow.','limit',429);
 const {family,parentName,timeZone}=await familyOf(store);const a=anchorsFor(now,timeZone,family,parentName);
 // Her own note about what she sent goes first, marked as hers, so it is followed rather than filed as a line of the page.
 const note=input.note?.trim()?`${NOTE_MARK}\n"""\n${input.note.trim().slice(0,2000)}\n"""`:null;
 const text=[note,input.text?cleanEmailInput(input.text):null].filter(Boolean).join('\n\n')||null;const started=Date.now();
 let raw:unknown;
 try{
  const r=await provider.extract({schema:triageJsonSchema as unknown as Record<string,unknown>,system:triageSystemPrompt(a),text,images:input.images,documents:input.documents,maxOutputTokens:32000,thinkingSummary:true,effort:'high',timeoutMs:150_000,maxRetries:1});
  const readMs=Date.now()-started;
  raw=r.output;
  const checked=checkTriage(raw,a.isoDate,family.map(f=>f.name));
  await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'Triage',provider:r.provider,model:r.model,promptHash:'triage-1',rawOutput:checked.ok?{cards:checked.cards.length,problems:checked.cards.flatMap(c=>c.problems).length}:null,latencyMs:r.latencyMs,ok:checked.ok,error:checked.ok?null:checked.error.slice(0,400),usage:usageFrom(r.raw)}));
  if(!checked.ok)throw new TriageError('Bear read it but its answer didn’t hold together. Try again, or send a clearer picture.','invalid_output',502);
  // One line, one task: the lines of one list are never folded into each other (only into something already on the list).
  const cards:TriageCardView[]=[];const unplaced:string[]=[];const avoid=new Set<string>();
  for(const c of checked.cards){
   if(Date.now()-started>FILE_BY_MS){unplaced.push(c.card_headline);continue;}
   const v=await placeCard(store,c,a.isoDate,family,now,avoid);if(v.taskId&&!v.already)avoid.add(v.taskId);cards.push(v);
  }
  // Before asking the parent, Bear tries to answer its own questions about the world (an event's date, a venue, a contact,
  // a price) from the web. Questions only the family can answer are left for them. At most three lookups per reading.
  let looked=0;
  for(const c of cards){
   if(Date.now()-started>LOOKUP_UNTIL_MS)break;
   if(!c.missing_blocker||!c.taskId||looked>=2||!webAnswerable(c.missing_blocker,family.map(f=>f.name)))continue;looked++;
   const q=`${c.missing_blocker} (about: ${c.card_headline}. Context: ${checked.output.source_summary})`;
   const r=await Promise.race([lookUp(store,researcher,q,a.isoDate,now),new Promise<{found:null;why:'nothing'}>(res=>setTimeout(()=>res({found:null,why:'nothing'}),25000))]).catch(()=>({found:null,why:'nothing' as const}));
   if(!r.found)continue;
   const src=r.found.sources[0];const task=await store.get('tasks',c.taskId);if(!task)continue;
   const useDate=!!r.found.date&&!c.hard_deadline&&/\b(when|date|day|time)\b/i.test(c.missing_blocker);
   const notes=[task.notes||'',`${c.missing_blocker} ${r.found.answer} (found online: ${src.url})`].filter(Boolean).join('\n').slice(0,1000);
   const next=await updateTask(store,c.taskId,{notes,...(useDate?{dueAt:r.found.date}:{})});
   if(useDate)await store.update('tasks',c.taskId,{sorted:{...(next.sorted||{originalInput:c.card_headline,via:'text' as const,secondaryDomains:[],urgency:null,window:null,windowBy:null,suggestedStart:null,nextAction:null,reason:''}),deadlineSource:'web'}}).catch(()=>null);
   c.lookedUp={question:c.missing_blocker,answer:r.found.answer,source:src};c.missing_blocker=null;
   if(useDate){c.hard_deadline=r.found.date;c.when=`${formatAU(r.found.date!,'short')} · found online`;}
  }
  // Before she sees them: the deterministic critic checks every card against everything already open, and the batch is
  // staged for one Approve.
  let batchId:string|null=null;
  try{const {stageBatch}=await import('../agent/staged.ts');
   const st=await stageBatch(store,cards.map(c=>{const h=c.execution_payload.calendar_hold;return {ref:c.card_id,taskId:c.taskId,title:c.card_headline,dueAt:c.hard_deadline,dueTime:h&&/T(\d{2}:\d{2})/.exec(h.start)?.[1]||null,location:h?.location||null,already:!!c.already};}),now);
   batchId=st.stored?st.batchId:null;for(const c of cards){const f=st.flags[c.card_id];if(f?.length)c.conflict_flags=f.map(x=>({kind:x.kind,text:x.text}));}}
  catch{/* the cards are saved either way; the checks are extra */}
  const seen=checked.output.items_seen,count=(st:string)=>seen.filter(i=>i.status===st).length;
  return {batchId,reasoning:r.thinking||'',summary:checked.output.source_summary,cards,items:{seen:seen.length,todo:count('todo'),done:count('done'),unclear:count('unclear')},unplaced,timing:{readMs,totalMs:Date.now()-started}};
 }catch(e){
  if(e instanceof TriageError)throw e;
  const message=e instanceof Error?e.message:'The reading service had a problem.';
  await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'Triage',provider:providerName(),model:'',promptHash:'triage-1',rawOutput:null,latencyMs:Date.now()-started,ok:false,error:message.slice(0,400)})).catch(()=>null);
  throw new TriageError(message,'upstream',502);
 }
}
const usageFrom=(raw:unknown)=>{const u=(raw as {usage?:{input_tokens?:unknown;output_tokens?:unknown}}|null)?.usage;return u&&typeof u.input_tokens==='number'&&typeof u.output_tokens==='number'?{inputTokens:u.input_tokens,outputTokens:u.output_tokens}:null;};
// One card -> one task. The area comes from what the card is about and who it is for; the urgency the model gave is kept as
// the person-independent "urgency" signal, and the deadline (checked) drives the traffic light as it does everywhere.
async function placeCard(store:BearStore,c:CheckedCard,today:string,family:FamilyMember[],now:Date,avoid?:Set<string>):Promise<TriageCardView>{
 const member=family.find(f=>f.name===c.family_member);
 const about=[c.card_headline,c.action_type==='payment'?'pay':'',member?.relation==='child'?'school child':''].join(' ');
 const {domain,secondary}=classify(about,family.filter(f=>f.relation==='child').map(f=>f.name));
 // Something for a child or partner is a family thing, unless it is really about their health or money.
 const area:AreaKey=member&&member.relation!=='other'?(domain==='health'||domain==='money'?domain:'family'):domain;
 const light=lightFor({deadline:c.hard_deadline,urgency:c.urgency,soonByNature:false},today);
 const original=[c.card_headline,c.hard_deadline?`by ${c.hard_deadline}`:''].filter(Boolean).join(' ');
 const item:SortedItem=await placeSorted(store,{title:c.card_headline.slice(0,90),original,domain:area,secondary,deadline:c.hard_deadline,deadlineSource:c.hard_deadline?'stated':null,window:null,windowBy:null,suggestedStart:suggestStart(c.card_headline,c.hard_deadline,light.light,today),urgency:c.urgency,nextAction:null,...light},'text',today,now,{avoid});
 // Drafts go with the task, including one this card was added to, unless that task already has its own.
 if(item.taskId&&(!item.already||!(await store.get('tasks',item.taskId))?.prepared)){
  const h=c.execution_payload.calendar_hold;const tm=h&&/T(\d{2}:\d{2})/.exec(h.start)?.[1];
  if(h&&(tm||h.location)&&h.start.slice(0,10)===item.deadline)await updateTask(store,item.taskId,{...(tm?{dueTime:tm}:{}),...(h.location?{location:h.location.slice(0,160)}:{})}).catch(()=>null);
  await store.update('tasks',item.taskId,{prepared:{actionType:c.action_type,member:c.family_member,work:c.ai_work_completed,blocker:c.missing_blocker,confidence:c.confidence_score,payload:c.execution_payload}}).catch(()=>null);
 }
 return {card_id:c.card_id,family_member:c.family_member,action_type:c.action_type,urgency:item.light,hard_deadline:c.hard_deadline,card_headline:item.title,ai_work_completed:c.ai_work_completed,execution_payload:c.execution_payload,confidence_score:c.confidence_score,missing_blocker:c.missing_blocker,taskId:item.taskId,area:item.domain,when:item.when,already:item.already,linkedFrom:item.linkedFrom||null};
}
