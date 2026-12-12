// Sign-ups the rules don't recognise ("Ava wants to try kendo", "Ruby keeps asking about horse riding", "something active for
// Max on Saturdays"): Bear's AI is asked one plain question, is this signing someone up for a sport, lesson, club or care? The
// answer is kept on the task with the wording it was about, so each job is asked about once, and again only if she rewords it.
//
// The rules (lib/bear/rre/signup.ts) still come first: when they already know it's a sign-up, or it's plainly something else
// (a bill, a booking, a call, gifts, paperwork, a plain "Buy milk"), nothing is sent. With no AI, or when it fails or takes too
// long, the rules stand exactly as before. The AI can only add a sign-up, never take one away.
import type {AIInference,Task} from '../domain/types.ts';
import type {StructuredModelProvider} from '../ai/provider.ts';
import {stamp,type BearStore} from '../store/store.ts';
import {kindOf} from './model.ts';
import {isPaperwork,isSignUp,signUpKey} from './signup.ts';
import {flags} from '../flags.ts';
import {modelFor} from '../ai/models.ts';

// A yes/no question about one short note: a small, fast, cheap model is plenty. BEAR_SIGNUP_MODEL changes it.
export const SIGNUP_AI_MODEL=()=>modelFor('cheap',process.env,'BEAR_SIGNUP_MODEL');

// Only jobs the rules would plan as shopping, a plain to-do, a chore, a someday goal or a form are worth asking about.
const MAY_BE=new Set(['acquire','general','chore','aspiration','form']);
// Someone it could be for, or a word about doing something regularly. "Buy milk" and "Clean the gutters" have neither.
const SOMEONE=/\b(?:daughter|son|kids?|child(?:ren)?|girls?|boys?|twins|eldest|youngest|middle one|little one|toddler|bub|baby|teen|teenager|her|him|them|they|me|myself|I|we|us)\b/i;
const DOING=/\b(?:play(?:s|ing)?|try(?:ing)?|tries|start(?:s|ing)?|learn(?:s|ing)?|join(?:s|ing)?|do(?:es|ing)?|take up|taking up|into|lessons?|classes?|clubs?|teams?|squads?|sports?|activit(?:y|ies)|hobby|hobbies|season|term|enrol\w*|enroll\w*|sign\w*|register\w*|trials?|try ?outs?|camps?|programs?|programmes?|courses?|active|keen on|asking about|interested in)\b/i;
const capitalisedAfterFirst=(s:string)=>s.trim().split(/\s+/).slice(1).some(w=>/^[A-Z][a-z’'-]+[?!.,;:]*$/.test(w));
// A name leading the note: "Ava wants kendo", "Max keeps asking about kendo".
const NAME_FIRST=/^\s*[A-Z][a-z’'-]+\s+(?:wants?|needs?|keeps?|is|has|would|loves?|likes?|asked|asks|could|should|might|reckons|said)\b/;

export function worthAsking(t:Pick<Task,'title'|'status'>&{sorted?:{originalInput?:string}|null;signUp?:Task['signUp']},children:string[]=[]):boolean{
 if(t.status!=='open')return false;
 const original=t.sorted?.originalInput||'';const text=`${t.title} ${original}`;
 if(t.signUp&&t.signUp.for===signUpKey(t))return false;// already asked about this wording
 if(isSignUp(t.title,original)||isPaperwork(text))return false;
 if(!MAY_BE.has(kindOf(t.title,original,null)))return false;
 const named=children.some(c=>c&&new RegExp(`\\b${c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`,'i').test(text));
 return named||SOMEONE.test(text)||DOING.test(text)||capitalisedAfterFirst(t.title)||capitalisedAfterFirst(original)||NAME_FIRST.test(t.title)||NAME_FIRST.test(original);
}

export const SIGNUP_AI_SCHEMA={type:'object',additionalProperties:false,required:['isSignUp','activity','forWhom'],properties:{
 isSignUp:{type:'boolean'},
 activity:{type:['string','null'],description:'The activity, in a few plain lower-case words as a parent would search for it ("kendo", "swimming lessons", "after school care"). Never a person’s name. Null when it is not a sign-up, or no activity is named.'},
 forWhom:{type:['string','null'],description:'Who it is for, in her own words ("Ava", "my son", "the kids", "me"). Null if not said.'}}};
export const SIGNUP_AI_PROMPT=`You help Bear, an assistant for busy Australian families, decide one thing about a single to-do someone wrote.

Is she asking to sign someone up for an ongoing activity, or to find out how to join one? That means a sport, club, team, squad, lessons, classes, tutoring, a holiday or vacation program, playgroup, Scouts or Guides, or before or after school care. It counts however it is said, including indirectly: "Ava wants to try kendo", "get Max into something active on Saturdays", "Ruby keeps asking about horse riding", "swim for the twins", "time Leo started piano", "kendo?" next to a child's name. It can be for herself too ("I should finally do pilates").

It is not a sign-up when it is about an activity someone already does (gear, uniforms, fees, games, matches, the draw, photos, lifts, training times, fundraisers, canteen or duty rosters), buying a product, a one-off appointment or booking, enrolling at a school, kindy or day care, a bill, a form to sign, or a party or event. If you are not reasonably sure, answer false.

Answer only about the words given. Do not invent an activity that is not mentioned.`;

// Who it's for, as names: "Ava and Max" -> Ava, Max; "my son" -> nothing.
const whoWords=(w:string|null)=>(w||'').split(/[\s,&]+/).filter(x=>x.length>1&&!/^(?:my|our|the|kids?|sons?|daughters?|children|child|twins|both|me|myself|and|her|his|him|them|girls?|boys?|eldest|youngest)$/i.test(x));
const clip=(s:unknown,n:number)=>typeof s==='string'&&s.trim()?s.replace(/\s+/g,' ').trim().slice(0,n):null;
// The activity goes into a web search, so it must never carry a name: anything naming a family member, whoever it's for, or a
// word she wrote with a capital (a name Bear may not know yet), or longer than a few words, is dropped (the search then asks
// about a local club or activity in general). A capitalised activity of her own ("Auskick") is kept when it is all there is.
function safeActivity(a:string|null,names:string[],capitals:string[]):string|null{
 if(!a)return null;const lower=a.toLowerCase();const words=lower.split(' ');
 const has=(w:string)=>!!w&&w.length>1&&words.includes(w.toLowerCase());
 if(names.some(n=>n.split(/\s+/).some(has)))return null;
 // A word she capitalised (a name, or "Saturday") only counts when it sits beside the activity: "kendo with ava".
 if(words.length>1&&capitals.some(has))return null;
 if(words.length>5||/[@\d]{3,}|https?:/.test(lower))return null;
 return lower;
}

// Asks once about this job's wording and keeps the answer on the task. Returns the updated task, or null when it didn't ask
// (not worth asking, no AI, already asked) or the AI failed (then nothing is stored, so it can be asked again later).
export async function judgeSignUp(store:BearStore,provider:StructuredModelProvider|null,task:Task,now:Date,opts:{children?:string[];names?:string[];timeoutMs?:number}={}):Promise<Task|null>{
 if(!provider||!flags.signUpAI()||!worthAsking(task,opts.children||[]))return null;
 const text=[task.title,task.sorted?.originalInput&&task.sorted.originalInput!==task.title?`(in her words: ${task.sorted.originalInput})`:''].filter(Boolean).join(' ').slice(0,600);
 const started=Date.now();
 try{
  const capitals=[task.title,task.sorted?.originalInput||''].flatMap(x=>x.split(/[^A-Za-z’'-]+/).filter(w=>/^[A-Z][a-z’'-]+$/.test(w)));
 const r=await provider.extract({schema:SIGNUP_AI_SCHEMA,system:SIGNUP_AI_PROMPT,text,images:[],documents:[],maxOutputTokens:4000,effort:'medium',timeoutMs:opts.timeoutMs??15000,maxRetries:0,model:SIGNUP_AI_MODEL()});
  const o=(r.output||{}) as {isSignUp?:unknown;activity?:unknown;forWhom?:unknown};
  if(typeof o.isSignUp!=='boolean')throw new Error('invalid_output');
  const verdict={is:o.isSignUp,activity:o.isSignUp?safeActivity(clip(o.activity,40),[...(opts.names||[]),...whoWords(clip(o.forWhom,40))],capitals):null,forWhom:o.isSignUp?clip(o.forWhom,40):null,for:signUpKey(task),at:now.toISOString(),model:r.model};
  await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'SignUpCheck',provider:r.provider,model:r.model,promptHash:'signup-ai-1',rawOutput:{isSignUp:verdict.is},latencyMs:r.latencyMs,usage:r.usage??null,ok:true,error:null})).catch(()=>null);
  // The wording may have changed while it was asking: only keep the answer if it is still about the same words.
  const cur=await store.get('tasks',task.id);if(!cur||signUpKey(cur)!==verdict.for)return null;
  return await store.update('tasks',task.id,{signUp:verdict});
 }catch(e){
  const err=e as {kind?:string;name?:string};
  await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'SignUpCheck',provider:provider.name,model:SIGNUP_AI_MODEL(),promptHash:'signup-ai-1',rawOutput:null,latencyMs:Date.now()-started,ok:false,error:`signup_check_failed: ${err.kind||err.name||'error'}`})).catch(()=>null);
  return null;
 }
}

// Several at once (a drop with a few jobs in it), side by side so the wait is one answer long, not several.
export async function judgeSignUps(store:BearStore,provider:StructuredModelProvider|null,tasks:Task[],now:Date,opts:{children?:string[];names?:string[];timeoutMs?:number;max?:number}={}):Promise<number>{
 if(!provider)return 0;
 const ask=tasks.filter(t=>worthAsking(t,opts.children||[])).slice(0,opts.max??6);
 const done=await Promise.all(ask.map(t=>judgeSignUp(store,provider,t,now,opts).catch(()=>null)));
 return done.filter(Boolean).length;
}
