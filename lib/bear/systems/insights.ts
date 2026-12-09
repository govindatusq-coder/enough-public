// Proactive Help, Phase 3: measuring whether it helps, and testing changes fairly.
//
// Analytics: every step is already recorded as a `proactive` behaviour event (help_planned when a notification is lined up,
// help_opened, help_sort, help_remember, help_done, help_later, help_irrelevant, help_more, help_less), with the system, the
// kind of moment, the knowledge level and her engagement state. helpFunnel() turns them into rates. It measures relief
// (accepted, kept, already sorted) and annoyance (not relevant, less like this, ignored), never time in the app.
//
// Experiments: arms are assigned deterministically per person (the same person always gets the same arm), and recorded on
// every event so results can be compared. As with the engine conditions (lib/bear/adaptive/flags.ts), nobody is enrolled
// unless the team switches an experiment on with BEAR_EXPERIMENTS; production stays on "control" otherwise.
import type {BehaviourEvent} from '../domain/types.ts';

export const EXPERIMENTS={
 // When a notification goes: at the start of the window she chose, or an hour into it.
 help_window:['control','later'],
} as const;
export type ExperimentName=keyof typeof EXPERIMENTS;
function hash(s:string){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
export function armOf<N extends ExperimentName>(name:N,userId:string,env:Record<string,string|undefined>=typeof process!=='undefined'?process.env:{}):typeof EXPERIMENTS[N][number]{
 const on=(env.BEAR_EXPERIMENTS||'').split(',').map(x=>x.trim()).includes(name);
 const arms=EXPERIMENTS[name];if(!on||!userId)return arms[0];
 return arms[hash(`${name}:${userId}`)%arms.length];
}

export interface Funnel{planned:number;opened:number;accepted:number;kept:number;done:number;later:number;irrelevant:number;more:number;less:number;
 openRate:number|null;helpRate:number|null;annoyRate:number|null;
 by:Record<string,{planned:number;helped:number;annoyed:number}>}
const rate=(a:number,b:number)=>b?Math.round(a/b*100)/100:null;
// `by` groups by system, kind of moment (cycle), knowledge level, engagement state and experiment arm, e.g. "knowledge:general".
export function helpFunnel(events:Pick<BehaviourEvent,'type'|'detail'>[]):Funnel{
 const f:Funnel={planned:0,opened:0,accepted:0,kept:0,done:0,later:0,irrelevant:0,more:0,less:0,openRate:null,helpRate:null,annoyRate:null,by:{}};
 for(const e of events){if(e.type!=='proactive')continue;const d=e.detail as Record<string,string|undefined>;const ev=d.event||'';if(!ev.startsWith('help_'))continue;
  const k=ev.slice(5);
  if(k==='planned')f.planned++;else if(k==='opened'||k==='show')f.opened++;else if(k==='sort')f.accepted++;else if(k==='remember')f.kept++;
  else if(k==='done')f.done++;else if(k==='later')f.later++;else if(k==='irrelevant')f.irrelevant++;else if(k==='more')f.more++;else if(k==='less')f.less++;
  const helped=['sort','remember','done'].includes(k)?1:0,annoyed=['irrelevant','less'].includes(k)?1:0;
  for(const g of ['system','cycle','knowledge','engagement','arm']){const v=d[g];if(!v)continue;const key=`${g}:${v}`;const b=f.by[key]||(f.by[key]={planned:0,helped:0,annoyed:0});
   if(k==='planned')b.planned++;b.helped+=helped;b.annoyed+=annoyed;}
 }
 f.openRate=rate(f.opened,f.planned);f.helpRate=rate(f.accepted+f.kept+f.done,f.planned);f.annoyRate=rate(f.irrelevant+f.less,f.planned);
 return f;
}

// ---------- the owner's summary across everyone (counts only) ----------
// What the owner sees about Proactive Help as a whole: how many people use it, how often what Bear lined up was opened, helped
// or wasn't wanted, by kind of help, and how the timing test is going. Counts and rates only: never a name, a task, a fact or
// anything about a family. The experiment readout says plainly when there isn't enough to tell yet.
export interface OwnerPerson{userId:string;on:boolean;notify:string;engagement:string|null;learnedTime:boolean;outlook:'on'|'off'|null}
export interface OwnerEvent{userId:string;detail:Record<string,unknown>}
export interface OwnerInference{ok:boolean;found:boolean;inputTokens:number;outputTokens:number}
export const EXPERIMENT_MIN=100;
const tally=<T extends string>(xs:T[])=>xs.reduce((a,x)=>(a[x]=(a[x]||0)+1,a),{} as Record<string,number>);
export function ownerSummary(i:{people:OwnerPerson[];events:OwnerEvent[];gifts:OwnerInference[];names?:Record<string,string>;from:string;to:string}){
 const on=i.people.filter(p=>p.on);
 const funnel=helpFunnel(i.events.map(e=>({type:'proactive' as const,detail:e.detail})));
 const ev=(name:string)=>i.events.filter(e=>e.detail.event===name);
 const bySystem=Object.entries(funnel.by).filter(([k])=>k.startsWith('system:')).map(([k,b])=>({system:k.slice(7),name:i.names?.[k.slice(7)]||k.slice(7),...b,
  helpRate:rate(b.helped,b.planned),annoyRate:rate(b.annoyed,b.planned)})).sort((a,b)=>b.planned-a.planned).slice(0,20);
 // The timing test: per arm, people and notifications lined up, and what came of them.
 const arms=EXPERIMENTS.help_window.map(arm=>{const es=i.events.filter(e=>(e.detail.arm||'control')===arm&&String(e.detail.event||'').startsWith('help_'));
  const f=helpFunnel(es.map(e=>({type:'proactive' as const,detail:e.detail})));const helped=f.accepted+f.kept+f.done,annoyed=f.irrelevant+f.less;
  return {arm,people:new Set(es.filter(e=>e.detail.event==='help_planned').map(e=>e.userId)).size,planned:f.planned,helped,annoyed,helpRate:rate(helped,f.planned),annoyRate:rate(annoyed,f.planned)};});
 const [a,b]=arms;let readout:string;
 if(!b.planned)readout='The timing test is off (or hasn’t lined anything up yet): everyone gets the usual time.';
 else if(Math.min(a.planned,b.planned)<EXPERIMENT_MIN)readout=`Too early to tell: ${a.planned} and ${b.planned} notifications so far. Wait for at least ${EXPERIMENT_MIN} in each.`;
 else{const p1=a.helped/a.planned,p2=b.helped/b.planned,pool=(a.helped+b.helped)/(a.planned+b.planned);
  const z=pool>0&&pool<1?(p2-p1)/Math.sqrt(pool*(1-pool)*(1/a.planned+1/b.planned)):0;const pct=(x:number)=>`${Math.round(x*100)}%`;
  readout=Math.abs(z)<1.96?`No clear difference yet (helped ${pct(p1)} at the usual time, ${pct(p2)} an hour later).`
   :`An hour later ${z>0?'helps more':'helps less'}: ${pct(p2)} vs ${pct(p1)} at the usual time (a real difference, not just chance).`;}
 return {period:{from:i.from,to:i.to},
  people:{total:i.people.length,proactiveOn:on.length,notify:tally(on.map(p=>p.notify)),engagement:tally(on.map(p=>p.engagement||'unknown')),
   learnedTime:on.filter(p=>p.learnedTime).length,outlookReading:on.filter(p=>p.outlook==='on').length,outlookOff:on.filter(p=>p.outlook==='off').length},
  funnel:{planned:funnel.planned,opened:funnel.opened,accepted:funnel.accepted,kept:funnel.kept,done:funnel.done,later:funnel.later,irrelevant:funnel.irrelevant,more:funnel.more,less:funnel.less,
   openRate:funnel.openRate,helpRate:funnel.helpRate,annoyRate:funnel.annoyRate},
  bySystem,experiment:{name:'help_window',arms,readout},
  gifts:{asked:ev('help_prepare').length,searched:i.gifts.length,found:i.gifts.filter(g=>g.found).length,failed:i.gifts.filter(g=>!g.ok).length,
   tokens:{input:i.gifts.reduce((s,g)=>s+g.inputTokens,0),output:i.gifts.reduce((s,g)=>s+g.outputTokens,0)}},
  changes:{turnedOn:ev('proactive_on').length,turnedOff:ev('proactive_off').length,notifyChanged:ev('notify_changed').length,calendarOff:ev('calendar_read_off').length,
   factsForgotten:ev('fact_forgotten').length,factsCorrected:ev('fact_corrected').length,helpResumed:ev('help_resumed').length}};
}
