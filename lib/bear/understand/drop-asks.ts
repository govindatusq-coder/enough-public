// Two quick questions Drop Bear can ask right after a drop, only when they fit, and never more than one of each:
// - "Does this come round regularly?" for things that usually repeat (medication, the grocery shop, the bins, the car service).
// - "Keep this as a master list?" for lists she'll use again (groceries, packing, school supplies), so the regulars come back
//   next time with one tap.
// Bear's own rules, no AI. She can skip either; nothing changes unless she taps.
import type {BearStore} from '../store/store.ts';
import type {Repeat} from '../services/when.ts';
import {ensureProfile} from '../services/profile.ts';
import {listsOf} from '../board/logic.ts';
import {areaList,domainOf} from '../adaptive/domain.ts';
import {ensureList} from '../systems/service.ts';

const RULES:[RegExp,Repeat][]=[
 [/\b(?:medications?|meds|scripts?|prescriptions?|tablets|pills|insulin|inhalers?|contact lenses|vitamins|supplements|stimulants?|antidepressants?|the pill|contraceptive)\b/i,'month'],
 [/\b(?:flea|worming|tick treatment|heartworm|dog food|cat food|kitty litter|pet food)\b/i,'month'],
 [/\b(?:restock|refill|top up|stock up|replenish|running (?:out|low)|run out of)\b/i,'month'],
 [/\b(?:haircut|hair cut|get (?:my )?hair (?:cut|done)|nails done)\b/i,'month'],
 [/\b(?:grocery shop\w*|groceries|weekly shop|big shop|food shop|meal plan\w*|plan (?:the )?(?:week(?:’|')?s )?meals)\b/i,'week'],
 [/\b(?:bins?|rubbish|recycling|change the sheets|clean the (?:house|bathroom|kitchen)|vacuum\w*|laundry|water the plants|clean the fridge)\b/i,'week'],
 [/\b(?:mow\w*|lawns?)\b/i,'fortnight'],
 [/\b(?:car service|service the car|rego|registration|smoke alarms?|skin check|mammogram|flu shot|dental check|dentist check|check-?up|gutters)\b/i,'year'],
];
// Said as one-off: "for the trip", "this time", "one-off", or a new thing.
const ONCE=/\b(?:one-?off|just once|this time|for the (?:trip|holiday|party|camp)|new\b|first)\b/i;

export const saidOnce=(text:string)=>ONCE.test(text);
/** How often this probably comes round, or null when it's likely a one-off. */
export function likelyRepeat(text:string):Repeat|null{
 if(ONCE.test(text))return null;
 for(const [re,r] of RULES)if(re.test(text))return r;
 return null;
}
// Lists people use again and again.
const REUSABLE=/\b(?:grocer(?:y|ies)|shopping|supermarket|coles|woolies|woolworths|aldi|iga|costco|packing|pack(?:ing)? list|camping|beach bag|swim bag|nappy bag|baby bag|school (?:supplies|stuff|list)|stationery|lunchbox(?:es)?|pharmacy|chemist|medicines?|first aid|toiletries|hardware|bunnings|kmart|target|big w|party (?:supplies|list)|picnic|bbq|staples|pantry)\b/i;
export const reusableList=(title:string)=>REUSABLE.test(title);

export interface RepeatAsk{taskId:string;title:string;suggest:Repeat}
export interface MasterAsk{listId:string;title:string;count:number}
type Dropped={added:{id?:string|null;title:string}[];routed?:{groups:{listId:string|null;title:string;added:{id:string;title:string}[]}[]}|null};

export async function dropAsks(store:BearStore,r:Dropped):Promise<{repeat:RepeatAsk|null;master:MasterAsk|null}>{
 let repeat:RepeatAsk|null=null;
 for(const a of r.added){if(!a.id)continue;const t=await store.get('tasks',a.id);
  if(!t||t.status!=='open'||t.repeat||t.routineStarter)continue;
  // Bills have their own "expect the next one" question.
  if((await store.list('bills',{where:[{column:'task_id',value:t.id}]})).length)continue;
  const r2=likelyRepeat(`${t.title} ${t.sorted?.originalInput||''}`);if(r2){repeat={taskId:t.id,title:t.title,suggest:r2};break;}}
 let master:MasterAsk|null=null;
 const lists=listsOf(await ensureProfile(store));
 for(const g of r.routed?.groups||[]){if(!g.listId||!g.added.length)continue;const l=lists.find(x=>x.id===g.listId);
  if(!l||l.master||l.masterAsked||!reusableList(l.title))continue;
  const open=await store.list('tasks',{where:[{column:'status',value:'open'}]});
  master={listId:l.id,title:l.title,count:open.filter(t=>t.listId===l.id).length};break;}
 return {repeat,master};
}

// Her own health (medication, scripts, water, exercise) belongs in a Wellbeing list. With none yet, Bear starts one, so it
// isn't filed under "Time-Permitting" or Money. Only for things she just dropped; nothing already filed moves.
export async function wellbeingHome(store:BearStore,items:{id?:string|null;title:string}[]):Promise<string|null>{
 const p=await ensureProfile(store);if(areaList('wellbeing',listsOf(p)))return null;
 for(const a of items){if(!a.id)continue;const t=await store.get('tasks',a.id);if(!t||t.listId)continue;
  if(domainOf(t.title,'general').domain==='wellbeing')return ensureList(store,p,'Wellbeing','🧘');}
 return null;
}
