// Purchase Intelligence, Module I: commercial attribution (spec §28, §34–36, §54). A separate layer: it never feeds ranking,
// never sees her task text, and only counts money that is confirmed. A click is not a sale; expected commission is not
// revenue; gross transaction value is not Load Bear's revenue. Flagged off (purchaseCommercialAttribution); no agreements exist.
import {flags} from '../flags.ts';
import type {PrivacyClass} from './taxonomy.ts';

export const ATTRIBUTION_VERSION='pie-attr-1';
export const attributionStates=['not_applicable','eligible','click_recorded','transaction_pending','transaction_verified','commission_pending','commission_confirmed','refunded','reversed','failed'] as const;
export type AttributionState=typeof attributionStates[number];
const NEXT:Record<AttributionState,AttributionState[]>={not_applicable:[],eligible:['click_recorded','failed'],click_recorded:['transaction_pending','failed'],
 transaction_pending:['transaction_verified','failed'],transaction_verified:['commission_pending','refunded'],commission_pending:['commission_confirmed','reversed','refunded'],
 commission_confirmed:['refunded','reversed'],refunded:[],reversed:[],failed:[]};
export interface Attribution{id:string;opportunityId:string;supplierId:string;offerId:string;relationship:'affiliate'|'referral'|'group_fee'|'supplier_fee'|'institutional'|'none';
 reference:string|null;disclosureVersion:string|null;transactionRef:string|null;grossCents:number;currency:string;expectedCommissionCents:number;confirmedCommissionCents:number;
 refundCents:number;communityContributionCents:number;state:AttributionState;createdAt:string;confirmedAt:string|null}
export class AttributionError extends Error{}
// Healthcare, regulated, restricted and child-sensitive subjects are never monetised (spec §46).
export function attributionAllowed(privacy:PrivacyClass,env?:Record<string,string|undefined>,disclosed=false){
 return flags.purchaseCommercialAttribution(env)&&disclosed&&(privacy==='standard'||privacy==='personal');
}
export function advance(a:Attribution,to:AttributionState,evidence:{verifiedBy?:'supplier'|'network'|'payment_provider'|null;amountCents?:number;at:string}):Attribution{
 if(!NEXT[a.state].includes(to))throw new AttributionError(`${a.state} → ${to} not allowed`);
 if((to==='transaction_verified'||to==='commission_confirmed')&&!evidence.verifiedBy)throw new AttributionError('needs verification from outside Load Bear');
 const amt=evidence.amountCents??0;if(!Number.isInteger(amt)||amt<0)throw new AttributionError('amounts are whole cents');
 const next={...a,state:to};
 if(to==='commission_confirmed'){next.confirmedCommissionCents=amt;next.confirmedAt=evidence.at;}
 if(to==='refunded'||to==='reversed'){next.refundCents=a.refundCents+amt;}
 return next;
}
// Realised revenue only: confirmed commission, less refunds and reversals, less any community share. Never clicks, never expected.
export function realisedRevenue(rows:Attribution[],currency:string){
 let confirmed=0,refunds=0,community=0,clicks=0,gross=0;
 for(const r of rows){if(r.currency!==currency)continue;if(r.state==='click_recorded')clicks++;
  if(['transaction_verified','commission_pending','commission_confirmed','refunded','reversed'].includes(r.state))gross+=r.grossCents;
  if(['commission_confirmed','refunded','reversed'].includes(r.state)&&r.confirmedCommissionCents){confirmed+=r.confirmedCommissionCents;community+=r.communityContributionCents;}
  refunds+=r.refundCents;}
 return {currency,confirmedCommissionCents:confirmed,refundsCents:refunds,communityCents:community,netRevenueCents:Math.max(0,confirmed-refunds-community),verifiedGrossCents:gross,clicks,note:'Gross transaction value is not Load Bear revenue. Clicks are not sales.'};
}

// Scenario model (spec §54). Labelled a scenario; every input is the person's assumption, none is a measured fact.
export interface ScenarioInputs{households:number;responsibilitiesPerHousehold:number;purchasingShare:number;eligibleShare:number;acceptance:number;completion:number;
 avgTransactionCents:number;commissionRate:number;refundRate:number;researchCostCentsPerAccepted:number;adminCostCentsPerTransaction:number;integrationCostCentsMonthly:number;
 communityShare:number;fixedCostCentsMonthly:number}
const share=(x:number)=>{if(!(x>=0&&x<=1))throw new AttributionError('shares are between 0 and 1');return x;};
export function revenueScenario(i:ScenarioInputs){
 [i.purchasingShare,i.eligibleShare,i.acceptance,i.completion,i.commissionRate,i.refundRate,i.communityShare].forEach(share);
 const opportunities=i.households*i.responsibilitiesPerHousehold*i.purchasingShare*i.eligibleShare;
 const accepted=opportunities*i.acceptance;const transactions=accepted*i.completion;
 const gross=Math.round(transactions*i.avgTransactionCents);const grossCommission=Math.round(gross*i.commissionRate);
 const netCommission=Math.round(grossCommission*(1-i.refundRate));const community=Math.round(netCommission*i.communityShare);
 const variable=Math.round(accepted*i.researchCostCentsPerAccepted+transactions*i.adminCostCentsPerTransaction+i.integrationCostCentsMonthly);
 const margin=netCommission-community-variable;
 return {label:'Scenario only: not a forecast or a measured result.',eligibleOpportunities:Math.round(opportunities),completedTransactions:Math.round(transactions),
  grossTransactionValueCents:gross,expectedGrossCommissionCents:grossCommission,refundAdjustedCommissionCents:netCommission,communityContributionCents:community,
  variableCostCents:variable,contributionMarginCents:margin,operatingResultCents:margin-i.fixedCostCentsMonthly};
}
// Sensitivity: the result as one input moves through a range, everything else held.
export function sensitivity(base:ScenarioInputs,key:keyof ScenarioInputs,values:number[]){
 return values.map(v=>({value:v,operatingResultCents:revenueScenario({...base,[key]:v}).operatingResultCents}));
}
