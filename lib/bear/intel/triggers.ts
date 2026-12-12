// Load Bear unified intelligence: anticipatory triggers. A trigger says "this kind of thing usually needs work ahead of
// time". It records where it came from, whether it applies, how sure Bear is, a suggested start (a planning heuristic,
// configurable) and, separately, an official deadline only when one was actually stated. Triggers never notify by
// themselves: the existing attention and opportunity layers decide that (one actionable change, consolidated, quiet hours
// respected, a "no" suppresses). A prescription trigger needs a confirmed regimen; location is never inferred here.
export interface TriggerDef{id:string;label:string;domain:string;re:RegExp;leadDays:number;needs?:'confirmed_regimen'|'explicit_date';action:string;dependsOn?:string[]}
export const TRIGGERS:TriggerDef[]=[
 {id:'school_term',label:'School term starting',domain:'EDU',re:/\b(?:term \d (?:starts|begins)|back to school|first day of (?:term|school)|start of term)\b/i,leadDays:14,action:'Check uniforms, booklist, shoes and fees before term starts'},
 {id:'camp',label:'School camp',domain:'EDU',re:/\bcamp\b/i,leadDays:21,action:'Consent, payment, medical form and the gear list, each separately',dependsOn:['consent','payment']},
 {id:'book_week',label:'Book Week',domain:'EDU',re:/\bbook ?week\b/i,leadDays:14,action:'Costume idea and anything to buy or borrow'},
 {id:'booklist',label:'Booklist',domain:'EDU',re:/\b(?:booklist|book list|stationery list)\b/i,leadDays:21,action:'Check what you already have, then order the rest'},
 {id:'appointment',label:'Appointment',domain:'HLT',re:/\b(?:appointment|appt|dentist|gp|doctor|specialist|physio|optometrist|vaccinations?|immunisations?)\b/i,leadDays:2,action:'Referral, card and questions ready; transport sorted'},
 {id:'referral_expiry',label:'Referral running out',domain:'HLT',re:/\breferral\b.*\b(?:expir\w*|runs? out|ends?)\b|\b(?:expir\w*|runs? out)\b.*\breferral\b/i,leadDays:21,action:'Ask the GP for a new referral before the old one ends'},
 {id:'prescription_supply',label:'Prescription running low',domain:'HLT',re:/\b(?:script|prescription|repeat)\b.*\b(?:low|running out|last one|none left)\b|\b(?:running out of|low on)\b.*\b(?:meds|medication|tablets|script)\b/i,leadDays:7,needs:'confirmed_regimen',action:'Ask the pharmacy or GP about a repeat'},
 {id:'bill',label:'Bill due',domain:'FIN',re:/\b(?:bill|invoice|rates|due for payment|amount due)\b/i,leadDays:5,action:'Check the amount and pay by the due date'},
 {id:'renewal',label:'Renewal',domain:'FIN',re:/\b(?:renew\w*|renewal|policy (?:ends|expires)|insurance (?:due|expires))\b/i,leadDays:21,action:'Compare before it renews automatically'},
 {id:'trial_expiry',label:'Free trial ending',domain:'FIN',re:/\b(?:free trial|trial (?:ends|expires|finishes))\b/i,leadDays:3,action:'Keep or cancel before it starts charging'},
 {id:'voucher_expiry',label:'Voucher expiring',domain:'FIN',re:/\b(?:voucher|gift card|credit)\b.*\b(?:expir\w*|use by|runs out)\b/i,leadDays:14,action:'Use it before it expires'},
 {id:'licence_passport',label:'Licence or passport',domain:'GOV',re:/\b(?:licen[cs]e|passport|rego|registration)\b.*\b(?:expir\w*|renew\w*|due)\b|\b(?:expir\w*|renew\w*)\b.*\b(?:licen[cs]e|passport|rego)\b/i,leadDays:30,action:'Check the official renewal steps and documents'},
 {id:'season_registration',label:'Season registration',domain:'SPT',re:/\b(?:registrations? (?:open|close)|season (?:starts|registration)|sign ?ups? (?:open|close))\b/i,leadDays:14,action:'Register before it closes; check fees and vouchers'},
 {id:'fixture_change',label:'Fixture changed',domain:'SPT',re:/\b(?:fixture|game|match|draw)\b.*\b(?:moved|changed|rescheduled|now at)\b/i,leadDays:1,action:'Update the calendar, transport and who is taking them'},
 {id:'birthday',label:'Birthday',domain:'HHD',re:/\b(?:birthday|bday|b-day|party)\b/i,leadDays:10,action:'Gift, card and RSVP'},
 {id:'holiday',label:'Holiday or trip',domain:'HHD',re:/\b(?:holiday|trip|travel(?:ling)?|flight|camping)\b/i,leadDays:21,action:'Documents, bookings, pet and plant care, packing'},
 {id:'pantry_depletion',label:'Running low at home',domain:'RET',re:/\b(?:run(?:ning)? out of|low on|almost out|nearly out|last (?:one|bag|tin))\b/i,leadDays:2,action:'Add it to the next shop'},
 {id:'maintenance',label:'Home maintenance',domain:'HHD',re:/\b(?:smoke alarm|gutters|aircon|air con|filter|service (?:due|the)|pest (?:inspection|spray)|termite)\b/i,leadDays:14,action:'Book or do it before it becomes urgent'},
 {id:'relocation',label:'Moving house',domain:'HHD',re:/\b(?:moving house|move house|new address|relocat\w*|moving out|moving in)\b/i,leadDays:42,action:'Address changes, utilities, school, insurance, mail',dependsOn:['move_date']},
 {id:'new_baby',label:'New baby',domain:'HHD',re:/\b(?:new baby|baby (?:is )?due|due date|expecting)\b/i,leadDays:60,action:'Registrations, leave, supplies, help at home'},
 {id:'caring_change',label:'Caring change',domain:'HHD',re:/\b(?:aged care|carer|respite|home care package|nursing home)\b/i,leadDays:14,action:'Who covers what, and the paperwork'},
 {id:'unanswered_enquiry',label:'No reply yet',domain:'CORE',re:/\b(?:no reply|haven'?t heard back|still waiting (?:on|for)|chase up|follow up)\b/i,leadDays:3,action:'A short follow-up message'},
];
export interface TriggerRecord{trigger:string;label:string;source:string;applicability:'applies'|'unknown';confidence:number;suggestedStart:string|null;
 officialDeadline:string|null;deadlineSource:'stated'|null;suppressed:string|null;dependsOn:string[];action:string}
export interface TriggerInput{id:string;text:string;dueAt:string|null;deadlineStated:boolean;today:string;declined?:string[];rest?:boolean;confirmedRegimen?:boolean;leadOverrides?:Record<string,number>}
const minus=(d:string,n:number)=>new Date(Date.parse(`${d}T00:00:00Z`)-n*86400000).toISOString().slice(0,10);
export function triggersFor(x:TriggerInput):TriggerRecord[]{
 const out:TriggerRecord[]=[];
 for(const t of TRIGGERS){if(!t.re.test(x.text))continue;
  const lead=x.leadOverrides?.[t.id]??t.leadDays;
  const blocked=t.needs==='confirmed_regimen'&&!x.confirmedRegimen?'needs a confirmed regimen':null;
  const suppressed=blocked||(x.declined?.includes(t.id)?'you said no before':null)||(x.rest?'you chose rest':null);
  const start=x.dueAt?minus(x.dueAt,lead):null;
  out.push({trigger:t.id,label:t.label,source:`task:${x.id}`,applicability:x.dueAt||!t.needs?'applies':'unknown',
   confidence:Math.round((0.5+(x.dueAt?0.25:0)+(x.deadlineStated?0.15:0))*100)/100,
   suggestedStart:start&&start<x.today?x.today:start,officialDeadline:x.deadlineStated?x.dueAt:null,deadlineSource:x.deadlineStated?'stated':null,
   suppressed,dependsOn:t.dependsOn||[],action:t.action});
 }
 return out;
}
