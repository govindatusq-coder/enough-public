// Mental Load Relief: how much of a responsibility Bear has taken off her, on the six-level ladder, kept honest.
//   1 Capture    Bear holds it, so she needn't remember it.
//   2 Organise   it's on the right list, with its timing, so she needn't sort or track it.
//   3 Prepare    the thinking and finding is done (call notes, a draft, a checklist); what's left is the doing.
//   4 Transfer   someone else has said yes to owning it (never counted before they accept).
//   5 Complete   it's done on her behalf, with evidence (only through an integration Bear really has).
//   6 Eliminate  it never needed doing (already done, a duplicate, no longer needed).
// Three numbers are tracked apart: the level that would fully relieve her (target), the level Bear can reach today given
// its real capabilities and permissions (feasible), and the level actually reached (achieved). The ladder is not an
// instruction to automate everything: personal things ("ring Mum") stop at Prepare by design. Pure: no store, no AI.
import type {Task} from '../domain/types.ts';
import type {Kind} from '../rre/model.ts';
import {isPrepared} from './prepared.ts';
import {registry,type ActionType,type IntegrationGrants} from '../engine/actions.ts';

export type ReliefLevel=0|1|2|3|4|5|6;
export const LEVEL_NAMES:Record<ReliefLevel,string>={0:'Nothing yet',1:'Captured',2:'Organised',3:'Prepared',4:'Handed over',5:'Done for you',6:'Not needed'};
export type Mechanism='offloading'|'anticipation'|'simplification'|'preparation'|'automation'|'responsibility_transfer'|'elimination'|'reassurance'|'restoration'|'closure';

export interface ReliefAssessment{
 target:ReliefLevel;feasible:ReliefLevel;achieved:ReliefLevel;
 /** achieved ÷ feasible: the proportion of the relief Bear could give today that it has given (1 when feasible is 0). */
 ratio:number;
 mechanisms:Mechanism[];
 /** What is still hers to do, in plain words. Empty only when nothing is. */
 remaining:string[];
 /** Why a higher level isn't reachable today: a missing integration or a choice not to automate. */
 limits:{level:ReliefLevel;reason:string;action?:ActionType}[];
 /** How Bear will know it's finished, and whether it does. */
 closure:{criteria:string;verified:boolean;evidence:string|null};
}

// The outside action that would finish each kind of job, if Bear had it.
const ACTION_FOR:Partial<Record<Kind,ActionType>>={appointment:'book_appointment',bill:'make_payment',acquire:'make_purchase',gifts:'make_purchase',form:'submit_form',call:'contact_provider',followup:'contact_provider'};
// Things that should stay hers, however capable Bear becomes: relationships, care, her own body and judgement.
const PERSONAL=/\b(?:mum|mom|dad|nan|nana|pop|grandma|grandpa|sister|brother|friend|partner|husband|wife|kids?|cuddle|read to|play with|visit|apologi[sz]e|thank|birthday card|exercise|walk|gym|run|sleep|rest|meditat\w*|journal|pray|date night)\b/i;
const OUTCOME:Partial<Record<Kind,string>>={appointment:'A time is booked and in the calendar',bill:'The payment has gone through',acquire:'It’s bought or in the house',gifts:'The gifts are bought',form:'The form is in',call:'The call is made and the answer noted',followup:'They have answered'};

export interface ReliefContext{
 kind?:Kind|null;env?:Record<string,string|undefined>;grants?:IntegrationGrants;
 /** Share Bear: whether the person it was handed to has said yes. */
 handover?:'none'|'proposed'|'asked'|'accepted'|'declined';
 /** Drop Bear found it already done or not needed, so nothing was added. */
 eliminated?:boolean;
 /** Something she said that isn't a job (a feeling, a maybe): kept, with reassurance. */
 note?:boolean;
}

// An in-app share (Share Bear link) on her job: what the other person has said so far. An info share hands nothing over.
// Older rows carry no answer; once accepted, her side marks the job as waiting on them, which still tells.
function shareAnswer(task:Task):ReliefContext['handover']{
 const s=task.sharedOut;if(!s||s.mode==='info')return undefined;
 if(s.status==='accepted'||s.status==='done'||!s.status&&task.readiness==='waiting')return 'accepted';
 if(s.status==='declined')return 'declined';
 return 'asked';
}

export function assessRelief(task:Task|null,ctx:ReliefContext={}):ReliefAssessment{
 if(ctx.eliminated)return {target:6,feasible:6,achieved:6,ratio:1,mechanisms:['elimination','reassurance'],remaining:[],limits:[],closure:{criteria:'Already done or not needed',verified:true,evidence:'A matching job was already ticked off'}};
 if(!task)return {target:1,feasible:1,achieved:ctx.note?1:0,ratio:ctx.note?1:0,mechanisms:ctx.note?['offloading','reassurance']:[],remaining:[],limits:[],closure:{criteria:'Kept in her words; nothing to do',verified:!!ctx.note,evidence:null}};
 const plan=task.rre||null;const kind:Kind=ctx.kind||plan?.kind||'general';
 const env=ctx.env||{};const caps=registry(env,ctx.grants);
 const owner=task.understood?.owner;
 const handover=ctx.handover||shareAnswer(task);
 const wantsHandover=!!(owner&&owner.kind!=='child'||task.sharedOut||task.delegation||handover&&handover!=='none');
 const personal=!wantsHandover&&PERSONAL.test(task.title);
 // A shopping item is relieved once it's on the list she'll see in the shop: nothing to prepare.
 const listItem=!!task.items?.length||(kind==='acquire'||kind==='general')&&task.title.trim().split(/\s+/).length<=3&&!/^(?:book|call|ring|pay|email|text|fix|organise|organize|sign|send|renew|find|ask|check)\b/i.test(task.title);
 const action=ACTION_FOR[kind]||null;
 const limits:ReliefAssessment['limits']=[];

 // Target: what would fully relieve her.
 let target:ReliefLevel=listItem&&!wantsHandover?2:action&&!personal?5:wantsHandover?4:3;
 if(wantsHandover&&target<4)target=4;
 if(kind==='aspiration')target=2;
 if(personal&&target>3&&!wantsHandover){target=3;}
 if(personal)limits.push({level:5,reason:'This is personal, so Bear gets it ready and leaves the doing to you.'});

 // Feasible: what Bear can actually reach today.
 let feasible:ReliefLevel=target;
 if(target===5&&action){const c=caps.find(x=>x.actionType===action);
  if(!c?.available){feasible=wantsHandover?4:3;limits.push({level:5,action,reason:c?.state==='REQUIRES_CONFIGURATION'?'Bear has this built but it isn’t switched on.':c?.state==='REQUIRES_INTEGRATION'?'Bear would need you to connect an account first.':'Bear can’t do this itself yet (no booking, payment, form or calling integration).'});}}
 if(target===4&&handover==='declined'){feasible=3;limits.push({level:4,reason:'They said no, so it’s still yours.'});}

 // Achieved: from what has really happened.
 const prepared=isPrepared(task);
 const organised=!!(task.listId||task.dueAt||plan);
 const accepted=handover==='accepted'||task.delegation?.status==='ACCEPTED'||task.delegation?.status==='COMPLETED';
 const evidence=(task as {completion?:{evidence?:{verifiedAt:string|null;source:string}|null}}).completion?.evidence||null;
 let achieved:ReliefLevel=1;
 if(organised)achieved=2;
 if(prepared)achieved=3;
 if(accepted)achieved=4;
 if(plan?.execution.state==='completed'&&evidence?.verifiedAt&&target===5&&feasible===5)achieved=5;
 if(achieved>feasible)achieved=feasible;

 const mechanisms:Mechanism[]=['offloading'];
 if(organised)mechanisms.push('simplification');
 if(prepared)mechanisms.push('preparation');
 if(plan?.deadlines?.action||task.remind?.on)mechanisms.push('anticipation');
 if(accepted)mechanisms.push('responsibility_transfer');
 if(task.status==='done')mechanisms.push('closure');

 const remaining:string[]=[];
 if(task.status!=='done'){
  const steps=plan?.pathways?.find(x=>x.id===plan.selected)?.steps||[];
  const left=steps.slice(plan?.stepIndex||0).filter(s=>s.who==='you'&&s.kind!=='confirm').map(s=>s.text);
  const who=task.sharedOut?.to||owner?.who||null;
  if(wantsHandover&&!accepted)remaining.push(handover==='asked'&&who?`Wait for ${who} to say yes`:handover==='declined'?'It’s back with you':who?`Ask ${who} and wait for a yes`:'Hand it over and wait for a yes');
  remaining.push(...(left.length?left:[task.title]));
 }
 const verified=task.status==='done'&&(!!evidence?.verifiedAt||plan?.execution.state==='completed');
 return {target,feasible,achieved,ratio:feasible?Math.round(achieved/feasible*100)/100:1,mechanisms,remaining:[...new Set(remaining)].slice(0,4),limits,
  closure:{criteria:plan?.outcome||OUTCOME[kind]||'You say it’s done',verified,evidence:task.status==='done'?(evidence?.source||'You said it was done'):null}};
}
