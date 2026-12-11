// A list of related jobs ("Netball": buy the uniform, sign Ava up, ask Tess's mum) keeps track for her: what's done, what's
// left, and the one thing worth doing next, with the reason. When the jobs on it are done, it says what usually comes next
// (put the training times in the calendar, compare the quotes), so she doesn't have to hold the whole thing in her head.
//
// The rules here always answer. Bear's AI (lib/bear/lists/coach-ai.ts) can give a better answer for an unusual list; it is
// kept against the list as it stood, and used only while the list still looks the same.
import type {Task} from '../domain/types.ts';
import {addDays} from '../domain/dates.ts';
import {isJob} from './router.ts';

export type Stage='learn'|'decide'|'commit'|'pay'|'get'|'other'|'ready';
const ORDER:Record<Stage,number>={learn:0,decide:1,commit:2,pay:3,get:4,other:4,ready:5};
const LEAD=/^(?:(?:and|also|then|plus)\s+)*(?:(?:i|we)\s+(?:also\s+)?)?(?:(?:need|have|got|must|should|want)\s+to\s+|must\s+|gotta\s+|remember\s+to\s+|don[’']?t forget to\s+)?/i;
const STAGES:[RegExp,Stage][]=[
 [/^(?:find out|ask|check|enquire|inquire|research|look (?:into|up|at|for)|google|investigate|e-?mail|ring|call|phone|text|message|talk to|speak to|chat|get in touch|get (?:some |a few |three |3 )?quotes?|find|see if|see whether)\b/i,'learn'],
 [/^(?:compare|pick|choose|decide|measure|work out|plan|try on|try)\b/i,'decide'],
 [/^(?:sign\s+(?:[\w’'-]+\s+){0,2}up|sign up|register|enrol|enroll|join|book|apply|renew|confirm|rsvp|reserve|send (?:out )?(?:the )?(?:[\w’'-]+ )?invit)/i,'commit'],
 [/^(?:pay|transfer)\b/i,'pay'],
 [/^(?:buy|order|get|grab|pick up|borrow|hire|collect)\b/i,'get'],
 [/^(?:pack|label|wrap|make|bake|cook|prepare|set up|decorate|iron|name|clean|wash)\b/i,'ready'],
];
export function stageOf(title:string):Stage{const t=title.trim().replace(LEAD,'');for(const [re,s] of STAGES)if(re.test(t))return s;return 'other';}
// Jobs that wait on someone else's answer: these are worth starting early.
const NEEDS_SOMEONE=/^(?:ask|e-?mail|ring|call|phone|text|message|talk to|speak to|chat|get in touch|get (?:some |a few |three |3 )?quotes?|enquire|inquire|check with)\b/i;

export interface ProgressItem{id:string;title:string;dueAt?:string|null;waiting?:boolean;rank?:number}
export interface DoneItem{id:string;title:string;at:string}
export interface Step{title:string;why:string}
export interface ListProgress{
 tracks:boolean;done:DoneItem[];left:number;total:number;
 next:{taskId:string;title:string;why:string}|null;
 waiting:{taskId:string;title:string}[];
 suggest:Step[];allDone:boolean;by:'bear'|'ai';fresh:boolean;
}
export interface Advice{for:string;next:{title:string;why:string}|null;suggest:Step[];at:string;model:string}
const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const lc=(s:string)=>s.charAt(0).toLowerCase()+s.slice(1);

// A list worth tracking: one of hers (not a view like Night Time or Phone Calls), holding two or more jobs, mostly things to
// do rather than things to buy ("milk, eggs, bread" is a shopping list: ticking it off is the whole story).
export function tracks(open:ProgressItem[],done:DoneItem[],view:boolean):boolean{
 if(view)return false;const all=[...open,...done];if(all.length<2)return false;
 const jobs=all.filter(x=>isJob(x.title)).length;return jobs>=2&&jobs*2>=all.length;
}
// What the list looks like now, for knowing whether advice given earlier still fits.
export const basisOf=(title:string,open:ProgressItem[],done:DoneItem[])=>[norm(title),open.map(x=>norm(x.title)).sort().join('|'),done.map(x=>norm(x.title)).sort().join('|')].join('#');

function why(next:ProgressItem,rest:ProgressItem[],today:string):string{
 const d=next.dueAt;
 if(d&&d<today)return 'It’s overdue, so it comes first.';
 if(d===today)return 'It’s due today, so it comes first.';
 if(d===addDays(today,1))return 'It’s due tomorrow, so it comes first.';
 const s=stageOf(next.title);const later=new Set(rest.map(r=>stageOf(r.title)));const t=next.title.trim().replace(LEAD,'');
 const after=['decide','commit','pay','get','ready'].some(x=>later.has(x as Stage));
 if(s==='learn'&&NEEDS_SOMEONE.test(t))return after?'Start here: it needs someone else’s answer, which can take a while, and what they say may change the rest of the list.':'It needs someone else’s answer, which can take a while, so it’s worth starting early.';
 if(s==='learn')return after?'Start here: what you find out may change the rest of the list.':'Worth finding out first.';
 if(s==='decide')return after?'Decide this first, then the rest can go ahead.':'Once this is decided, the list is done.';
 if(s==='commit'&&(later.has('get')||later.has('pay')||later.has('ready')))return 'Lock this in before buying anything: once it’s confirmed, you’ll know what’s needed.';
 if(s==='commit')return 'Lock this in: places and times can fill up.';
 if(s==='pay'&&(later.has('get')||later.has('ready')))return 'Sort the payment, then the rest.';
 if(!rest.length)return 'The last thing on this list.';
 if(s==='ready')return 'Leave this until the rest is sorted.';
 return 'Next on the list.';
}

// The one thing to do next: anything due now first, then what the rest depends on (finding out, deciding, signing up), then
// her own order. Jobs waiting on someone else are set aside and named, not suggested.
export function nextOf(open:ProgressItem[],today:string):{taskId:string;title:string;why:string}|null{
 const can=open.filter(x=>!x.waiting);if(!can.length)return null;
 const soon=addDays(today,1);
 const key=(x:ProgressItem)=>[x.dueAt&&x.dueAt<=soon?0:1,ORDER[stageOf(x.title)],x.dueAt||'9999-12-31',x.rank??0];
 const sorted=[...can].sort((a,b)=>{const ka=key(a),kb=key(b);for(let i=0;i<ka.length;i++){if(ka[i]<kb[i])return -1;if(ka[i]>kb[i])return 1;}return 0;});
 const n=sorted[0];return {taskId:n.id,title:n.title,why:why(n,open.filter(x=>x.id!==n.id),today)};
}

const SPORTY=/\b(?:netball|footy|football|soccer|afl|auskick|rugby|league|cricket|basketball|hockey|tennis|swim\w*|nippers|athletics|gymnastics|dance|ballet|karate|taekwondo|judo|kendo|martial|softball|baseball|tee[- ]?ball|volleyball|touch|oztag|water polo|rowing|sailing|surf\w*|climbing|skating|cycling|bmx|triathlon|cross country|piano|guitar|violin|drums|music|singing|choir|drama|art|coding|chess|tutoring|lessons?|classes|club|team|squad|scouts|cubs|joeys|guides|brownies|cadets)\b/i;
// What usually comes next once something on the list is done, when it isn't on the list already. At most two, never one she
// said she doesn't need.
export function gaps(listTitle:string,open:ProgressItem[],done:DoneItem[],dismissed:string[]=[]):Step[]{
 const all=[...open,...done];const has=(re:RegExp)=>all.some(x=>re.test(x.title));
 const doneWith=(s:Stage,re?:RegExp)=>done.some(x=>stageOf(x.title)===s&&(!re||re.test(x.title)));
 const subject=listTitle.trim()||'it';const sporty=SPORTY.test(listTitle)||all.some(x=>SPORTY.test(x.title));
 const out:Step[]=[];
 const joined=doneWith('commit',/^(?:sign|register|enrol|enroll|join|apply)/i);
 const booked=doneWith('commit',/^(?:book|reserve)/i);
 if((joined&&sporty||booked)&&!has(/\b(?:calendar|diary|times?|timetable|schedule|fixture|draw)\b/i))
  out.push(joined?{title:`Put the ${lc(subject)} days and times in the calendar`,why:'You’re signed up: with the times in the calendar, you won’t have to keep them in your head.'}
   :{title:`Put the ${lc(subject)} booking in the calendar`,why:'It’s booked: with it in the calendar, you won’t have to keep it in your head.'});
 if(joined&&sporty&&!has(/\b(?:uniform|gear|kit|boots|shoes|bag|equipment|racquet|racket|goggles|leotard|instrument|book|bib|shirt|guard|helmet|spikes|cap)\b/i))
  out.push({title:`Check what ${lc(subject)} needs: uniform, gear or equipment`,why:'Clubs and classes usually send a list once you’re signed up.'});
 if(doneWith('learn',/quote/i)&&!has(/^(?:compare|pick|choose|decide|go with|accept)/i))
  out.push({title:'Compare the quotes and pick one',why:'The quotes are in: choosing one is the next step.'});
 if(done.some(x=>/invit/i.test(x.title))&&!has(/\b(?:rsvp|who[’']?s coming|numbers|guest list|head ?count)\b/i))
  out.push({title:'Keep track of who’s coming',why:'The invites are out: the numbers decide the food and the cake.'});
 const gone=new Set(dismissed.map(norm));
 return out.filter(s=>!gone.has(norm(s.title))).slice(0,2);
}

// Everything together, for one list. Advice from Bear's AI is used only when it was given about this exact list.
export function listProgress(o:{title:string;open:ProgressItem[];done:DoneItem[];today:string;view?:boolean;advice?:Advice|null;dismissed?:string[]}):ListProgress{
 const {title,open,done,today}=o;const tracked=tracks(open,done,!!o.view);
 const empty:ListProgress={tracks:false,done:[],left:open.length,total:open.length,next:null,waiting:[],suggest:[],allDone:false,by:'bear',fresh:true};
 if(!tracked)return empty;
 const waiting=open.filter(x=>x.waiting).map(x=>({taskId:x.id,title:x.title}));
 const gone=new Set((o.dismissed||[]).map(norm));const onList=new Set([...open,...done].map(x=>norm(x.title)));
 const a=o.advice&&o.advice.for===basisOf(title,open,done)?o.advice:null;
 let next=nextOf(open,today);let by:'bear'|'ai'='bear';
 if(a?.next){const hit=open.find(x=>!x.waiting&&norm(x.title)===norm(a.next!.title));
  // A date that's close still comes first, whatever the AI said.
  const urgent=next&&open.find(x=>x.id===next!.taskId)?.dueAt&&open.find(x=>x.id===next!.taskId)!.dueAt!<=addDays(today,1);
  if(hit&&!urgent){next={taskId:hit.id,title:hit.title,why:a.next.why};by='ai';}}
 const rules=gaps(title,open,done,o.dismissed);
 const fromAI=a?a.suggest.filter(s=>!gone.has(norm(s.title))&&!onList.has(norm(s.title))):[];
 const suggest=(fromAI.length?fromAI:rules).slice(0,2);if(fromAI.length)by='ai';
 return {tracks:true,done:[...done].sort((x,y)=>y.at.localeCompare(x.at)),left:open.length,total:open.length+done.length,next,waiting,suggest,allDone:!open.length,by,fresh:!!a};
}

// ---------- from her store ----------
// Ticked-off jobs stay on the list for this long, so she can see what's been done.
export const DONE_DAYS=60;
export const toItem=(t:Task,waiting=false):ProgressItem=>({id:t.id,title:t.title,dueAt:t.dueAt??null,waiting:waiting||t.readiness==='waiting',rank:t.rank??0});
export const toDone=(t:Task):DoneItem=>({id:t.id,title:t.title,at:String(t.updatedAt||t.createdAt||'')});
