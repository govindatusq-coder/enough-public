// Purchase Intelligence: granular consent (spec §47). Each kind is asked for separately, at the point it becomes relevant,
// recorded with the wording version and time, and can be withdrawn at any time. Nothing optional is bundled with using
// Load Bear. Stored on her profile (profile.purchase.consent); no consent is assumed, so everything past detection is off.
import type {ConsentKind} from './policy.ts';

export const CONSENT_VERSION='pie-consent-1';
export const consentKinds:ConsentKind[]=['task_analysis','personalisation','resource_inference','product_research','service_research','location','supplier_communication','execution','commercial','collective','organisation','fulfilment_sharing'];
export interface ConsentEntry{on:boolean;at:string;version:string;expiresAt:string|null}
export type ConsentMap=Partial<Record<ConsentKind,ConsentEntry>>;
// Time-bounded kinds lapse on their own: a yes to spending or pooling does not last for ever.
const LIFETIME_DAYS:Partial<Record<ConsentKind,number>>={execution:30,collective:180,supplier_communication:90,location:365};

export function grant(map:ConsentMap,kind:ConsentKind,on:boolean,now:Date):ConsentMap{
 const days=LIFETIME_DAYS[kind];
 return {...map,[kind]:{on,at:now.toISOString(),version:CONSENT_VERSION,expiresAt:on&&days?new Date(now.getTime()+days*86400000).toISOString():null}};
}
// Only a current yes, given under the current wording, counts.
export function granted(map:ConsentMap|undefined|null,kind:ConsentKind,now:Date):boolean{
 const e=map?.[kind];if(!e||!e.on||e.version!==CONSENT_VERSION)return false;
 return !e.expiresAt||Date.parse(e.expiresAt)>now.getTime();
}
export const consentView=(map:ConsentMap|undefined|null,now:Date)=>Object.fromEntries(consentKinds.map(k=>[k,granted(map,k,now)])) as Record<ConsentKind,boolean>;
