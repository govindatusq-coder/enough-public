import {todayISO} from '../domain/dates.ts';
import type {BearStore} from '../store/store.ts';
import {responsibilityView} from '../engine/view.ts';
import {standingFor} from '../engine/standing.ts';
import {currentStep,selectedPath,statusLabel,statusOf} from '../rre/plan.ts';
import {viewOf} from '../agent/service.ts';
import {assessRelief,LEVEL_NAMES} from '../relief/levels.ts';

// One responsibility, every part of Bear that holds a piece of it, in one read-only record. Today the pieces live in
// separate places: the engine (state and its log), the resolution plan (rre), the agent card, how Drop Bear understood
// it, a hand-over (Share Bear), what was prepared, and the relief ladder. This puts them side by side, so a person, a
// support check or a test can see the whole of it at once.
//
// Read-only on purpose: it never builds or refreshes a plan, never starts an agent and never writes. A part that has
// not been made yet is null, rather than being made here. It does not replace the separate stores (no event bus):
// each part keeps its own owner and its own writes.
export async function responsibilityState(store:BearStore,id:string,now=new Date(),env:Record<string,string|undefined>=process.env){
 const engine=await responsibilityView(store,id,now);if(!engine)return null;
 const t=(await store.get('tasks',id))!;
 const profile=(await store.list('profiles',{limit:1}))[0];const today=todayISO(profile?.lifeRhythm?.timezone||'Australia/Sydney',now);
 const p=t.rre||null;
 const plan=p?(()=>{const s=statusOf(p,t.status,today);const step=currentStep(p);return {kind:p.kind,outcome:p.outcome,status:s,statusText:statusLabel[s],
  way:selectedPath(p).label,chosenBy:p.chosenBy,step:step?{label:step.text,who:step.who}:null,
  waitingOn:p.dependencies.filter(d=>d.status==='open').map(d=>({kind:d.kind,what:d.what,expectedBy:d.expectedBy||null})),
  deadline:p.deadlines.outcome||null,builtAt:p.builtAt};})():null;
 const a=viewOf(t);
 const agent=a?{workflow:a.workflow,milestone:a.milestone,status:a.status,next:a.next?.label||null,question:a.question?.text||null,questionsLeft:a.questionsLeft,evidence:a.evidence,
  handoffs:a.handoffs.map(h=>({route:h.route,state:h.state,label:h.label,at:h.at}))}:null;
 const u=t.understood||null;
 const understood=u?{labels:u.labels,waitingFor:u.condition,owner:u.owner,unsureDate:u.unsureDate,tentative:u.tentative,repeats:u.repeats??null}:null;
 const handover=t.sharedOut?{direction:'out' as const,to:t.sharedOut.to,mode:t.sharedOut.mode,answer:t.sharedOut.status||null}
  :t.sharedIn?{direction:'in' as const,from:t.sharedIn.from,mode:t.sharedIn.mode,answer:null}
  :t.delegation?{direction:'out' as const,to:t.delegation.to,mode:'action' as const,answer:t.delegation.status}:null;
 const pr=t.prepared;
 const prepared={items:engine.prepared,
  draft:pr?{actionType:pr.actionType,work:pr.work,blocker:pr.blocker,has:Object.entries(pr.payload).filter(([,v])=>v!=null).map(([k])=>k)}:null,
  plan:p?.execution.prepared?{kind:p.execution.prepared.kind,title:p.execution.prepared.title}:null,
  form:t.preparedForm?{filled:t.preparedForm.filled.length,total:t.preparedForm.total,needsDecision:t.preparedForm.needsDecision.length}:null};
 const r=assessRelief(t,{env});
 const relief={achieved:r.achieved,level:LEVEL_NAMES[r.achieved],feasible:r.feasible,remaining:r.remaining,closure:r.closure};
 const pattern=engine.pattern;const standing=standingFor(profile?.standingPermissions,'create_calendar_event',pattern,now,env);
 return {id:t.id,title:t.title,taskStatus:t.status,dueDate:t.dueAt,
  engine:{state:engine.state,statusText:engine.statusText,nextAction:engine.nextAction,verification:engine.verification,events:engine.events,plan:engine.plan},
  plan,agent,understood,handover,prepared,relief,
  permissions:{calendarWithoutAsking:standing?{until:standing.expiresAt}:null}};
}
export type ResponsibilityState=NonNullable<Awaited<ReturnType<typeof responsibilityState>>>;
