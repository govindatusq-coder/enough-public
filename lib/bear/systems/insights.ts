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
