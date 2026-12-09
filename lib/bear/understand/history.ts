// What she has already done, read back when she drops something new (Mental Load Relief: elimination and context).
// Two narrow jobs, both conservative:
//  1. Elimination: a one-off job she ticked off in the last three weeks ("Pay the excursion fee") isn't added again. Bear
//     says so and how to add it anyway ("another excursion fee"). Shopping, repeats and anything not one-off are never held back.
//  2. Context: "Book Lily in for another check-up" picks up what last time was (who with, where, when), so she needn't remember.
// Pure apart from one read of done tasks and completions. Nothing is sent, booked or paid.
import type {BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';

export interface Done{task:Task;at:string}

const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const LEAD=/^(?:i\s+)?(?:still\s+)?(?:need to|have to|must|gotta|got to|remember to|dont forget to|should)\s+/;
export const plain=(s:string)=>norm(s).replace(LEAD,'').replace(/\s+(?:today|tomorrow|this week|asap|again)$/,'').trim();

/** Done tasks with when each was finished, most recent first. Demo tasks and list items are left out. */
export async function doneHistory(store:BearStore,now:Date,days:number):Promise<Done[]>{
 const since=new Date(now.getTime()-days*864e5).toISOString();
 const [done,cs]=await Promise.all([store.list('tasks',{where:[{column:'status',value:'done'}],limit:5000}),
  store.list('completions',{orderBy:{column:'completed_at',ascending:false},limit:2000})]);
 const at=new Map<string,string>();for(const c of cs)if(!at.has(c.taskId))at.set(c.taskId,c.completedAt);
 return done.filter(t=>!t.isDemo&&!t.wishlist).map(t=>({task:t,at:at.get(t.id)||t.updatedAt})).filter(d=>d.at>=since&&d.at<=now.toISOString())
  .sort((a,b)=>b.at.localeCompare(a.at));
}

// One-off jobs: once done, saying them again within weeks is far more often a reminder she no longer needs than a new one.
const ONE_OFF=/^(?:pay|sign|return|submit|send|lodge|renew|register|enrol|enroll|rsvp|fill in|fill out|hand in|apply for|cancel)\b/;
export const ELIMINATE_DAYS=21;
// Things that come round every week or month are never held back, however recently the last one was done.
const RECURRING=/\b(?:rent|mortgage|electricity|power|gas|water|phone|mobile|internet|nbn|rates|insurance|childcare|daycare|before school care|after school care|oshc|tuition|lessons?|subscription|credit card|loan|wages?|pay ?slip|super|bins?|weekly|fortnightly|monthly|termly)\b/;

// Learning from her answer: Bear held a job back as already done, and within two weeks she added "another" one. That job
// comes round more often than Bear assumed, so it isn't held back again (for a year; she can see and forget this).
const OVERRIDE=new Set(['the','a','an','another','new','second','next','again','more']);
/** The job without "the", "another", "new"…: "Pay another excursion fee" and "Pay the excursion fee" are the same. */
export const heldKey=(title:string)=>plain(title).split(' ').filter(w=>w&&!OVERRIDE.has(w)).join(' ');
export const HELD_DAYS=14,NOT_HELD_DAYS=365;
export interface Held{key:string;at:string}
export interface NotHeld{key:string;title:string;at:string}
/** Remember that this job was just held back (the last 20, for two weeks), so "another …" afterwards can be read as an answer. */
export function noteHeld(list:Held[]|undefined,title:string,now:Date):Held[]{
 const since=new Date(now.getTime()-HELD_DAYS*864e5).toISOString();const key=heldKey(title);
 return [...(list||[]).filter(h=>h.at>=since&&h.key!==key),{key,at:now.toISOString()}].slice(-20);
}
/** "Pay another excursion fee" soon after Bear held back "Pay the excursion fee": the held one it answers, or null. */
export function overrideOf(title:string,held:Held[]|undefined,now:Date):Held|null{
 const p=plain(title);if(!/\b(?:another|new|second|next|again|more)\b/.test(p))return null;
 const since=new Date(now.getTime()-HELD_DAYS*864e5).toISOString();const key=heldKey(title);
 return (held||[]).find(h=>h.key===key&&h.at>=since)||null;
}
export const notHeldKeys=(list:NotHeld[]|undefined,now:Date)=>{const since=new Date(now.getTime()-NOT_HELD_DAYS*864e5).toISOString();return (list||[]).filter(n=>n.at>=since).map(n=>n.key);};

/** The one done task this exact one-off job matches, finished within ELIMINATE_DAYS; null when none or more than one.
 *  Jobs she showed come round more often (`off`, from heldKey) are never held back. */
export function alreadyDone(title:string,done:Done[],now:Date,off:string[]=[]):Done|null{
 const want=plain(title);if(off.includes(heldKey(title)))return null;if(!ONE_OFF.test(want)||RECURRING.test(want)||/\b(?:another|again|new|second|next|more)\b/.test(want))return null;
 const since=new Date(now.getTime()-ELIMINATE_DAYS*864e5).toISOString();
 const hits=done.filter(d=>d.at>=since&&!d.task.repeat&&!d.task.items?.length&&!(d.task as {billId?:string|null}).billId&&plain(d.task.title)===want);
 return hits.length===1?hits[0]:null;
}

// Words that carry no "what is it" meaning when comparing a new job with a past one.
const GENERIC=new Set('book rebook make get another again appointment appt in for the a an my our to with at of and on new next one time someone some go up check'.split(' '));
const BOOKING=/^(?:book|rebook|make an? (?:appointment|appt|booking)|schedule|arrange|organise|organize)\b|\b(?:another|again|next)\b/;
const naming=(s:string)=>norm(s.replace(/[’']s\b/g,'')).split(' ').filter(w=>w.length>2).map(w=>w.replace(/(?:es|s)$/,''));

export interface PastContext{done:Done;provider:string|null}
/** The most recent done job that this new booking repeats (same kind of thing, and the same person when one is named). */
export function pastContext(title:string,done:Done[],people:string[]):PastContext|null{
 if(!BOOKING.test(plain(title)))return null;
 const names=new Set(people.flatMap(p=>naming(p)));
 const words=naming(title.replace(/check[- ]?ups?/gi,'checkup'));
 const who=words.filter(w=>names.has(w));
 const what=words.filter(w=>!names.has(w)&&!GENERIC.has(w));
 if(!what.length)return null;
 for(const d of done){
  const theirs=new Set(naming(d.task.title.replace(/check[- ]?ups?/gi,'checkup')));
  if(!what.some(w=>theirs.has(w)))continue;
  if(who.length&&!who.every(w=>theirs.has(w)))continue;
  return {done:d,provider:providerOf(`${d.task.title}\n${d.task.notes||''}\n${d.task.location||''}`)};
 }
 return null;
}
// "with Dr Patel at Smile Dental" → "Dr Patel at Smile Dental". Only capitalised names Bear was actually told.
export function providerOf(text:string):string|null{
 const NAME=String.raw`(?:Dr\.?\s+)?[A-Z][\w’'&-]*(?:\s+(?:[A-Z][\w’'&-]*|&))*`;
 const w=new RegExp(String.raw`\bwith\s+(${NAME})`).exec(text),a=new RegExp(String.raw`\bat\s+(?:the\s+)?(${NAME})`).exec(text);
 const parts=[w?.[1],a?.[1]].filter((x):x is string=>!!x&&!/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/.test(x));
 return parts.length?parts.length===2?`${parts[0]} at ${parts[1]}`:parts[0]:null;
}
