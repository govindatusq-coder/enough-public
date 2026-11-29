// A goal (one responsibility) as a directed acyclic graph of linked sub-workflows, e.g. find options (O) → buy (S) →
// move the kit (K), with asking a helper (D) as an alternative to moving it herself. Pure functions over plain data, so the
// same goal is stored on the task, mirrored to bear_goals when that table exists, and replayed in tests with a mock clock.
//
// Dependency types:  hard        must be verified first
//                    optional    helps, never blocks
//                    alternative one of a group is enough (the group shares `group`)
//                    conditional held (draft/pending) until a named condition is confirmed; withdrawn = skipped, never done
// Scheduling works backwards from external cut-offs: latest_safe_escalation = due − lead − transit − handover. An unknown
// duration stays unknown (null): it is never guessed into a precise time.
import type {RouteKey} from './routes.ts';
import type {RiskTier,WorkflowKey} from './workflowRegistry.ts';
import {canTransition,mayVerify,type EvidenceKind,type NodeState} from './deterministicCritic.ts';

export type DepType='hard'|'optional'|'alternative'|'conditional';
export interface Dep{on:string;type:DepType;group?:string;condition?:string}
export interface Evidence{kind:EvidenceKind;source:string;at:string;subject:string;ref?:string|null;simulated?:boolean}
export interface GoalNode{id:string;title:string;workflowKey:WorkflowKey;routeKey:RouteKey;state:NodeState;deps:Dep[];
 dueAt:string|null;leadMinutes:number|null;transitMinutes:number;handoverMinutes:number;latestSafeEscalation:string|null;
 requires:{kinds:EvidenceKind[];subject:string};evidence:Evidence[];version:number;why?:string|null}
// endpoints: the steps whose evidence IS the commissioned outcome (the kit at Dad's, the agreed time in the calendar).
export interface Goal{id:string;title:string;endpoint:string;endpoints:string[];riskTier:RiskTier;nodes:GoalNode[];conditions:Record<string,'pending'|'confirmed'|'withdrawn'>;version:number;log:{at:string;what:string}[]}

const MIN=60000;
export const node=(n:Partial<GoalNode>&Pick<GoalNode,'id'|'title'|'workflowKey'|'routeKey'|'requires'>):GoalNode=>({state:'captured',deps:[],dueAt:null,leadMinutes:0,transitMinutes:0,handoverMinutes:0,latestSafeEscalation:null,evidence:[],version:1,...n});
const byId=(g:Goal)=>new Map(g.nodes.map(n=>[n.id,n]));
export const dependents=(g:Goal,id:string)=>g.nodes.filter(n=>n.deps.some(d=>d.on===id));

// ---------- Validation ----------
export function validate(g:Goal):{ok:boolean;problems:string[]}{
 const ids=byId(g);const problems:string[]=[];
 for(const n of g.nodes)for(const d of n.deps)if(!ids.has(d.on))problems.push(`${n.id} depends on unknown ${d.on}`);
 const seen=new Set<string>(),stack=new Set<string>();
 const visit=(id:string):boolean=>{if(stack.has(id))return false;if(seen.has(id))return true;seen.add(id);stack.add(id);
  for(const d of ids.get(id)?.deps||[])if(ids.has(d.on)&&!visit(d.on)){problems.push(`cycle through ${id}`);return false;}stack.delete(id);return true;};
 for(const n of g.nodes)visit(n.id);
 return {ok:!problems.length,problems};
}
export function topo(g:Goal):GoalNode[]{const ids=byId(g);const out:GoalNode[]=[];const done=new Set<string>();
 const visit=(n:GoalNode)=>{if(done.has(n.id))return;done.add(n.id);for(const d of n.deps){const m=ids.get(d.on);if(m)visit(m);}out.push(n);};g.nodes.forEach(visit);return out;}

// ---------- Backward scheduling ----------
// A node without its own due time must finish before the latest safe start of anything that hard-depends on it.
export function schedule(g:Goal,now:Date):Goal{
 const nodes=g.nodes.map(n=>({...n}));const ids=new Map(nodes.map(n=>[n.id,n]));
 const order=topo({...g,nodes}).reverse();   // dependents first
 for(const n of order){
  if(!n.dueAt){const after=nodes.filter(m=>m.deps.some(d=>d.on===n.id&&d.type!=='optional')).map(m=>m.latestSafeEscalation).filter((x):x is string=>!!x).sort()[0];if(after)n.dueAt=after;}
  n.latestSafeEscalation=n.dueAt&&n.leadMinutes!==null?new Date(Date.parse(n.dueAt)-(n.leadMinutes+n.transitMinutes+n.handoverMinutes)*MIN).toISOString():null;
 }
 // Impossible deadlines are flagged, never silently pushed: the step is blocked with the reason, early.
 for(const n of nodes)if(n.latestSafeEscalation&&Date.parse(n.latestSafeEscalation)<now.getTime()&&!['verified','cancelled','skipped'].includes(n.state)&&!n.why)n.why='past its latest safe start';
 void ids;return {...g,nodes};
}

// ---------- What can run now ----------
const satisfied=(g:Goal,n:GoalNode)=>{const ids=byId(g);const groups=new Map<string,boolean>();
 for(const d of n.deps){const m=ids.get(d.on);const ok=m?.state==='verified';
  if(d.type==='optional')continue;
  if(d.type==='alternative'){const k=d.group||'alt';groups.set(k,(groups.get(k)||false)||ok);continue;}
  if(d.type==='conditional'){const c=d.condition?g.conditions[d.condition]:'pending';if(c!=='confirmed')return false;if(!ok)return false;continue;}
  if(!ok)return false;}
 return [...groups.values()].every(Boolean);};
export const heldByCondition=(g:Goal,n:GoalNode)=>n.deps.some(d=>d.type==='conditional'&&(!d.condition||g.conditions[d.condition]!=='confirmed'));
export function actionable(g:Goal):GoalNode[]{
 return g.nodes.filter(n=>!['verified','cancelled','skipped','failed','awaiting_evidence','running','waiting_person'].includes(n.state)&&satisfied(g,n));
}

// ---------- Evidence and transitions ----------
export function move(g:Goal,id:string,to:NodeState,at:string,why?:string):Goal{
 if(to==='verified')throw new Error('verify_needs_evidence');   // only addEvidence can verify
 const n=g.nodes.find(x=>x.id===id);if(!n)throw new Error('no_node');if(!canTransition(n.state,to))throw new Error(`bad_transition:${n.state}->${to}`);
 return {...g,version:g.version+1,nodes:g.nodes.map(x=>x.id===id?{...x,state:to,why:why??x.why}:x),log:[...g.log,{at,what:`${id}: ${to}${why?` (${why})`:''}`}]};
}
// The strict completion rule: verified only when the evidence kind AND its subject match what this step commissioned
// (delivered to one house is not "at Dad's by Thursday"). Anything weaker leaves the step awaiting evidence.
export function addEvidence(g:Goal,id:string,ev:Evidence):Goal{
 const n=g.nodes.find(x=>x.id===id);if(!n)throw new Error('no_node');
 const ok=mayVerify(n.requires,ev);const to:NodeState=ok?'verified':n.state==='verified'?'verified':'awaiting_evidence';
 if(!ok&&!canTransition(n.state,'awaiting_evidence')&&n.state!=='awaiting_evidence')return {...g,nodes:g.nodes.map(x=>x.id===id?{...x,evidence:[...x.evidence,ev]}:x)};
 return {...g,version:g.version+1,nodes:g.nodes.map(x=>x.id===id?{...x,state:to,evidence:[...x.evidence,ev]}:x),log:[...g.log,{at:ev.at,what:`${id}: ${ok?'verified':'evidence noted, not enough to verify'} (${ev.kind})`}]};
}
// On a branch nobody has chosen yet: held by a pending condition, itself or through anything it hard-depends on.
const pendingBranch=(g:Goal,n:GoalNode,ids:Map<string,GoalNode>,seen=new Set<string>()):boolean=>{if(seen.has(n.id))return false;seen.add(n.id);
 if(n.deps.some(d=>d.type==='conditional'&&d.condition&&g.conditions[d.condition]==='pending'))return true;
 return n.deps.some(d=>d.type==='hard'&&!!ids.get(d.on)&&pendingBranch(g,ids.get(d.on)!,ids,seen));};
// Verified only when every endpoint that is actually commissioned has its evidence. An endpoint still held by a condition
// nobody has confirmed (an opt-out she hasn't chosen) isn't commissioned; a superseded one is replaced by its new version.
export const goalVerified=(g:Goal)=>{const ids=byId(g);
 const live=g.endpoints.map(id=>ids.get(id)).filter((n):n is GoalNode=>!!n)
  .filter(n=>n.state!=='skipped'&&!pendingBranch(g,n,ids));
 return live.length>0&&live.every(n=>n.state==='verified');};

// ---------- Cascading replan ----------
// When a step slips or fails, or an assumption changes, only its descendants reopen; verified work is kept.
export function invalidate(g:Goal,id:string,at:string,why:string):{goal:Goal;reopened:string[]}{
 const reopened:string[]=[];const seen=new Set<string>();const queue=[id];
 let nodes=g.nodes.map(n=>({...n}));
 while(queue.length){const cur=queue.shift()!;for(const d of nodes.filter(n=>n.deps.some(x=>x.on===cur&&x.type!=='optional'))){if(seen.has(d.id))continue;seen.add(d.id);
  if(d.state!=='verified'&&d.state!=='cancelled'&&d.state!=='skipped'){d.state=heldByCondition({...g,nodes},d)?'blocked':'captured';d.version++;d.why=`reopened: ${why}`;reopened.push(d.id);}queue.push(d.id);}}
 nodes=nodes.map(n=>n.id===id&&n.state!=='verified'?{...n,state:'failed' as NodeState,why}:n);
 return {goal:{...g,nodes,version:g.version+1,log:[...g.log,{at,what:`${id} failed (${why}); reopened ${reopened.join(', ')||'nothing else'}`}]},reopened};
}
// A corrected requirement (blue ribbon, not red): the old step is superseded, a new version replaces it, and only steps
// that depended on the old one are reopened. A verified purchase of the old item never satisfies the new requirement.
export function supersede(g:Goal,id:string,replacement:GoalNode,at:string,why:string):Goal{
 const nodes=g.nodes.map(n=>n.id===id?{...n,state:'cancelled' as NodeState,why:`superseded: ${why}`}:n).concat([{...replacement,version:(g.nodes.find(n=>n.id===id)?.version||1)+1}]);
 const rewired=nodes.map(n=>({...n,deps:n.deps.map(d=>d.on===id?{...d,on:replacement.id}:d)}));
 const endpoints=g.endpoints.map(e=>e===id?replacement.id:e);
 const out=invalidate({...g,nodes:rewired,endpoints},replacement.id,at,why).goal;
 return {...out,nodes:out.nodes.map(n=>n.id===replacement.id?{...n,state:'captured' as NodeState,why:null}:n)};
}
export function setCondition(g:Goal,c:string,v:'confirmed'|'withdrawn',at:string):Goal{
 let out:Goal={...g,conditions:{...g.conditions,[c]:v},version:g.version+1,log:[...g.log,{at,what:`condition ${c}: ${v}`}]};
 // Withdrawn: everything that waited on it is skipped (never cancelled as if done, never acted on).
 if(v==='withdrawn'){const skip=new Set(out.nodes.filter(n=>n.deps.some(d=>d.type==='conditional'&&d.condition===c)&&n.state!=='verified').map(n=>n.id));
  let grew=true;while(grew){grew=false;for(const n of out.nodes)if(!skip.has(n.id)&&n.state!=='verified'&&n.deps.some(d=>d.type==='hard'&&skip.has(d.on))){skip.add(n.id);grew=true;}}
  out={...out,nodes:out.nodes.map(n=>skip.has(n.id)?{...n,state:'skipped' as NodeState,why:`condition ${c} withdrawn`}:n)};}
 else out={...out,nodes:out.nodes.map(n=>n.state==='blocked'&&n.deps.some(d=>d.condition===c)?{...n,state:'captured' as NodeState,why:null}:n)};
 return out;
}
// The next escalation that matters: the earliest latest-safe moment of anything still open.
export const nextEscalation=(g:Goal)=>g.nodes.filter(n=>!['verified','cancelled','skipped'].includes(n.state)&&n.latestSafeEscalation).map(n=>n.latestSafeEscalation!).sort()[0]||null;
