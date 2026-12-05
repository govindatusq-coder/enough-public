// "What can I do here?" inside Lighten Load → Get it Done. She asks; Bear offers ONE thing she can do where she is (or at a place
// she picks), with the reason and a direct action. Weak or optional matches live here rather than in unsolicited alerts.
//
// Honesty rules: opening hours, stock and availability are never claimed. Unless she told Bear the hours, the suggestion says
// they weren't checked and links to Apple Maps to check. Being near a petrol station says nothing about her fuel: fuel is only
// suggested when fuel is an open task or she asked for fuel options.
import {todayISO} from '../domain/dates.ts';
import {actionable,errandsAt,isSensitive,type ErrandList,type ErrandTask} from './errands.ts';
import {leaveBy} from './digest.ts';
import {SERVES,distanceM,errandKindOf,type Place,type PlaceBook} from './model.ts';
import {AROUND_M,asPlace,type AroundPlace} from './around.ts';

// `around`: the real shops near her from the map (not saved), or null when they couldn't be looked up. Only used with `here`.
export interface HereInput{here:{lat:number;lng:number;accuracyM:number|null}|null;placeId:string|null;minutes:number|null;askFuel:boolean;tz:string;around?:AroundPlace[]|null}
export interface HereSuggestion{key:string;placeId:string;placeName:string;title:string;why:string;action:{label:string;url:string};
 caveats:string[];checkUrl:string;strength:'strong'|'weak';taskId:string|null;listId:string|null;
 // Set when the place is a shop from the map she hasn't saved, so she can keep it as one of her places.
 newPlace?:{name:string;lat:number;lng:number;address:string|null;kind:string}}
export interface HereResult{suggestion:HereSuggestion|null;why:string;near:{id:string;name:string;distanceM:number|null}[]}

const NEAR_M=500;
const mapsLink=(p:Place)=>`https://maps.apple.com/?q=${encodeURIComponent(p.name)}&ll=${p.lat},${p.lng}`;
const hm=(iso:string,tz:string)=>new Intl.DateTimeFormat('en-AU',{timeZone:tz,hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(iso)).replace(' ',' ');

export function whatCanIDoHere(input:HereInput,book:PlaceBook,tasks:(ErrandTask&{estimatedMinutes?:number})[],lists:ErrandList[],now:Date):HereResult{
 const today=todayISO(input.tz,now);
 // Where she is: the place she picked, or her saved places within reach of her position (allowing for its accuracy).
 const near=input.placeId?book.places.filter(p=>p.id===input.placeId).map(p=>({p,d:input.here?distanceM(input.here,p):null}))
  :input.here?book.places.map(p=>({p,d:distanceM(input.here!,p)})).filter(x=>x.d!<=Math.max(NEAR_M,x.p.radiusM+(input.here!.accuracyM||0))).sort((a,b)=>a.d!-b.d!):[];
 // The shops around her that she hasn't saved (a saved place at the same spot wins), nearest first.
 const unsaved=new Set<string>();
 if(input.here&&!input.placeId)for(const a of input.around||[]){
  if(a.distanceM>AROUND_M||book.places.some(p=>distanceM(p,a)<80))continue;unsaved.add(a.id);near.push({p:asPlace(a,now),d:a.distanceM});}
 const nearOut=near.map(x=>({id:x.p.id,name:x.p.name,distanceM:x.d==null?null:Math.round(x.d)}));
 if(!near.length)return {suggestion:null,near:nearOut,why:!input.here?'Type where you are, or pick one of your places.'
  :input.around===null?'Bear couldn’t look up the shops around you just now. Type where you are below.'
  :'Bear can’t see any shops within a few minutes of you. Type where you are below.'};
 const wrongNow=(placeId:string,key:string)=>book.feedback.some(f=>f.verdict==='wrong'&&f.placeId===placeId&&(f.taskId===key)&&(!f.until||Date.parse(f.until)>now.getTime()));
 const useful=(placeId:string,key:string)=>book.feedback.some(f=>f.verdict==='useful'&&f.placeId===placeId&&f.taskId===key);
 type C={s:HereSuggestion;rank:number[]};const cands:C[]=[];
 for(const {p,d} of near){
  const caveats=[p.hours?`Hours you gave: ${p.hours.text}.`:'Opening hours not checked.'];
  const fits=(min:number)=>input.minutes==null||min<=input.minutes;
  // A shop she hasn't saved is only offered for something it clearly sells ("milk" at a supermarket), never a vague "buy" or
  // "pick up", and ranks after her own places.
  const isUnsaved=unsaved.has(p.id),away=isUnsaved?0.05:0;
  const where=isUnsaved&&d!=null?`${p.name} (about ${d<100?'100':Math.round(d/50)*50} m away)`:p.name;
  // Strong: what is linked to this place and actionable (her list, a parcel confirmed ready).
  for(const g of errandsAt(p,book,tasks,lists,today,now)){const key=g.taskId||g.listId!;if(wrongNow(p.id,key))continue;
   const est=g.kind==='list'?Math.min(45,8+g.count*2):(tasks.find(t=>t.id===g.taskId)?.estimatedMinutes||10);
   let why=g.kind==='list'?`${g.count} thing${g.count===1?'':'s'} on your ${g.title} list, and ${p.name} is one of your places for it.`:`It’s ready to collect at ${p.name}.`;
   const cav=[...caveats];let urgent=0;
   if(g.deadline){const lb=leaveBy(g.deadline.at,d!=null&&d<NEAR_M?0:p.travelMinutes,now);
    why=`${g.title.charAt(0).toUpperCase()+g.title.slice(1)}: held until ${hm(g.deadline.at,input.tz)} today.`;urgent=-1;
    if(lb&&Date.parse(lb.leaveBy)<now.getTime())cav.unshift('It may be too late to make it today: check before you go.');}
   if(g.sensitive)why='Something on your list can be done here.';
   cands.push({s:{key,placeId:p.id,placeName:p.name,title:g.kind==='list'?`${g.title} list`:g.title,why,
    action:{label:g.kind==='list'?'Open the list':'Open it',url:g.url},caveats:fits(est)?cav:[`Might take longer than the time you have (about ${est} min).`,...cav],
    checkUrl:mapsLink(p),strength:'strong',taskId:g.taskId,listId:g.listId},rank:[urgent,fits(est)?0:1,useful(p.id,key)?0:1,d??0]});}
  // A list of hers this kind of place serves, even if she never linked them (her grocery list at a supermarket she just found).
  const listed=new Set<string>();
  for(const l of lists){if(cands.some(c=>c.s.placeId===p.id&&c.s.listId===l.id)||wrongNow(p.id,l.id))continue;
   const items=tasks.filter(t=>t.listId===l.id&&actionable(t,today));if(!items.length)continue;
   const kinds=items.map(t=>errandKindOf(t.title)).filter(Boolean) as string[];
   const k=errandKindOf(l.title)||(kinds.length*2>=items.length?kinds.sort((a,b)=>kinds.filter(x=>x===b).length-kinds.filter(x=>x===a).length)[0]:null);
   if(!k||k==='fuel'||(isUnsaved&&k==='shopping')||!(SERVES[p.kind] as string[]).includes(k))continue;
   items.forEach(t=>listed.add(t.id));const n=items.length;
   cands.push({s:{key:l.id,placeId:p.id,placeName:p.name,title:`${l.title} list`,why:isUnsaved?`${n} thing${n===1?'':'s'} on your ${l.title} list you could get at ${where}.`:`${n} thing${n===1?'':'s'} on your ${l.title} list you could get here.`,
    action:{label:'Open the list',url:`/bear/brain?open=${encodeURIComponent(l.id)}`},caveats:[...caveats,'Bear hasn’t checked whether they have everything.'],checkUrl:mapsLink(p),strength:'weak',taskId:null,listId:l.id},
    rank:[0.4+away,fits(Math.min(45,8+n*2))?0:1,useful(p.id,l.id)?0:1,d??0]});}
  // Weak: an open task this kind of place can serve, not linked to it ("buy sunscreen" at the shopping centre).
  for(const t of tasks){if(!actionable(t,today)||listed.has(t.id)||t.listId&&book.links.some(l=>l.listId===t.listId&&l.placeId===p.id))continue;
   if(cands.some(c=>c.s.placeId===p.id&&c.s.key===t.id))continue;
   const k=errandKindOf(t.title);if(!k||(isUnsaved&&k==='shopping')||!SERVES[p.kind].includes(k)||wrongNow(p.id,t.id))continue;
   if(k==='fuel'&&p.kind!=='petrol')continue;
   const sens=!!t.sensitive||isSensitive(t.title);
   cands.push({s:{key:t.id,placeId:p.id,placeName:p.name,title:sens?'Something on your list':t.title,why:k==='fuel'?`Fuel is on your list, and ${where} sells it.`:`${where} looks like a place you could do this.`,
    action:{label:'Open it',url:`/bear/brain/${encodeURIComponent(t.id)}`},caveats:[...caveats,...(k==='fuel'?[]:['Bear hasn’t checked whether they have it.'])],checkUrl:mapsLink(p),strength:'weak',taskId:t.id,listId:null},
    rank:[0.5+away,fits(t.estimatedMinutes||10)?0:1,useful(p.id,t.id)?0:1,(d??0)+1]});}
  // She asked about fuel and this is a petrol station: say what it is, and nothing about her tank.
  if(input.askFuel&&!isUnsaved&&p.kind==='petrol'&&!cands.some(c=>c.s.placeId===p.id))cands.push({s:{key:`fuel:${p.id}`,placeId:p.id,placeName:p.name,title:`Fuel at ${p.name}`,why:'You asked about fuel, and this is one of your saved petrol stations.',
   action:{label:'Directions',url:mapsLink(p)},caveats:[...caveats,'Bear can’t tell how much fuel you have or what it costs today.'],checkUrl:mapsLink(p),strength:'weak',taskId:null,listId:null},rank:[1,0,1,d??0]});
 }
 if(!cands.length){const shops=near.filter(x=>unsaved.has(x.p.id)).slice(0,3).map(x=>x.p.name);
  return {suggestion:null,near:nearOut,why:shops.length?`Nothing on your lists needs the shops around you right now (${shops.join(', ')}).`
   :near.length===1?`Nothing on your lists needs ${near[0].p.name} right now.`:'Nothing on your lists needs these places right now.'};}
 cands.sort((a,b)=>{for(let i=0;i<a.rank.length;i++)if(a.rank[i]!==b.rank[i])return a.rank[i]-b.rank[i];return 0;});
 const best=cands[0].s,np=unsaved.has(best.placeId)?near.find(x=>x.p.id===best.placeId)?.p:null;
 return {suggestion:np?{...best,newPlace:{name:np.name,lat:np.lat,lng:np.lng,address:np.address,kind:np.kind}}:best,near:nearOut,why:''};
}
