// Purchase Intelligence: the stored shapes (validated) and the purchase lifecycle with its explicit transition rules.
// Opportunities live on the task they came from (task.purchase), so there is one responsibility, never a copy, and they
// go wherever the task goes (export, delete, erase). Money is integer cents in a named currency, never floating dollars.
import {z} from 'zod';
import {necessities,opportunityTypes,privacyClasses,substitutionLadder} from './taxonomy.ts';

export const PURCHASE_SCHEMA='pie-1';
export const SCHEMA_VERSION=1;

// Purchase readiness, separate from the task's own readiness (spec §13).
export const purchaseStates=['detected','needs_verification','conditional','waiting_for_dependency','ready_for_research','research_in_progress',
 'options_prepared','awaiting_user_decision','approved','execution_in_progress','transaction_confirmed','awaiting_fulfilment','fulfilled',
 'deferred','declined','cancelled','expired','failed'] as const;
export type PurchaseState=typeof purchaseStates[number];
export const CLOSED:PurchaseState[]=['fulfilled','declined','cancelled','expired','failed'];
export const isOpen=(s:PurchaseState)=>!CLOSED.includes(s)&&s!=='deferred';

// What has to stand behind a move. Approval needs her approval record; a confirmed transaction needs evidence from outside
// Bear; fulfilment needs fulfilment evidence (a payment alone never counts).
export const evidenceKinds=['system','user_action','user_approval','external_confirmation','payment','fulfilment_confirmed','user_reported','responsibility_closed'] as const;
export const evidenceSchema=z.object({kind:z.enum(evidenceKinds),ref:z.string().max(200).nullable().default(null),note:z.string().max(200).nullable().default(null)});
export type Evidence=z.infer<typeof evidenceSchema>;

const T:Record<PurchaseState,PurchaseState[]>={
 detected:['needs_verification','conditional','waiting_for_dependency','ready_for_research','deferred','declined','cancelled','expired','fulfilled'],
 needs_verification:['ready_for_research','conditional','waiting_for_dependency','deferred','declined','cancelled','expired','fulfilled'],
 conditional:['needs_verification','ready_for_research','waiting_for_dependency','deferred','declined','cancelled','expired','fulfilled'],
 waiting_for_dependency:['needs_verification','ready_for_research','deferred','declined','cancelled','expired','fulfilled'],
 ready_for_research:['research_in_progress','awaiting_user_decision','deferred','declined','cancelled','expired','fulfilled'],
 research_in_progress:['options_prepared','failed','cancelled','deferred'],
 options_prepared:['awaiting_user_decision','research_in_progress','declined','cancelled','expired'],
 awaiting_user_decision:['approved','declined','deferred','cancelled','expired','research_in_progress'],
 approved:['execution_in_progress','cancelled','expired','awaiting_user_decision'],
 execution_in_progress:['transaction_confirmed','failed','cancelled'],
 transaction_confirmed:['awaiting_fulfilment','fulfilled','cancelled','failed'],
 awaiting_fulfilment:['fulfilled','failed','cancelled'],
 fulfilled:['awaiting_fulfilment','detected'],          // a refund, a failed delivery, or the job reopened
 deferred:['detected','needs_verification','ready_for_research','cancelled','expired','declined'],
 declined:['detected'],                                 // only when circumstances materially change
 cancelled:['detected'],                                // the responsibility was reopened
 expired:['detected'],
 failed:['research_in_progress','awaiting_user_decision','cancelled','detected'],
};
export class TransitionError extends Error{from:PurchaseState;to:PurchaseState;constructor(from:PurchaseState,to:PurchaseState,why:string){super(`purchase ${from} → ${to}: ${why}`);this.from=from;this.to=to;}}
export function canMove(from:PurchaseState,to:PurchaseState,evidence:Evidence):string|null{
 if(from===to)return null;
 if(!T[from].includes(to))return 'not an allowed move';
 if(to==='approved'&&evidence.kind!=='user_approval')return 'needs her approval record';
 if(to==='approved'&&!evidence.ref)return 'approval must reference the approval record';
 if(to==='execution_in_progress'&&evidence.kind!=='user_approval')return 'only an approved action can start';
 if(to==='transaction_confirmed'&&evidence.kind!=='external_confirmation')return 'needs confirmation from outside Bear';
 if(to==='fulfilled'&&!['fulfilment_confirmed','user_reported','responsibility_closed'].includes(evidence.kind))return 'payment alone is not fulfilment';
 return null;
}

export const scoresSchema=z.object({intent:z.number().min(0).max(1),resource:z.number().min(0).max(1),necessity:z.number().min(0).max(1),timing:z.number().min(0).max(1),
 supplier:z.number().min(0).max(1),preference:z.number().min(0).max(1),benefit:z.number().min(0).max(1)});
export const moneySchema=z.object({minCents:z.number().int().nonnegative().nullable(),maxCents:z.number().int().nonnegative().nullable(),currency:z.string().length(3),
 source:z.string().max(120).nullable(),estimatedAt:z.string().nullable(),verified:z.boolean()});
export const opportunitySchema=z.object({
 id:z.string().max(120),schemaVersion:z.literal(SCHEMA_VERSION),key:z.string().max(160),title:z.string().max(200),desiredOutcome:z.string().max(200).nullable(),
 resourceRequirement:z.string().max(160),domain:z.string().max(40).nullable(),subcategory:z.string().max(40),opportunityTypes:z.array(z.enum(opportunityTypes)).max(12),
 intentSource:z.enum(['explicit','inferred','conditional']),acquire:z.boolean(),necessity:z.enum(necessities),confidence:z.number().min(0).max(1),scores:scoresSchema,
 evidence:z.array(z.object({quote:z.string().max(300),source:z.enum(['entry','context','user'])})).max(6),
 estimatedCost:moneySchema.nullable(),budget:z.object({maxCents:z.number().int().nonnegative(),currency:z.string().length(3),source:z.enum(['user','household_preference']),confirmed:z.boolean()}).nullable(),
 timing:z.object({requiredBy:z.string().nullable(),earliestActionDate:z.string().nullable(),latestUsefulActionDate:z.string().nullable(),relative:z.string().max(80).nullable(),timingConfidence:z.number().min(0).max(1)}),
 dependencies:z.array(z.string().max(80)).max(10),alternatives:z.array(z.enum(substitutionLadder)).max(16),existingResourceReferences:z.array(z.string().max(160)).max(6),existingHint:z.string().max(120).nullable(),
 recurrence:z.enum(['weekly','fortnightly','monthly','yearly']).nullable(),state:z.enum(purchaseStates),resolution:z.string().max(40).nullable(),
 privacyClassification:z.enum(privacyClasses),riskClassification:z.enum(['low','medium','high']),
 researchPermission:z.boolean(),executionPermission:z.boolean(),aggregationPermission:z.boolean(),commercialAllowed:z.boolean(),collectiveEligible:z.boolean(),
 cognitiveBenefitEstimate:z.object({minutes:z.number().int().nonnegative(),basis:z.literal('estimate'),assumption:z.string().max(160)}).nullable(),
 template:z.string().max(40).nullable(),constraints:z.array(z.string().max(40)).max(8),
 history:z.array(z.object({from:z.enum(purchaseStates),to:z.enum(purchaseStates),at:z.string(),evidence:evidenceSchema})).max(20),
 createdAt:z.string(),updatedAt:z.string(),expiresAt:z.string().nullable(),
});
export type PurchaseOpportunity=z.infer<typeof opportunitySchema>;

export const correctionSchema=z.object({key:z.string().max(160),
 // Her word on one thing Bear read: not needed, already have it, it is needed after all, or a different necessity.
 verdict:z.enum(['not_needed','have_it','needed','someone_else','wrong_reading']),at:z.string()});
export type Correction=z.infer<typeof correctionSchema>;

export const recordSchema=z.object({schema:z.literal(PURCHASE_SCHEMA),basis:z.string().max(64),analysedAt:z.string(),detector:z.string(),taxonomy:z.string(),
 outcome:z.string().max(200).nullable(),pattern:z.string().max(40),
 signals:z.object({distress:z.boolean(),fatigue:z.boolean(),noSpend:z.boolean(),cantAfford:z.boolean(),injection:z.boolean(),credentials:z.boolean(),aspiration:z.boolean(),emergency:z.boolean(),disposal:z.boolean(),obligation:z.boolean(),cancelled:z.array(z.string()).max(8)}),
 opportunities:z.array(opportunitySchema).max(24),
 intervention:z.object({eligible:z.boolean(),surface:z.boolean(),reason:z.string().max(60),opportunityId:z.string().nullable(),question:z.object({text:z.string().max(160),options:z.array(z.string().max(40)).max(4)}).nullable()}),
 corrections:z.array(correctionSchema).max(24),
});
export type PurchaseRecord=z.infer<typeof recordSchema>;

// A move with its reason kept (at most 20 kept per opportunity). Throws if the rules don't allow it.
export function transition(o:PurchaseOpportunity,to:PurchaseState,evidence:Evidence,at:string):PurchaseOpportunity{
 const ev=evidenceSchema.parse(evidence);const why=canMove(o.state,to,ev);if(why)throw new TransitionError(o.state,to,why);
 if(o.state===to)return o;
 return {...o,state:to,updatedAt:at,history:[...o.history,{from:o.state,to,at,evidence:ev}].slice(-20)};
}
