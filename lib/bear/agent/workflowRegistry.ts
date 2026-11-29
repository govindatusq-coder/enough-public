// The 20 canonical workflow contracts (Load_Bear_Agent_Architecture, "Workflow contracts"), in one typed registry.
// A responsibility stores only what is specific to it (its workflow key, route key, dependencies, gap instruction, exposure,
// source quote, confidence) and the shared logic is hydrated from here at runtime, so it is written once, not per task.
//
// workflowKey = WHAT cognitive job is running (source or buy, book or change, coordinate cover...).
// routeKey    = WHERE the next step executes (the 23 external-app routes, including CAL, MAP and TEL).
// They are separate on purpose: rescheduling a meeting (B) corresponds by email (C) and records the result in the calendar (CAL).
import data from './data/workflows.json' with {type:'json'};
import type {RouteKey} from './routes.ts';

export const WORKFLOW_KEYS=['S','P','K','R','O','Q','C','B','F','W','M','D','T','A','I','H','L','Y','X','V'] as const;
export type WorkflowKey=typeof WORKFLOW_KEYS[number];
export interface WorkflowContract{key:WorkflowKey;name:string;identify:string;verifyDependencies:string;autonomousPreparation:string;authority:string;
 successEvidence:string;replan:string;failureExposure:string;requiredAdapter:string;episodePrompt:string;simulation:string;counterfactual:string}
export type RiskTier='Lower'|'Moderate'|'Heightened';

export const WORKFLOW_CONTRACTS:Readonly<Record<WorkflowKey,WorkflowContract>>=Object.freeze(Object.fromEntries((data as WorkflowContract[]).map(w=>[w.key,Object.freeze(w)])) as Record<WorkflowKey,WorkflowContract>);
if(Object.keys(WORKFLOW_CONTRACTS).length!==20)throw new Error('workflow registry must hold the 20 canonical contracts');

// What a responsibility keeps for itself: overrides only.
export interface WorkflowInstance{workflowKey:WorkflowKey;routeKey:RouteKey;riskTier:RiskTier;dependencies?:string|null;gapInstruction?:string|null;
 liabilityExposure?:string|null;sourceQuote?:string|null;confidence?:number|null}
export type Hydrated=WorkflowInstance&{contract:WorkflowContract};
export const hydrate=(i:WorkflowInstance):Hydrated=>({...i,contract:WORKFLOW_CONTRACTS[i.workflowKey]});
export const isWorkflowKey=(k:string):k is WorkflowKey=>(WORKFLOW_KEYS as readonly string[]).includes(k);

// Default route for each workflow (the workbook's "Handoff route"); an instance may override it (B usually hands off by C).
export const defaultRoute=(k:WorkflowKey):RouteKey=>k;
// Default risk tier per workflow: the most common tier for that workflow in the workbook's 1,060-row task map (qualitative
// design triage, not a measured probability). The actual effect is reassessed by the mandate guard before every action.
export const DEFAULT_RISK:Record<WorkflowKey,RiskTier>={S:'Moderate',P:'Lower',K:'Lower',R:'Lower',O:'Lower',Q:'Heightened',C:'Moderate',B:'Moderate',F:'Moderate',W:'Moderate',
 M:'Heightened',D:'Moderate',T:'Lower',A:'Moderate',I:'Moderate',H:'Heightened',L:'Lower',Y:'Heightened',X:'Heightened',V:'Heightened'};
