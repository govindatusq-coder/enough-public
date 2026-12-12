// Bear's AI looks over a list of related jobs the way a capable friend would: of what's left, which one first and why, and
// up to two things that usually come next and aren't on the list yet. The rules (progress.ts) always answer first; this is
// asked about a list once for how it stands, and again only when something on it changes. The answer is kept on her profile
// against the list as it stood, so a changed list goes back to the rules until it's asked about again.
//
// Nothing is sent, booked or bought: Bear only suggests. A suggestion is never added to her list unless she taps Add.
import type {AIInference,Profile} from '../domain/types.ts';
import type {StructuredModelProvider} from '../ai/provider.ts';
import {stamp,type BearStore} from '../store/store.ts';
import {ensureProfile} from '../services/profile.ts';
import {flags} from '../flags.ts';
import {basisOf,type Advice,type DoneItem,type ProgressItem} from './progress.ts';
import {modelFor} from '../ai/models.ts';

// A short look over a handful of jobs: the small, fast, cheap model is plenty. BEAR_COACH_MODEL changes it.
export const COACH_AI_MODEL=()=>modelFor('cheap',process.env,'BEAR_COACH_MODEL');
export const COACH_AI_SCHEMA={type:'object',additionalProperties:false,required:['next','why','suggest'],properties:{
 next:{type:['string','null'],description:'Exactly the wording of one job from the "Still to do" list that is best done next. Null only when nothing is left to do.'},
 why:{type:['string','null'],description:'One short, plain sentence (under 25 words) on why that one comes first, in Australian English. No exclamation marks.'},
 suggest:{type:'array',maxItems:2,description:'Up to two jobs that are usually needed next and are not on the list in any wording. Empty when nothing obvious is missing.',items:{type:'object',additionalProperties:false,required:['title','why'],properties:{
  title:{type:'string',description:'A short job starting with a doing word, in her style ("Put the training times in the calendar").'},
  why:{type:'string',description:'One short, plain sentence on why, in Australian English.'}}}}}};
export const COACH_AI_PROMPT=`You help Bear, an assistant for busy Australian parents, keep track of a list of related jobs so the parent doesn't have to hold it all in their head.
You are given the list's name, what is already done and what is still to do (with due dates and anything waiting on someone else).
1. Pick the one job from "Still to do" that is best done next. Think about what the others depend on: finding something out or asking someone usually comes before deciding, signing up or booking comes before paying and buying gear, and anything due soon comes first. Never pick one marked waiting. Copy its wording exactly.
2. Say why in one short, warm, plain sentence.
3. Suggest at most two jobs that usually come next for this kind of thing and are missing from the list (for example, after signing up for a sport: put the training and game times in the calendar; after getting quotes: compare them and pick one). Only suggest what a parent would genuinely need; when in doubt, suggest nothing. Never suggest anything already done or on the list, never anything that spends money without her say, and never anything about another person's private details.
Use Australian English. Use only what is given; do not invent names, dates or places.`;

const clip=(s:unknown,n:number)=>typeof s==='string'&&s.trim()?s.replace(/\s+/g,' ').trim().slice(0,n):null;
const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const lines=(xs:string[])=>xs.length?xs.map(x=>`- ${x}`).join('\n'):'(none)';

// Asks about one list as it stands now and keeps the answer. Returns the advice, or null when it didn't ask (no AI, switched
// off, nothing to ask about, already asked about this exact list) or the AI failed (nothing is kept, so it can ask again).
export async function coachList(store:BearStore,provider:StructuredModelProvider|null,list:{id:string;title:string},open:ProgressItem[],done:DoneItem[],now:Date,opts:{timeoutMs?:number;profile?:Profile}={}):Promise<Advice|null>{
 if(!provider||!flags.listCoachAI())return null;
 if(!open.length&&!done.length)return null;
 const basis=basisOf(list.title,open,done);
 const profile=opts.profile??await ensureProfile(store);
 if(profile.listCoach?.[list.id]?.advice?.for===basis)return null;
 const text=[`List: ${list.title}`,`Done:\n${lines(done.map(d=>d.title))}`,
  `Still to do:\n${lines(open.map(o=>`${o.title}${o.dueAt?` (due ${o.dueAt})`:''}${o.waiting?' (waiting on someone else)':''}`))}`,
  `Today: ${now.toISOString().slice(0,10)}`].join('\n\n').slice(0,3000);
 const started=Date.now();
 try{
  const r=await provider.extract({schema:COACH_AI_SCHEMA,system:COACH_AI_PROMPT,text,images:[],documents:[],maxOutputTokens:4000,effort:'medium',timeoutMs:opts.timeoutMs??15000,maxRetries:0,model:COACH_AI_MODEL()});
  const o=(r.output||{}) as {next?:unknown;why?:unknown;suggest?:unknown};
  if(!('next' in o)||!Array.isArray(o.suggest))throw new Error('invalid_output');
  // Only a job that's really on the list, and not one waiting on someone, can be "next".
  const pick=clip(o.next,160);const hit=pick?open.find(x=>!x.waiting&&norm(x.title)===norm(pick)):null;const why=clip(o.why,200);
  const have=new Set([...open,...done].map(x=>norm(x.title)));
  const suggest=(o.suggest as unknown[]).map(x=>x as {title?:unknown;why?:unknown}).map(x=>({title:clip(x.title,80),why:clip(x.why,200)}))
   .filter((x):x is {title:string;why:string}=>!!x.title&&!!x.why&&!have.has(norm(x.title))&&!/https?:|@|\$\s?\d/.test(x.title)).slice(0,2)
   .map(x=>({title:x.title.charAt(0).toUpperCase()+x.title.slice(1).replace(/[.!]+$/,''),why:x.why}));
  const advice:Advice={for:basis,next:hit&&why?{title:hit.title,why}:null,suggest,at:now.toISOString(),model:r.model};
  await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'ListCoach',provider:r.provider,model:r.model,promptHash:'list-coach-1',rawOutput:{next:!!advice.next,suggest:suggest.length},latencyMs:r.latencyMs,usage:r.usage??null,ok:true,error:null})).catch(()=>null);
  // Read again just before saving: another list may have been coached meanwhile.
  const fresh=await ensureProfile(store);const coach={...(fresh.listCoach||{})};
  coach[list.id]={...(coach[list.id]||{}),advice};
  await store.update('profiles',fresh.id,{listCoach:coach});
  return advice;
 }catch(e){
  const err=e as {kind?:string;name?:string};
  await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'ListCoach',provider:provider.name,model:COACH_AI_MODEL(),promptHash:'list-coach-1',rawOutput:null,latencyMs:Date.now()-started,ok:false,error:`list_coach_failed: ${err.kind||err.name||'error'}`})).catch(()=>null);
  return null;
 }
}

// She said a suggested next step isn't needed: it isn't suggested for this list again.
export async function dismissStep(store:BearStore,listId:string,title:string){
 const p=await ensureProfile(store);const coach={...(p.listCoach||{})};const cur=coach[listId]||{};
 const dismissed=[...new Set([...(cur.dismissed||[]),title.slice(0,80)])].slice(-30);
 coach[listId]={...cur,dismissed};await store.update('profiles',p.id,{listCoach:coach});
}
