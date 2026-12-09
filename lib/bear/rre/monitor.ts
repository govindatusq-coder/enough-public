// When a job is waiting on something outside her control (a delivery, a reply), Bear holds a small contract for it: what it's
// waiting on, when it's expected, the last safe day to switch to another way, and what that other way is. From the contract
// Bear knows ahead of time when to check and when to warn, so the phone can be told in advance (no app opening needed), and
// the top of Drop Bear and the job's page can say where things stand.
//
//   watching  before it's expected: nothing to say
//   overdue   past the expected day, still time: "has it come?"
//   at_risk   the last safe day to switch is today or tomorrow: "switch to … by …" (or "chase it" with no other way)
//   late      past the last safe day: the original date may be missed; say so plainly
// Pure: reads the task, writes nothing. Nothing is chased, bought or sent.
import type {Task} from '../domain/types.ts';
import {addDays,daysBetween} from '../domain/dates.ts';
import {rankPathways} from './model.ts';
import {currentStep,selectedPath,type Plan} from './plan.ts';

export type WaitState='watching'|'overdue'|'at_risk'|'late';
export interface WaitContract{taskId:string;title:string;what:string;kind:'delivery'|'reply';expectedBy:string;outcomeBy:string|null;
 /** The last day another way still gets it done by outcomeBy (null when there's no date to protect). */
 latestSafe:string|null;fallback:{pathwayId:string;label:string;actBy:string}|null;state:WaitState}

/** The contract for a job that is waiting, or null when it isn't. `today` is her local date. */
export function waitContract(t:Pick<Task,'id'|'title'|'status'>&{rre?:Plan|null},today:string):WaitContract|null{
 const p=t.rre;if(!p||t.status!=='open'||!Array.isArray(p.dependencies)||!Array.isArray(p.pathways))return null;   // older or partial plans have nothing to watch
 const dep=p.dependencies.find(d=>d.status==='open'&&d.expectedBy);if(!dep)return null;const step=currentStep(p);
 if(!dep||!dep.expectedBy||step?.kind!=='wait')return null;
 const outcomeBy=p.deadlines.outcome||null;
 const other=rankPathways(p.pathways.filter(x=>x.id!==selectedPath(p).id&&x.feasibility!=='infeasible'))[0]||null;
 // At least a day's margin: buying locally on the morning it's needed is no plan.
 const actBy=other&&outcomeBy?addDays(outcomeBy,-Math.max(1,other.leadDays)):null;
 const fallback=other&&actBy&&actBy>=dep.expectedBy?{pathwayId:other.id,label:other.label,actBy}:null;
 const latestSafe=fallback?fallback.actBy:outcomeBy?addDays(outcomeBy,-1):null;
 const left=latestSafe?daysBetween(today,latestSafe):null;
 const state:WaitState=today<=dep.expectedBy?'watching':left!==null&&left<0?'late':left!==null&&left<=1?'at_risk':'overdue';
 return {taskId:t.id,title:t.title,what:dep.what,kind:dep.kind==='delivery'?'delivery':'reply',expectedBy:dep.expectedBy,outcomeBy,latestSafe,fallback,state};
}

/** The day Bear warns, ahead of time: the day before the last safe day (or that day if it's the day after expected). */
export function warnOn(c:WaitContract):string|null{
 if(!c.latestSafe||c.latestSafe<=c.expectedBy)return null;
 const before=addDays(c.latestSafe,-1);return before>c.expectedBy?before:c.latestSafe;
}

/** What to say about it now, in her words. Null while it's simply being watched. */
export function waitText(c:WaitContract,fmt:(iso:string)=>string):string|null{
 const thing=c.kind==='delivery'?'it hasn’t arrived':'there’s no reply yet';
 if(c.state==='watching')return null;
 if(c.state==='overdue')return `“${c.title}” was expected by ${fmt(c.expectedBy)} and ${thing}. Has it come? Bear’s still watching${c.latestSafe?` until ${fmt(c.latestSafe)}`:''}.`;
 if(c.state==='at_risk')return c.fallback?`“${c.title}”: ${thing}. To still have it by ${fmt(c.outcomeBy!)}, ${lower(c.fallback.label)} by ${fmt(c.fallback.actBy)}.`
  :`“${c.title}”: ${thing}, and ${fmt(c.outcomeBy!)} is close. A quick chase now?`;
 return `“${c.title}”: ${thing}, and it may now miss ${c.outcomeBy?fmt(c.outcomeBy):'its date'}. Want to try another way or move the date?`;
}
const lower=(s:string)=>s.charAt(0).toLowerCase()+s.slice(1);

/** One line for the job's page: what Bear is watching for and what it will suggest if it doesn't come. */
export function watchLine(c:WaitContract,fmt:(iso:string)=>string):string{
 const base=`Bear is watching for this: ${c.kind==='delivery'?'expected':'a reply expected'} by ${fmt(c.expectedBy)}.`;
 return c.fallback?`${base} If ${c.kind==='delivery'?'it hasn’t come':'there’s nothing'} by ${fmt(c.fallback.actBy)}, the other way is to ${lower(c.fallback.label)}${c.outcomeBy?`, still in time for ${fmt(c.outcomeBy)}`:''}.${warnOn(c)?' Bear will check with you the day before.':''}`
  :c.latestSafe?`${base} Bear will check in again before ${fmt(c.latestSafe)}.`:base;
}

/** Notes for the top of Drop Bear about waits that need her, ready for the attention rule to sort. */
export function waitNotices(tasks:(Pick<Task,'id'|'title'|'status'>&{rre?:Plan|null})[],today:string,fmt:(iso:string)=>string){
 const out:{id:string;text:string;taskId:string;kind:'waiting'|'escalate';essential:boolean}[]=[];
 for(const t of tasks){const c=waitContract(t,today);const text=c?waitText(c,fmt):null;if(!c||!text)continue;
  out.push({id:`wait-${t.id}-${c.state}`,text:`🐻 ${text}`,taskId:t.id,kind:c.state==='overdue'?'waiting':'escalate',essential:c.state!=='overdue'&&!!c.outcomeBy});}
 return out;
}
/** "Tue 15 Dec": short, and never ambiguous within the weeks a wait spans. */
export const dayLabel=(iso:string)=>{const d=new Date(`${iso.slice(0,10)}T12:00:00Z`);return new Intl.DateTimeFormat('en-AU',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'}).format(d).replace(',','');};
