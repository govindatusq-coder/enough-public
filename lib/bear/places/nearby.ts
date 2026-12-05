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

export interface HereInput{here:{lat:number;lng:number;accuracyM:number|null}|null;placeId:string|null;minutes:number|null;askFuel:boolean;tz:string}
export interface HereSuggestion{key:string;placeId:string;placeName:string;title:string;why:string;action:{label:string;url:string};
 caveats:string[];checkUrl:string;strength:'strong'|'weak';taskId:string|null;listId:string|null}
export interface HereResult{suggestion:HereSuggestion|null;why:string;near:{id:string;name:string;distanceM:number|null}[]}

const NEAR_M=500;
const mapsLink=(p:Place)=>`https://maps.apple.com/?q=${encodeURIComponent(p.name)}&ll=${p.lat},${p.lng}`;
const hm=(iso:string,tz:string)=>new Intl.DateTimeFormat('en-AU',{timeZone:tz,hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(iso)).replace(' ',' ');

export function whatCanIDoHere(input:HereInput,book:PlaceBook,tasks:(ErrandTask&{estimatedMinutes?:number})[],lists:ErrandList[],now:Date):HereResult{
 const today=todayISO(input.tz,now);
 // Where she is: the place she picked, or her saved places within reach of her position (allowing for its accuracy).
 const near=input.placeId?book.places.filter(p=>p.id===input.placeId).map(p=>({p,d:input.here?distanceM(input.here,p):null}))
  :input.here?book.places.map(p=>({p,d:distanceM(input.here!,p)})).filter(x=>x.d!<=Math.max(NEAR_M,x.p.radiusM+(input.here!.accuracyM||0))).sort((a,b)=>a.d!-b.d!):[];
 const nearOut=near.map(x=>({id:x.p.id,name:x.p.name,distanceM:x.d==null?null:Math.round(x.d)}));
 if(!near.length)return {suggestion:null,near:nearOut,why:input.here?'None of your saved places is close by. Type where you are below.':'Type where you are, or pick one of your places.'};
 const wrongNow=(placeId:string,key:string)=>book.feedback.some(f=>f.verdict==='wrong'&&f.placeId===placeId&&(f.taskId===key)&&(!f.until||Date.parse(f.until)>now.getTime()));
 const useful=(placeId:string,key:string)=>book.feedback.some(f=>f.verdict==='useful'&&f.placeId===placeId&&f.taskId===key);
 type C={s:HereSuggestion;rank:number[]};const cands:C[]=[];
 for(const {p,d} of near){
  const caveats=[p.hours?`Hours you gave: ${p.hours.text}.`:'Opening hours not checked.'];
  const fits=(min:number)=>input.minutes==null||min<=input.minutes;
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
   if(!k||k==='fuel'||!(SERVES[p.kind] as string[]).includes(k))continue;
   items.forEach(t=>listed.add(t.id));const n=items.length;
   cands.push({s:{key:l.id,placeId:p.id,placeName:p.name,title:`${l.title} list`,why:`${n} thing${n===1?'':'s'} on your ${l.title} list you could get here.`,
    action:{label:'Open the list',url:`/bear/brain?open=${encodeURIComponent(l.id)}`},caveats:[...caveats,'Bear hasn’t checked whether they have everything.'],checkUrl:mapsLink(p),strength:'weak',taskId:null,listId:l.id},
    rank:[0.4,fits(Math.min(45,8+n*2))?0:1,useful(p.id,l.id)?0:1,d??0]});}
  // Weak: an open task this kind of place can serve, not linked to it ("buy sunscreen" at the shopping centre).
  for(const t of tasks){if(!actionable(t,today)||listed.has(t.id)||t.listId&&book.links.some(l=>l.listId===t.listId&&l.placeId===p.id))continue;
   if(cands.some(c=>c.s.placeId===p.id&&c.s.key===t.id))continue;
   const k=errandKindOf(t.title);if(!k||!SERVES[p.kind].includes(k)||wrongNow(p.id,t.id))continue;
   if(k==='fuel'&&p.kind!=='petrol')continue;
   const sens=!!t.sensitive||isSensitive(t.title);
   cands.push({s:{key:t.id,placeId:p.id,placeName:p.name,title:sens?'Something on your list':t.title,why:k==='fuel'?`Fuel is on your list, and ${p.name} sells it.`:`${p.name} looks like a place you could do this.`,
    action:{label:'Open it',url:`/bear/brain/${encodeURIComponent(t.id)}`},caveats:[...caveats,...(k==='fuel'?[]:['Bear hasn’t checked whether they have it.'])],checkUrl:mapsLink(p),strength:'weak',taskId:t.id,listId:null},
    rank:[0.5,fits(t.estimatedMinutes||10)?0:1,useful(p.id,t.id)?0:1,(d??0)+1]});}
  // She asked about fuel and this is a petrol station: say what it is, and nothing about her tank.
  if(input.askFuel&&p.kind==='petrol'&&!cands.some(c=>c.s.placeId===p.id))cands.push({s:{key:`fuel:${p.id}`,placeId:p.id,placeName:p.name,title:`Fuel at ${p.name}`,why:'You asked about fuel, and this is one of your saved petrol stations.',
   action:{label:'Directions',url:mapsLink(p)},caveats:[...caveats,'Bear can’t tell how much fuel you have or what it costs today.'],checkUrl:mapsLink(p),strength:'weak',taskId:null,listId:null},rank:[1,0,1,d??0]});
 }
 if(!cands.length)return {suggestion:null,near:nearOut,why:near.length===1?`Nothing on your lists needs ${near[0].p.name} right now.`:'Nothing on your lists needs these places right now.'};
 cands.sort((a,b)=>{for(let i=0;i<a.rank.length;i++)if(a.rank[i]!==b.rank[i])return a.rank[i]-b.rank[i];return 0;});
 return {suggestion:cands[0].s,near:nearOut,why:''};
}
