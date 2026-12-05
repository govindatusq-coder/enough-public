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
import {atHome,ideasFor,readMoment,type Setting} from './context.ts';

// `around`: the real shops near her from the map (not saved), or null when they couldn't be looked up. Only used with `here`.
export interface HereInput{here:{lat:number;lng:number;accuracyM:number|null}|null;placeId:string|null;minutes:number|null;askFuel:boolean;tz:string;around?:AroundPlace[]|null;
 // Suggestions she has already seen this time ("Something else").
 skip?:string[]}
export interface HereSuggestion{key:string;placeId:string;placeName:string;title:string;why:string;action:{label:string;url:string};
 caveats:string[];checkUrl:string;strength:'strong'|'weak';taskId:string|null;listId:string|null;
 // Set when the place is a shop from the map she hasn't saved, so she can keep it as one of her places.
 newPlace?:{name:string;lat:number;lng:number;address:string|null;kind:string}}
export interface HereResult{suggestion:HereSuggestion|null;why:string;near:{id:string;name:string;distanceM:number|null}[];
 // How Bear read the moment ("At home · Friday evening · 15 min"), and whether to ask if she's at home (no home saved yet).
 where?:{setting:Setting;label:string};askHome?:boolean}

const NEAR_M=500;
const mapsLink=(p:Place)=>`https://maps.apple.com/?q=${encodeURIComponent(p.name)}&ll=${p.lat},${p.lng}`;
const hm=(iso:string,tz:string)=>new Intl.DateTimeFormat('en-AU',{timeZone:tz,hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(iso)).replace(' ',' ');

export function whatCanIDoHere(input:HereInput,book:PlaceBook,tasks:(ErrandTask&{estimatedMinutes?:number})[],lists:ErrandList[],now:Date):HereResult{
 const today=todayISO(input.tz,now);const skip=new Set(input.skip||[]);
 // At home (she told Bear where home is, and she's within about 150 m of it)? Then shops nearby don't matter.
 const home=input.placeId?false:atHome(book.home,input.here);
 // Where she is: the place she picked, or her saved places within reach of her position (allowing for its accuracy).
 const near=input.placeId?book.places.filter(p=>p.id===input.placeId).map(p=>({p,d:input.here?distanceM(input.here,p):null}))
  :input.here?book.places.map(p=>({p,d:distanceM(input.here!,p)})).filter(x=>x.d!<=Math.max(NEAR_M,x.p.radiusM+(input.here!.accuracyM||0))).sort((a,b)=>a.d!-b.d!):[];
 // The shops around her that she hasn't saved (a saved place at the same spot wins), nearest first.
 const unsaved=new Set<string>();
 if(home)near.length=0;
 if(input.here&&!input.placeId&&!home)for(const a of input.around||[]){
  if(a.distanceM>AROUND_M||book.places.some(p=>distanceM(p,a)<80))continue;unsaved.add(a.id);near.push({p:asPlace(a,now),d:a.distanceM});}
 const nearOut=near.map(x=>({id:x.p.id,name:x.p.name,distanceM:x.d==null?null:Math.round(x.d)}));
 const setting:Setting=home?'home':input.placeId||near.some(x=>x.d==null||x.d<=250)?'shops':input.here&&book.home?'out':'unknown';   // without a saved home, Bear can't tell "out" from home
 const moment=readMoment(now,input.tz,setting,input.minutes);
 const askHome=!!input.here&&!input.placeId&&!book.home&&(input.here.accuracyM??0)<=800;
 const noneWhy=!input.here&&!input.placeId?'Type where you are, or pick one of your places.'
  :home?'Nothing on your lists fits right now at home. Enjoy the break.'
  :input.placeId||near.length?'':input.around===null?'Bear couldn’t look up the shops around you just now. Type where you are below.'
  :'Nothing on your lists fits right now, and Bear can’t see any shops within a few minutes of you.';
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
  for(const g of errandsAt(p,book,tasks,lists,today,now)){const key=g.taskId||g.listId!;if(wrongNow(p.id,key)||skip.has(key))continue;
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
  for(const l of lists){if(cands.some(c=>c.s.placeId===p.id&&c.s.listId===l.id)||wrongNow(p.id,l.id)||skip.has(l.id))continue;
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
   if(cands.some(c=>c.s.placeId===p.id&&c.s.key===t.id)||skip.has(t.id))continue;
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
 // One answer: the best of what her places offer and what fits the moment (a call while places are open, something online
 // at home this evening, a job that needs her at home). Linked errands at her own places come first; a possibility at a shop
 // she hasn't saved ranks below a task that's due and fits.
 const placeScore=(c:C)=>{const [u,f,us,d]=c.rank;const base=c.s.strength==='strong'?7:unsaved.has(c.s.placeId)?(c.s.listId?2.8:2.6):(c.s.listId?3.2:3);
  return base+(u<0?2:0)-(f?2:0)+(us?0:0.5)-Math.min(1,(d||0)/2000);};
 cands.sort((a,b)=>{for(let i=0;i<a.rank.length;i++)if(a.rank[i]!==b.rank[i])return a.rank[i]-b.rank[i];return 0;});
 const ctxId=`ctx:${setting}`;
 const ideas=ideasFor(tasks,moment,today,new Set([...skip,...cands.map(c=>c.s.taskId).filter((x):x is string=>!!x)])).filter(i=>!wrongNow(ctxId,i.key));
 const bestPlace=cands[0]?{s:cands[0].s,score:placeScore(cands[0])}:null;
 const bestIdea=ideas[0]?{s:{key:ideas[0].key,placeId:ctxId,placeName:moment.label,title:ideas[0].title,why:ideas[0].why,action:{label:'Open it',url:`/bear/brain/${encodeURIComponent(ideas[0].taskId)}`},
  caveats:[],checkUrl:'',strength:(ideas[0].score>=3?'strong':'weak') as 'strong'|'weak',taskId:ideas[0].taskId,listId:null} satisfies HereSuggestion,score:ideas[0].score}:null;
 const where={setting,label:moment.label};
 if(!bestPlace&&!bestIdea){const shops=near.filter(x=>unsaved.has(x.p.id)).slice(0,3).map(x=>x.p.name);
  return {suggestion:null,near:nearOut,where,askHome,why:noneWhy||(shops.length?`Nothing on your lists needs the shops around you right now (${shops.join(', ')}).`
   :near.length===1?`Nothing on your lists needs ${near[0].p.name} right now.`:'Nothing on your lists needs these places right now.')};}
 if(bestIdea&&(!bestPlace||bestIdea.score>bestPlace.score))return {suggestion:bestIdea.s,near:nearOut,where,askHome,why:''};
 const best=bestPlace!.s,np=unsaved.has(best.placeId)?near.find(x=>x.p.id===best.placeId)?.p:null;
 return {suggestion:np?{...best,newPlace:{name:np.name,lat:np.lat,lng:np.lng,address:np.address,kind:np.kind}}:best,near:nearOut,where,askHome,why:''};
}
