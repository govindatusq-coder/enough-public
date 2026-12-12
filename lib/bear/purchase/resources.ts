// Purchase Intelligence, Module C: what the household already has, and the ways of meeting a need before buying new.
// Built only from things she has already told Bear (finished jobs, list items, her own corrections). Nothing is a
// confirmed fact unless she confirmed it; inferred entries carry their source, confidence and how long they stay valid.
import type {Task} from '../domain/types.ts';
import {substitutionLadder,type Alternative,type OpportunityType} from './taxonomy.ts';

export interface HouseholdResource{
 key:string;label:string;sub:string|null;source:'completed_task'|'list_item'|'user_stated'|'user_correction';
 confidence:number;confirmedAt:string|null;observedAt:string;validDays:number;status:'owned'|'access'|'arranged'|'unavailable';
 quantity:string|null;taskId:string|null;
}

// How long a thing she got stays a reason not to suggest it again. Consumables run out; shoes are outgrown; furniture lasts.
const VALID_DAYS:Record<string,number>={groceries:4,lunchbox:7,cleaning_supplies:21,hygiene:21,staples:30,pet_food:14,fuel:10,
 school_shoes:120,school_uniforms:180,stationery:150,school_bags:300,textbooks:300,sport_equipment:300,footwear:150,clothing:120,
 kids_clothing:90,devices:700,appliances:1000,furniture:1500,camping:1000,equipment_hire:2,decorations:700,gifts:20,cake:5,
 swimming_lessons:90,extracurricular:90,holiday_care:30,childcare:120,registration:330,insurance:330,vehicle_service:150,
 plumbing:14,electrical:14,appliance_repair:30,vehicle_repair:30,gardening:21,cleaning:14,accommodation:120,flights:120};
export const validDaysFor=(sub:string|null)=>sub&&VALID_DAYS[sub]||30;

// The ways Bear would consider, in its fixed order (spec §11). Which apply depends on the kind of need.
export function alternativesFor(sub:string,types:OpportunityType[]=[],kind:string=''):Alternative[]{
 const keep=new Set<Alternative>(['buy_new']);
 const consumable=['groceries','lunchbox','cleaning_supplies','hygiene','staples','pet_food','fuel','office_supplies'].includes(sub);
 if(consumable){keep.add('use_existing');}
 else if(kind==='service'||kind==='problem'){keep.delete('buy_new');keep.add('outsource');
  if(types.includes('repair')||kind==='problem'){keep.add('repair');keep.add('free_service');}
  if(['gardening','cleaning','maintenance'].includes(sub)){keep.add('delegate');keep.add('borrow');}
  if(['tutoring','holiday_care','childcare'].includes(sub)){keep.add('entitlement');keep.add('community');keep.add('free_service');keep.add('delegate');}
  if(['insurance','utilities','telecoms','subscriptions','credit'].includes(sub)){keep.add('use_existing');keep.add('simplify');}
  if(['appliance_repair','vehicle_repair','tech_support'].includes(sub))keep.add('buy_new');}
 else{keep.add('use_existing');keep.add('reuse');
  if(['school_uniforms','school_shoes','clothing','kids_clothing','furniture','sport_equipment','school_bags','devices','camping','textbooks','appliances','footwear'].includes(sub))keep.add('second_hand');
  if(kind==='equipment'||['camping','sport_equipment','equipment_hire','decorations','textbooks'].includes(sub)){keep.add('borrow');keep.add('hire');keep.add('share');}
  if(['school_uniforms','textbooks','sport_equipment'].includes(sub))keep.add('community');
  if(types.includes('replacement')||sub==='appliances')keep.add('repair');}
 if(types.includes('aspirational')||types.includes('contingent'))keep.add('defer');
 if(types.includes('event_driven')||types.includes('bundled'))keep.add('simplify');
 return substitutionLadder.filter(a=>keep.has(a));
}

const words=(s:string)=>new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(x=>x.length>2));
// What finished jobs and ticked list items say the household now has. Inferred, never confirmed.
export function resourcesFromTasks(tasks:Task[],now:Date,subOfTask:(t:Task)=>string[]):HouseholdResource[]{
 const out:HouseholdResource[]=[];
 for(const t of tasks){
  if(t.status==='done'){const at=t.updatedAt||t.createdAt;for(const sub of subOfTask(t))out.push({key:`${t.id}:${sub}`,label:t.title.slice(0,80),sub,source:'completed_task',confidence:0.6,confirmedAt:null,observedAt:at,validDays:validDaysFor(sub),status:'owned',quantity:null,taskId:t.id});}
  for(const it of t.items||[])if(it.done&&it.doneAt)out.push({key:`${t.id}:item:${it.id}`,label:it.name.slice(0,80),sub:null,source:'list_item',confidence:0.7,confirmedAt:null,observedAt:it.doneAt,validDays:7,status:'owned',quantity:it.quantity,taskId:t.id});
 }
 return out.filter(r=>fresh(r,now));
}
export const fresh=(r:HouseholdResource,now:Date)=>now.getTime()-Date.parse(r.confirmedAt||r.observedAt)<=r.validDays*86400000;
// A recent resource that covers this need (same subcategory, or the same words for a list item).
export function coveredBy(resources:HouseholdResource[],sub:string,resource:string,now:Date,exceptTask?:string):HouseholdResource|null{
 const w=words(resource);
 return resources.find(r=>r.taskId!==exceptTask&&fresh(r,now)&&r.status!=='unavailable'&&(r.sub?r.sub===sub&&!['groceries','general'].includes(sub):[...words(r.label)].some(x=>w.has(x))))||null;
}
