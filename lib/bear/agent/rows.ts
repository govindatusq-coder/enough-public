// Row shapes for the agent-runtime tables (migration 20261129120000). The task's own agent state stays the source of truth;
// these rows index it for watchers across people, the evidence audit and atomic approval of staged triage batches.
import type {Owned} from '../domain/types.ts';
import type {Goal} from './goals.ts';
import type {Watch} from './backgroundWatcher.ts';
import type {Evidence} from './goals.ts';
import type {ConflictFlag} from './deterministicCritic.ts';
import type {Mandate} from './mandateGuard.ts';
import type {RiskTier,WorkflowKey} from './workflowRegistry.ts';
import type {RouteKey} from './routes.ts';

export interface GoalRow extends Owned{taskId:string;workflowKey:WorkflowKey|null;routeKey:RouteKey|null;status:'open'|'verified'|'reported'|'awaiting'|'closed';riskTier:RiskTier|null;audience:'private'|'household'|'external';nextEscalation:string|null;goal:Goal}
export interface StagedRow extends Owned{batchId:string;taskId:string|null;status:'staged'|'committed'|'dropped';idempotencyKey:string;title:string;flags:ConflictFlag[];write:boolean;commitKey?:string|null}
export interface EvidenceRow extends Owned{goalId:string;nodeId:string;kind:Evidence['kind'];subject:string;simulated:boolean;at:string;source:string;ref:string|null}
export interface WatchRow extends Owned{taskId:string;kind:Watch['kind'];status:Watch['status'];nextCheckAt:string;latestSafeEscalation:string|null;watch:Watch}
export interface MandateRow extends Owned{workflowKey:WorkflowKey;source:'user';expiresAt:string;revokedAt:string|null;mandate:Mandate}
export interface IntakeRow extends Owned{source:'voice'|'pdf'|'photo'|'forwarded_email'|'text';status:'received'|'extracting'|'staged'|'done'|'failed';captureId:string|null}
