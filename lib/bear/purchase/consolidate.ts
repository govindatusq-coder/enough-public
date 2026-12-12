// Purchase Intelligence, Module G: household demand intelligence (spec §22, §23). Looks across her open tasks for needs that
// belong together (one shop, one tradie visit), duplicates (decorations and party supplies) and conflicts (repair the
// dishwasher, buy a new one). It only describes relationships; it never merges, cancels or deletes a task.
import type {PurchaseOpportunity} from './model.ts';
import {isRequirement} from './taxonomy.ts';

export type Relation='same_trip'|'same_trade'|'same_event'|'duplicate'|'conflict'|'same_recurring';
export interface Group{relation:Relation;opportunityIds:string[];taskIds:string[];label:string;compatibleDates:boolean}
export interface Source{taskId:string;dueAt:string|null;opportunities:PurchaseOpportunity[]}

const live=(o:PurchaseOpportunity)=>o.acquire&&isRequirement(o.necessity)&&!['cancelled','declined','fulfilled','expired','failed','deferred'].includes(o.state);
const SHOP=new Set(['groceries','lunchbox','cleaning_supplies','hygiene','staples','pet_food','party_supplies','cake']);
const SCHOOL_SHOP=new Set(['school_shoes','school_uniforms','stationery','school_bags','sport_equipment','kids_clothing','footwear']);
const DUP:[string,string][]=[['decorations','party_supplies'],['gifts','cards'],['groceries','catering']];
const CONFLICT:[string,string][]=[['appliance_repair','appliances'],['vehicle_repair','vehicle_replacement'],['tech_support','devices']];
// Deadlines more than this far apart are never combined (spec §22).
const DATE_GAP_DAYS=4;
const days=(a:string,b:string)=>Math.abs(Date.parse(a)-Date.parse(b))/86400000;

export function relate(sources:Source[]):Group[]{
 const items=sources.flatMap(s=>s.opportunities.filter(live).map(o=>({o,task:s.taskId,due:s.dueAt})));
 const groups:Group[]=[];
 const add=(relation:Relation,xs:typeof items,label:string)=>{const tasks=[...new Set(xs.map(x=>x.task))];if(tasks.length<2)return;
  const dates=xs.map(x=>x.due).filter((d):d is string=>!!d);const compatibleDates=dates.every(d=>days(d,dates[0])<=DATE_GAP_DAYS);
  groups.push({relation,opportunityIds:xs.map(x=>x.o.id),taskIds:tasks,label,compatibleDates});};
 add('same_trip',items.filter(x=>SHOP.has(x.o.subcategory)),'One shop or order');
 add('same_trip',items.filter(x=>SCHOOL_SHOP.has(x.o.subcategory)),'One school shopping trip');
 for(const trade of ['plumbing','electrical','gardening','maintenance','pest_control'])add('same_trade',items.filter(x=>x.o.subcategory===trade),`One ${trade.replace('_',' ')} visit`);
 const events=new Map<string,typeof items>();for(const x of items)if(x.o.template)events.set(x.o.template,[...(events.get(x.o.template)||[]),x]);
 for(const [k,xs] of events)add('same_event',xs,`Same ${k.replace('_',' ')}`);
 for(const [a,b] of DUP){const xs=items.filter(x=>x.o.subcategory===a||x.o.subcategory===b);if(xs.some(x=>x.o.subcategory===a)&&xs.some(x=>x.o.subcategory===b))add('duplicate',xs,'Possibly the same thing twice');}
 // The same thing on two different tasks.
 const bySub=new Map<string,typeof items>();for(const x of items)if(!SHOP.has(x.o.subcategory)&&x.o.subcategory!=='general')bySub.set(x.o.subcategory,[...(bySub.get(x.o.subcategory)||[]),x]);
 for(const [sub,xs] of bySub)if(new Set(xs.map(x=>x.task)).size>1&&!['plumbing','electrical','gardening','maintenance','pest_control'].includes(sub))add('duplicate',xs,`${sub.replace(/_/g,' ')} on more than one job`);
 for(const [a,b] of CONFLICT){const xs=items.filter(x=>x.o.subcategory===a||x.o.subcategory===b);if(xs.some(x=>x.o.subcategory===a)&&xs.some(x=>x.o.subcategory===b))add('conflict',xs,'Two different fixes for the same problem');}
 add('same_recurring',items.filter(x=>x.o.recurrence),'Things that come round regularly');
 return groups;
}
// A shopping list built from linked needs: each line points back to the job it came from. Nothing is removed from any job.
export function shoppingList(sources:Source[],group:Group){
 return sources.flatMap(s=>s.opportunities.filter(o=>group.opportunityIds.includes(o.id)).map(o=>({item:o.resourceRequirement,taskId:s.taskId,opportunityId:o.id})));
}
