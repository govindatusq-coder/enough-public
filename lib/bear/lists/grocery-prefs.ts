// What she likes for a grocery thing (type and brand): "fresh" lasagne sheets, San Remo. Read from her words when she
// says it, asked once otherwise, and remembered for that thing, so next time it's already there. Rules only, no AI.
import type {BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {ensureProfile} from '../services/profile.ts';

export interface GroceryPref{type:string|null;brand:string|null;any?:boolean}
export const GROCERY_LIST=/\b(?:groceries|grocery|shopping|woolies|woolworths|coles|aldi|iga|costco|supermarket|harris farm)\b/i;

const TYPES=['fresh','dried','frozen','organic','gluten free','gluten-free','free range','free-range','low fat','full cream','skim',
 'lite','light','wholemeal','multigrain','wholegrain','lactose free','lactose-free','unsalted','salted','extra virgin','greek',
 'natural','smoked','sugar free','no added sugar','vegan','egg','spinach','plain','self raising','self-raising','long life',
 'barista','a2','grass fed','grass-fed','reduced fat','thick','thin','sliced','shredded','grated','tinned','canned'];
// Brands sold in Australian supermarkets; she can always type her own.
export const BRANDS=['San Remo','Barilla','Latina','Latina Fresh','Dolmio','Leggo’s','Bega','Devondale','Pauls','a2','Dairy Farmers',
 'Helga’s','Tip Top','Abbott’s','Arnott’s','Kellogg’s','Sanitarium','Uncle Tobys','MasterFoods','Heinz','Coles','Woolworths','Macro',
 'Black & Gold','Aldi','Primo','Don','Ingham’s','Steggles','Lurpak','Western Star','Mainland','Philadelphia','Jalna','Chobani',
 'Yoplait','Vaalia','Golden Circle','Edgell','SPC','Ardmona','Continental','Campbell’s','Sakata','Smith’s','Cadbury','Nestlé',
 'Moccona','Vittoria','Lavazza','Twinings','Lipton','Bushells','Colgate','Huggies','Sorbent','Quilton','Finish','Omo','Dettol'];
const squash=(s:string)=>s.toLowerCase().replace(/[’'`]/g,'').replace(/[^a-z0-9& ]+/g,' ').replace(/\s+/g,' ').trim();
const cap=(s:string)=>s?s[0].toUpperCase()+s.slice(1):s;

/** The thing itself (no type or brand words), its type and brand as she said them. */
export function readPref(title:string):{item:string;type:string|null;brand:string|null}{
 let rest=` ${squash(title).replace(/^(?:buy|get|grab|pick up|need|order)\s+(?:some\s+|more\s+)?/,'')} `;let brand:string|null=null;const types:string[]=[];
 // A brand Bear knows first ("San Remo"), then one she named ("Nonna's brand").
 for(const b of [...BRANDS].sort((a,c)=>c.length-a.length)){const k=` ${squash(b)} `;if(rest.includes(k)){brand=b;rest=rest.replace(k,' ').replace(/\sbrand\s/,' ');break;}}
 const said=brand?null:/\s(?:brand\s+([a-z0-9&]+)|([a-z0-9&]+)\s+brand)\s/.exec(rest);
 if(said){brand=cap(said[1]||said[2]);rest=rest.replace(said[0],' ');}
 for(const t of [...TYPES].sort((a,c)=>c.length-a.length)){const k=` ${t} `;if(rest.includes(k)){types.push(t.replace(/-/g,' '));rest=rest.replace(k,' ');}}
 const item=rest.replace(/\s+/g,' ').trim();
 return {item,type:types.length?cap(types.reverse().join(', ')):null,brand};
}
export const prefKey=(title:string)=>readPref(title).item.replace(/s\b/g,'');
export const prefText=(p?:GroceryPref|null)=>p?[p.type,p.brand].filter(Boolean).join(' · '):'';

/** Groceries just filed: what she said, plus what she likes for that thing from before. Returns the first one with nothing
 *  known about brand yet (the one Bear asks about), or null. */
export async function applyGroceryPrefs(store:BearStore,added:{id:string;title:string;list:string}[]):Promise<{taskId:string;title:string;type:string|null;brand:string|null}|null>{
 const groc=added.filter(a=>GROCERY_LIST.test(a.list));if(!groc.length)return null;
 const p=await ensureProfile(store);const mine=p.groceryPrefs||{};let ask:{taskId:string;title:string;type:string|null;brand:string|null}|null=null;
 for(const a of groc){const t=await store.get('tasks',a.id);if(!t)continue;
  const r=readPref(t.title);const known=mine[prefKey(t.title)];
  const pref:GroceryPref={type:r.type||known?.type||null,brand:r.brand||known?.brand||null,any:known?.any||false};
  if(pref.type||pref.brand||pref.any)await store.update('tasks',t.id,{pref});
  if(!ask&&!pref.brand&&!pref.any)ask={taskId:t.id,title:t.title,type:pref.type,brand:null};}
 return ask;
}

/** Her answer, kept on the job and remembered for next time. "Any is fine" is remembered too, so Bear doesn't ask again. */
export async function rememberPref(store:BearStore,task:Task,pref:GroceryPref):Promise<GroceryPref>{
 const clean:GroceryPref={type:pref.type?.trim().slice(0,40)||null,brand:pref.brand?.trim().slice(0,40)||null,any:!!pref.any&&!pref.brand};
 await store.update('tasks',task.id,{pref:clean});
 const p=await ensureProfile(store);const key=prefKey(task.title);
 if(key)await store.update('profiles',p.id,{groceryPrefs:{...(p.groceryPrefs||{}),[key]:{...clean,at:new Date().toISOString()}}});
 return clean;
}
