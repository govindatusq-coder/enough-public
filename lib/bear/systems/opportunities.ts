// Proactive Help, Phase 2: candidate moments to help (daily, weekly, seasonal, and dates she gave Bear), and the deterministic
// decision about which (if any) is worth a notification. Pure: everything comes from her profile, her open tasks and the
// clock, so every decision can be tested. Candidates are not a schedule; most are never sent.
//
// Conservative by design: general knowledge only ever offers ("Dinner sorted?"), the season plus what she picked only ever
// asks ("Any Christmas gifts still to sort?"), her own past choices are called "you've saved before" (never "your favourite"),
// and only what she confirmed (Emma's birthday) is planned around. Nothing claims work that hasn't been done.
import type {Profile,Task} from '../domain/types.ts';
import {addDays,daysBetween,localParts,todayISO,zonedDateTime} from '../domain/dates.ts';
import {fill,systemById} from './catalogue.ts';
import {matchTitles} from './match.ts';
import {armOf} from './insights.ts';
import {giftIdeas} from './gifts.ts';
import {settledDays} from '../adaptive/learning.ts';
import {repeatsIn,everyText,alreadyOpen,leadFor,type DoneJob} from '../understand/repeats.ts';
import type {Engagement,Fact,Knowledge,OppState,Opportunity,Prepared,WindowKey} from './types.ts';

const DAY=86400e3;
const WD=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const wdOf=(d:string)=>new Date(`${d}T12:00:00Z`).getUTCDay();
const nice=(d:string)=>`${WD[wdOf(d)].slice(0,3)} ${+d.slice(8,10)} ${MON[+d.slice(5,7)-1]}`;
const ISO=/^\d{4}-\d{2}-\d{2}$/;
const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
// The minute each window starts on her clock (Bear's suggestion goes at the start of a window she chose).
export const WINDOW_MINUTE:Record<WindowKey,number>={morning:8*60+30,lunch:12*60+30,afternoon:15*60+30,evening:19*60,weekend:10*60};

// ---------- dates that move ----------
function nthWeekday(year:number,month:number,weekday:number,n:number){const first=new Date(Date.UTC(year,month-1,1)).getUTCDay();const day=1+((weekday-first+7)%7)+(n-1)*7;return `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;}
export function easterSunday(y:number){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mo=Math.floor((h+l-7*m+114)/31),da=((h+l-7*m+114)%31)+1;
 return `${y}-${String(mo).padStart(2,'0')}-${String(da).padStart(2,'0')}`;}
// Only for the countries Bear knows; anywhere else, no regional date is assumed.
export function regionalDates(country:string|null|undefined,year:number):{key:string;date:string;label:string}[]{
 if(country!=='AU'&&country!=='US'&&country!=='CA')return [];
 const out=[{key:'mothers-day',date:nthWeekday(year,5,0,2),label:'Mother’s Day'},
  {key:'fathers-day',date:country==='AU'?nthWeekday(year,9,0,1):nthWeekday(year,6,0,3),label:'Father’s Day'}];
 if(country==='AU'){const e=easterSunday(year);out.push({key:'easter',date:addDays(e,-2),label:'The Easter long weekend'});}
 return out;
}

// ---------- what Bear knows ----------
export interface OppInput{profile:Profile;tasks:Task[];now:Date;env?:Record<string,string|undefined>;
 /** Her done jobs with when each was finished, for the jobs she does on a steady rhythm. Optional: none, no repeats. */
 done?:DoneJob[]}
interface Ctx{tz:string;today:string;cats:Set<string>;house:Set<string>;week:string|null;windows:WindowKey[];country:string|null;facts:Fact[];p:Profile;open:Task[]}
function ctxOf(i:OppInput):Ctx{
 const p=i.profile;const tz=p.lifeRhythm?.timezone||'Australia/Sydney';const pro=p.proactive||{on:false};
 return {tz,today:todayISO(tz,i.now),cats:new Set(pro.categories||[]),house:new Set(pro.household||[]),week:pro.week||null,windows:(pro.windows||[]) as WindowKey[],
  country:p.country||p.temporal?.answers?.country as string||null,facts:p.facts||[],p,open:i.tasks.filter(t=>t.status==='open'&&!t.isDemo)};
}
const kept=(c:Ctx,ids:string[])=>Object.values(c.p.systems||{}).filter(s=>ids.includes(s.id)).flatMap(s=>s.items);
const hasKids=(c:Ctx)=>['baby','preschool','primary','teen'].some(x=>c.house.has(x));
const workday=(c:Ctx,d:string)=>c.week==='mon_fri'?wdOf(d)>=1&&wdOf(d)<=5:true;
// A date-valued fact's next occurrence on or after today (birthdays and anniversaries repeat each year).
function nextOf(value:string,today:string,yearly:boolean){if(!ISO.test(value))return null;if(!yearly)return value>=today?value:null;
 let y=+today.slice(0,4);let d=`${y}${value.slice(4)}`;if(d<today){y++;d=`${y}${value.slice(4)}`;}return d;}
const DATED:Record<string,{system:string;task:(f:Fact)=>string;lead:number;line:(f:Fact,d:string)=>string;yearly?:boolean}>={
 rego_due:{system:'135',lead:21,task:()=>'Renew the car rego',line:(_,d)=>`The car rego is due ${nice(d)}.`},
 renews:{system:'075',lead:21,task:f=>`Renewal: ${systemById(f.system||'075')?.name||'renewal'}`,line:(f,d)=>`${systemById(f.system||'075')?.name||'A renewal'} comes up on ${nice(d)}.`},
 due:{system:'134',lead:10,task:f=>`Pay: ${systemById(f.system||'134')?.name||'bill'}`,line:(_,d)=>`Something you told Bear about is due ${nice(d)}.`},
 runs_out:{system:'088',lead:7,task:()=>'Renew the prescription',line:(_,d)=>`Your script runs out around ${nice(d)}.`},
 vax_due:{system:'124',lead:14,task:()=>'Book the vet for vaccinations',line:(_,d)=>`The pet vaccination is due ${nice(d)}.`},
 form_due:{system:'044',lead:3,task:()=>'Return the school form',line:(_,d)=>`The school form is due back ${nice(d)}.`},
 trip_date:{system:'051',lead:4,task:()=>'Pack for the trip',line:(_,d)=>`You’re away from ${nice(d)}.`},
 party_date:{system:'048',lead:14,task:()=>'Party preparation',line:(_,d)=>`The party is on ${nice(d)}.`},
 camp_date:{system:'125',lead:7,task:()=>'Get ready for camp',line:(_,d)=>`Camp starts ${nice(d)}.`},
 move_date:{system:'139',lead:28,task:()=>'Moving checklist',line:(_,d)=>`Moving day is ${nice(d)}.`},
 leave_from:{system:'107',lead:7,task:()=>'Handover before leave',line:(_,d)=>`Your leave starts ${nice(d)}.`},
 hosting_date:{system:'022',lead:5,task:()=>'Hosting preparation',line:(_,d)=>`You’re hosting on ${nice(d)}.`},
 school_back:{system:'049',lead:10,task:()=>'Back-to-school jobs',line:(_,d)=>`School goes back ${nice(d)}.`},
 holidays_start:{system:'039',lead:21,task:()=>'Plan the school holidays',line:(_,d)=>`School holidays start ${nice(d)}.`},
 anniversary:{system:'024',lead:14,yearly:true,task:()=>'Anniversary plans',line:(_,d)=>`Your anniversary is ${nice(d)}.`},
};

// ---------- candidates ----------
// Everything that could be worth offering on day d. Relevance to what she picked is checked here; pacing and history later.
export function candidatesOn(i:OppInput,d:string):Opportunity[]{
 const c=ctxOf(i);const out:Opportunity[]=[];const wd=wdOf(d);const md=d.slice(5);const year=+d.slice(0,4);
 // The answers that fit: something prepared can be shown; it can become a to-do (or a checklist) when there is one to make;
 // ideas can be remembered for next time.
 const o=(x:Omit<Opportunity,'actions'>&{actions?:Opportunity['actions']})=>out.push({actions:x.prepared
  ?['show',...(x.task||x.prepared.kind==='checklist'?['sort' as const]:[]),...(x.prepared.kind==='ideas'?['remember' as const]:[]),'done','later','irrelevant']
  :['sort','done','later','irrelevant'],...x});
 // A dated offer is worth making from its lead day until a few days later (never on the day itself), so one busy day or a
 // "Not today" doesn't lose it.
 const inWindow=(until:number|null,lead:number)=>until!==null&&until<=lead&&until>=Math.max(1,lead-3);
 // The same thing already on her list for that day: a task due then that is about it (the same kind of help, or the same words).
 const onList=(day:string,text:string,system:string)=>c.open.some(t=>t.dueAt?.slice(0,10)===day&&(matchTitles([t.title],{})[0]?.system.id===system||
  norm(t.title).split(' ').some(w=>w.length>3&&norm(text).split(' ').includes(w))));
 // Daily: dinner on a working afternoon (offered, never assumed unsorted). Her own saved dinners first, said as hers.
 if(c.cats.has('meals')&&workday(c,d)){
  const swim=c.facts.filter(f=>f.key==='activity_day'&&f.value===WD[wd]&&f.level==='confirmed');
  const mine=kept(c,['004','001','003']).filter(x=>x.level==='confirmed'||x.level==='observed').map(x=>x.text);
  const tpl=systemById('004')!.items;const k=(daysBetween('2026-01-05',d)||0)%tpl.length;   // a different few each day
  const ideas=[...new Map([...mine.slice(0,2),...tpl.slice(k),...tpl.slice(0,k)].map(x=>[norm(x),x])).values()].slice(0,3);
  const busy=swim.length?`${swim[0].subject?swim[0].subject.charAt(0).toUpperCase()+swim[0].subject.slice(1):'An activity'} tonight. `:'';
  o({id:`dinner-${d}`,systemId:'004',cycle:'daily',knowledge:swim.length?'confirmed':mine.length?'personal':'general',date:d,slots:['afternoon','lunch','morning'],
   title:busy?`${busy.trim()} Dinner sorted?`:'Dinner sorted?',body:`I’ve got three easy dinner ideas${busy?' for a busy night':''}${mine.length?', including ones you’ve saved before':''}.`,
   prepared:{kind:'ideas',heading:'Three easy dinner ideas',items:ideas,note:mine.length?'Ones you’ve saved before come first.':'Ideas only: Bear doesn’t know your family’s tastes or dietary needs yet.'},
   outcome:'deliver',value:swim.length?0.75:0.55});
 }
 // Weekly: the day before her shop, her usual groceries (only once she has them and told Bear her shop day).
 const staples=kept(c,['002','006','009']);const shopDay=c.facts.find(f=>f.key==='shop_day'&&WD.includes(f.value))?.value;
 if(staples.length&&shopDay&&WD[(wd+1)%7]===shopDay){
  const onList=new Set(c.open.filter(t=>t.listId).map(t=>norm(t.title)));const need=staples.map(x=>x.text).filter(x=>!onList.has(norm(x)));
  if(need.length)o({id:`shop-${d}`,systemId:'002',cycle:'weekly',knowledge:'confirmed',date:d,slots:['afternoon','evening','weekend','morning'],
   title:`Shopping ${shopDay==='Sunday'||shopDay==='Saturday'?'this weekend':'tomorrow'}?`,body:`Your usual groceries are ready to add (${need.length} ${need.length===1?'thing':'things'}).`,
   prepared:{kind:'checklist',heading:'Your usual groceries',items:need},outcome:'deliver',value:0.6,actions:['show','sort','done','later','irrelevant']});
 }
 // Weekly: Sunday, next week a little lighter, only when there is something real to put in it.
 if(c.cats.has('planning')&&wd===0){const plan=weekPlan(c,d);
  if(plan.length)o({id:`plan-${d}`,systemId:'025',cycle:'weekly',knowledge:'confirmed',date:d,slots:['afternoon','evening','weekend','morning'],
   title:'Next week, a little lighter.',body:`Your week ahead is ready: ${plan.length} ${plan.length===1?'thing':'things'} in one place.`,
   prepared:{kind:'plan',heading:'Your week ahead',items:plan},outcome:'deliver',value:0.7});}
 // Seasonal: Christmas, only for someone who picked celebrations, only ever asked (never assumed she celebrates it).
 if(c.cats.has('celebrations')&&md>='12-01'&&md<='12-20')
  o({id:`christmas-${year}`,systemId:'015',cycle:'seasonal',knowledge:'contextual',date:d,slots:['afternoon','evening','weekend','lunch'],
   title:'Any Christmas gifts still to sort?',body:'If you’d like, Bear can keep track of who’s on your list and ideas for each.',prepared:null,outcome:'clarify',value:0.5,
   capture:{label:'Who’s still on your list?',placeholder:'e.g. Mum, Emma, teacher',item:'Gift for {x}'}});
 // Seasonal: Mother’s Day, Father’s Day, Easter (dates for her country only), asked a week or two before.
 if(c.cats.has('celebrations')||c.cats.has('planning'))for(const r of regionalDates(c.country,year)){
  const until=daysBetween(d,r.date)??-1;const lead=r.key==='easter'?7:14;
  if(until<3||until>lead)continue;if(r.key==='easter'&&!c.cats.has('planning'))continue;
  o({id:`${r.key}-${year}`,systemId:r.key==='easter'?'141':'016',cycle:'seasonal',knowledge:'contextual',date:d,slots:['afternoon','evening','weekend','lunch'],
   title:r.key==='easter'?`${r.label} starts ${nice(r.date)}.`:`${r.label} is ${nice(r.date)}.`,body:r.key==='easter'?'Want a short list before the shops get busy?':'Anything you’d like to sort for it?',prepared:null,outcome:'clarify',value:0.4});
 }
 // Seasonal: back to school (school-age children she told Bear about), asked in the usual window for her country.
 if(c.cats.has('school')&&(c.house.has('primary')||c.house.has('teen'))&&((c.country==='AU'&&md>='01-12'&&md<='01-27')||((c.country==='US'||c.country==='CA')&&md>='08-10'&&md<='08-28'))
  &&!c.facts.some(f=>f.key==='school_back'))
  o({id:`back-to-school-${year}`,systemId:'049',cycle:'seasonal',knowledge:'contextual',date:d,slots:['afternoon','evening','weekend'],
   title:'School going back soon?',body:'Bear has a back-to-school list ready to tick through, if it helps.',prepared:{kind:'checklist',heading:'Back to school',items:systemById('049')!.items},outcome:'deliver',value:0.5});
 // Seasonal: tax time (AU July; elsewhere not assumed).
 if(c.cats.has('bills')&&c.country==='AU'&&md>='07-03'&&md<='07-24')
  o({id:`tax-${year}`,systemId:'079',cycle:'seasonal',knowledge:'contextual',date:d,slots:['evening','weekend','afternoon'],
   title:'Tax time.',body:'Here’s a short list of what’s usually needed, if you’re doing your return.',prepared:{kind:'checklist',heading:'For your tax return',items:systemById('079')!.items},outcome:'deliver',value:0.4});
 // Monthly / annual: a confirmed birthday three weeks out (or her chosen notice), with the gift ideas she saved.
 for(const f of c.facts.filter(x=>x.key==='birthday'&&x.level==='confirmed'&&x.subject)){
  const next=nextOf(f.value,c.today,true);if(!next)continue;
  const notice=c.facts.find(x=>x.key==='birthday_notice'&&x.subject===f.subject)?.value;const lead=notice==='A week'?7:notice==='Two weeks'?14:21;
  const until=daysBetween(d,next);if(!inWindow(until,lead))continue;
  const ideas=Object.values(c.p.systems||{}).filter(s=>(s.id==='013'||s.id==='019')&&norm(s.person||'')===norm(f.subject!)).flatMap(s=>s.items.map(x=>x.text));
  const giftTasks=c.open.filter(t=>norm(t.title).includes(norm(f.subject!))).map(t=>t.title);const all=[...ideas,...giftTasks];
  o({id:`birthday-${norm(f.subject!).replace(/ /g,'-')}-${next.slice(0,4)}`,systemId:'014',cycle:'monthly',knowledge:'confirmed',date:d,slots:['afternoon','evening','weekend','lunch','morning'],
   title:`${f.subject}’s birthday is ${until===7?'in a week':until!%7===0?`in ${until!/7} weeks`:`in ${until} days`} (${nice(next)}).`,person:f.subject,body:all.length?`You’ve saved ${all.length===1?'one gift idea':`${all.length} gift ideas`}: ${all.slice(0,2).join(', ')}.`:'Want to start some gift ideas?',
   prepared:all.length?{kind:'gifts',heading:`Ideas for ${f.subject}`,items:all}:null,outcome:all.length?'deliver':'offer',value:0.8,task:{title:`${f.subject}’s birthday present`,due:addDays(next,-3)}});
 }
 // Event: dates she gave Bear (rego, renewals, trips, forms…), a set time before; and a car service worked out from the last one.
 for(const f of c.facts){const k=DATED[f.key];if(!k||f.level!=='confirmed')continue;const next=nextOf(f.value,c.today,!!k.yearly);if(!next||!inWindow(daysBetween(d,next),k.lead))continue;
  if(onList(next,k.task(f),k.system))continue;   // already on her list for that day
  o({id:`date-${f.key}-${norm(f.subject||'')}-${next}`,systemId:k.system,cycle:'event',knowledge:'confirmed',date:d,slots:['afternoon','morning','lunch','evening','weekend'],
   title:k.line(f,next),body:'Want it on your list with the date?',prepared:null,outcome:'offer',value:0.7,task:{title:k.task(f),due:next},actions:['sort','done','later','irrelevant']});}
 const last=c.facts.find(f=>f.key==='last_service'&&ISO.test(f.value));const every=c.facts.find(f=>f.key==='service_every')?.value;
 if(last&&(every==='Every 12 months'||every==='Every 6 months')){const due=addDays(last.value,every==='Every 6 months'?182:365);
  if(inWindow(daysBetween(d,due),21)&&!onList(due,'Book the car service','072')&&!c.open.some(t=>/service/i.test(t.title)))
   o({id:`date-service-${due}`,systemId:'072',cycle:'event',knowledge:'confirmed',date:d,slots:['afternoon','morning','lunch','evening','weekend'],
    title:`The car service is due around ${nice(due)}.`,body:`Worked out from the last one (${nice(last.value)}). Want it on your list?`,prepared:null,outcome:'offer',value:0.65,task:{title:'Book the car service',due},actions:['sort','done','later','irrelevant']});}
 // Asked for: gift ideas she requested ("find a few ideas for each"), ready the next day, for up to a week. Only ever because she
 // asked; the ideas are common starting points for who each person is to her, and say so.
 for(const r of c.p.prepRequests||[]){if(r.kind!=='gifts'||d<r.ready||(daysBetween(r.ready,d)??9)>6)continue;
  const g=giftIdeas(r.names,c.p);const found=r.research?.byWho||{};const links:{label:string;url:string}[]=[];
  const items=g.map(x=>{const name=x.name.charAt(0).toUpperCase()+x.name.slice(1);const web=found[x.who];
   if(!web?.length)return `${name}: ${x.ideas.join('; ')}`;
   for(const w of web)if(w.source&&!links.some(l=>l.url===w.source!.url))links.push({label:w.source.title.slice(0,60),url:w.source.url});
   return `${name}: ${web.map(w=>w.idea).join('; ')}`;});
  const researched=g.some(x=>found[x.who]?.length);
  o({id:`gifts-ready-${r.id}`,systemId:r.systemId,cycle:'event',knowledge:'personal',date:d,slots:['afternoon','evening','lunch','morning','weekend'],requested:true,
   title:'Gift ideas are ready.',body:`A few ideas each for ${r.names.length>3?`${r.names.slice(0,3).join(', ')} and ${r.names.length-3} more`:r.names.join(', ').replace(/, ([^,]*)$/,' and $1')}, as you asked.`,
   prepared:{kind:'gifts',heading:'Gift ideas',items,links:links.slice(0,6),
    note:researched?'Ideas Bear found on the web (where it could) for who each person is to you, like a teacher or Mum. Bear hasn’t checked prices or stock, so look before you buy.'
     :'Common starting points for each person, not researched products or prices. Tell Bear more about someone for better ideas next time.'},
   outcome:'deliver',value:0.9,actions:['show','done','later']});
 }
 // Event: something dated on her list (Bear's calendar), or in her Outlook calendar when she connected it, that a checklist
 // system knows how to prepare for, a set time before: "Camp is Fri 12 Dec. Want the camp list ready to tick through?"
 // Matched by Bear's own rules, never guessed by a model. An Outlook event that is also on her list counts once.
 const dated=c.open.filter(t=>t.dueAt).map(t=>({id:t.id,texts:[t.title,t.sorted?.originalInput||''].filter(Boolean),title:t.title,due:t.dueAt!.slice(0,10),outlook:false}));
 if(c.p.proactive?.calendar!==false)for(const e of c.p.calendarMoments?.events||[])
  if(!dated.some(x=>x.due===e.date&&norm(x.title)===norm(e.title)))dated.push({id:`cal-${e.id}`,texts:[e.title],title:e.title,due:e.date,outlook:true});
 for(const t of dated){const due=t.due;if(due<c.today)continue;
  const m=eventMatch(t.texts,c);const lead=m?EVENT_LEAD[m.system.id]:undefined;if(!m||lead===undefined||!inWindow(daysBetween(d,due),lead))continue;
  const s=m.system;
  const inst=c.p.systems?.[m.person?`${s.id}:${norm(m.person).replace(/ /g,'-')}`:s.id];
  if(inst&&Date.parse(inst.updatedAt)>Date.parse(`${d}T00:00:00Z`)-30*DAY)continue;   // she set it up for this one already
  if(out.some(o=>o.systemId===s.id))continue;                                         // one per kind of event a day
  const heading=fill(s.title,{person:m.person});
  o({id:`event-${s.id}-${t.id}`,systemId:s.id,cycle:'event',knowledge:'confirmed',date:d,slots:['afternoon','evening','weekend','morning','lunch'],person:m.person,
   title:`${t.title.replace(/[.!]+$/,'')}: ${nice(due)}.`,body:`${t.outlook?`From your ${t.id.startsWith('cal-g-')?'Google':'Outlook'} calendar. `:''}A list is ready to tick through: ${heading}.`,
   prepared:{kind:'checklist',heading,items:(inst?.items.map(x=>x.text)||[]).concat(s.items).filter((x,k,a)=>a.findIndex(y=>norm(y)===norm(x))===k).slice(0,12),
    note:inst?'Your list from last time, plus the usual things.':'The usual things. Tick what applies; nothing is added until you say so.'},
   outcome:'deliver',value:0.7,actions:['show','sort','done','later','irrelevant']});
 }
 // Her own rhythm: a job she has done on steady gaps (three times or more, or twice a year apart) is offered again shortly
 // before the next one looks due, unless it's already on her list. Worked out from her done jobs only; never added unasked.
 if(i.done?.length&&i.env?.BEAR_REPEATS!=='off')for(const r of repeatsIn(i.done,c.tz)){
  if(!inWindow(daysBetween(d,r.next),leadFor(r))||alreadyOpen(r,c.open))continue;
  const sys=matchTitles([r.title],{})[0]?.system.id||'031';
  o({id:`repeat-${r.key.replace(/ /g,'-').slice(0,60)}-${r.next}`,systemId:sys,cycle:'event',knowledge:'personal',date:d,slots:['afternoon','morning','lunch','evening','weekend'],
   title:r.yearly?`You did “${r.title}” around this time last year.`:`You’ve done “${r.title}” ${everyText(r)}.`,
   body:`The last one was ${nice(r.last)}, so the next looks due around ${nice(r.next)}. Want it on your list?`,prepared:null,outcome:'offer',value:0.6,
   task:{title:r.title,due:r.next},actions:['sort','done','later','irrelevant']});
 }
 return out;
}
// The checklist system an event is for, by Bear's rules, and only a kind of help she asked for.
function eventMatch(texts:string[],c:Ctx){
 const m=matchTitles(texts,{household:c.house.size?[...c.house] as never:null,categories:c.cats.size?[...c.cats] as never:null})[0];
 if(!m||m.score<2||EVENT_LEAD[m.system.id]===undefined)return null;
 if(c.cats.size&&!m.system.cats.some(x=>c.cats.has(x)))return null;
 return m;
}
// Which Outlook events are worth keeping: only those Bear's rules match to a checklist it can prepare (camp, a trip, a party),
// from today on. Everything else in her calendar is left where it is and never stored.
export function calendarMatches(events:{id:string;title:string;date:string}[],i:OppInput){
 const c=ctxOf(i);return events.filter(e=>ISO.test(e.date)&&e.date>=c.today&&!!eventMatch([e.title],c)).slice(0,30);
}
// How far ahead each kind of event is worth preparing for (days).
const EVENT_LEAD:Record<string,number>={'125':7,'048':14,'051':4,'052':3,'053':14,'054':2,'056':1,'060':1,'061':5,'062':3,'022':5,'107':7,'139':28,'141':3,'100':1};
// The week ahead from what's real: what's due, confirmed birthdays and activities, her shop day, and easy dinners on busy nights.
function weekPlan(c:Ctx,sunday:string):string[]{
 const from=addDays(sunday,1),to=addDays(sunday,7);const out:string[]=[];
 for(const t of c.open.filter(t=>t.dueAt&&t.dueAt.slice(0,10)>=from&&t.dueAt.slice(0,10)<=to).sort((a,b)=>a.dueAt!.localeCompare(b.dueAt!)).slice(0,8))out.push(`${WD[wdOf(t.dueAt!.slice(0,10))].slice(0,3)}: ${t.title}`);
 for(const f of c.facts.filter(f=>f.key==='birthday'&&f.level==='confirmed'&&f.subject)){const n=nextOf(f.value,from,true);if(n&&n<=to)out.push(`${WD[wdOf(n)].slice(0,3)}: ${f.subject}’s birthday`);}
 const dinners=kept(c,['004','001']).map(x=>x.text);
 for(const f of c.facts.filter(f=>f.key==='activity_day'&&WD.includes(f.value)&&f.level==='confirmed'))
  out.push(`${f.value.slice(0,3)}: ${f.subject?f.subject.charAt(0).toUpperCase()+f.subject.slice(1):'Activity'}${dinners.length?` (easy dinner: ${dinners[(WD.indexOf(f.value))%dinners.length]})`:''}`);
 const shop=c.facts.find(f=>f.key==='shop_day'&&WD.includes(f.value))?.value;if(shop&&kept(c,['002']).length)out.push(`${shop.slice(0,3)}: shop (your usual groceries are saved)`);
 // Things she started with Bear's help that have no date yet (the Christmas gifts she listed), and the easy dinners she kept.
 const mine=new Set(Object.values(c.p.systems||{}).map(s=>s.listId).filter(Boolean));
 const loose=c.open.filter(t=>!t.dueAt&&t.listId&&mine.has(t.listId)).map(t=>t.title);
 if(loose.length)out.push(`Still to sort: ${loose.slice(0,4).join(', ')}${loose.length>4?` and ${loose.length-4} more`:''}`);
 if(dinners.length&&out.length)out.push(`Easy dinners for busy nights: ${dinners.slice(0,3).join(', ')}`);
 return out;
}

// ---------- deciding ----------
export interface Decided extends Opportunity{at:string|null;why:string;engagement?:Engagement;arm?:string}
// Same moment, another day or year: dinner-2026-12-07 and dinner-2026-12-09 are both "dinner".
export const familyOf=(id:string)=>id.replace(/-\d{4}(-\d{2}-\d{2})?$/,'');
// What she's done with what Bear offered, up to now (a planned notification that hasn't gone yet isn't history).
const pastOf=(p:Profile,now:Date)=>Object.entries(p.oppHistory||{}).filter(([,x])=>Date.parse(x.at)<=now.getTime()).map(([id,x])=>({id,...x}));
// Is this opportunity still possible for her? (on, relevant, not suppressed, not already answered). Null means yes.
export function allowed(p:Profile,o:Opportunity,now:Date,browsing=false):string|null{
 if(!p.proactive?.on)return 'off';
 if(p.proactive.pausedUntil&&Date.parse(p.proactive.pausedUntil)>now.getTime())return 'paused';
 const h=p.systemHints?.[o.systemId];if(h?.until&&Date.parse(h.until)>now.getTime())return 'suppressed';
 const mute=p.oppMuted?.[familyOf(o.id)];if(mute&&Date.parse(mute.until)>now.getTime())return 'not relevant';   // this moment, not the whole kind of help
 if((h?.weight||0)<=-2)return 'less like this';
 const x=p.oppHistory?.[o.id];if(!x||Date.parse(x.at)>now.getTime())return null;
 const ago=(now.getTime()-Date.parse(x.at))/DAY;
 if(x.state==='done'||x.state==='accepted'||x.state==='irrelevant')return `already ${x.state}`;
 // "Not today" is about timing, not the idea: a dated one is back tomorrow, while it still matters; a seasonal one in a few days.
 const tz=p.lifeRhythm?.timezone||'Australia/Sydney';
 if(x.state==='later'&&(o.cycle==='seasonal'||o.cycle==='weekly'?ago<3:todayISO(tz,new Date(x.at))===todayISO(tz,now)))return 'not today';
 if(x.state==='ignored'&&ago<7)return 'ignored recently'; // weak evidence: rests a week, then may come up once more
 if((x.state==='offered'||x.state==='opened')&&!browsing)return 'already offered';   // still there to look at in Bear Helps
 return null;
}
// Unanswered for two days: ignored. Called when Bear reads her profile; nothing runs in the background to do it.
export function settle(p:Profile,now:Date):Profile['oppHistory']|null{
 let changed=false;const h={...(p.oppHistory||{})};
 for(const [id,x] of Object.entries(h))if(x.state==='offered'&&now.getTime()-Date.parse(x.at)>2*DAY){h[id]={state:'ignored',at:x.at,n:(x.n||0)+1,...(x.sent?{sent:x.sent}:{})};changed=true;}
 return changed?h:null;
}
// Where she is (spec section 18), from what she has actually done with Bear's help: just set up, had help once, coming back,
// established (keeps saying yes to more than one kind of help), not engaging lately, or gone quiet. Never a day-by-day script.
export function engagementOf(p:Profile,now:Date):Engagement{
 const hist=pastOf(p,now).filter(x=>x.state!=='offered').sort((a,b)=>b.at.localeCompare(a.at));
 const yes=hist.filter(x=>x.state==='accepted'||x.state==='opened'||x.state==='done');
 const built=Object.values(p.systems||{});const t=now.getTime();
 let ignored=0;for(const x of hist){if(x.state==='ignored')ignored+=x.n||1;else break;}
 const lastYes=Math.max(0,...yes.map(x=>Date.parse(x.at)),...built.map(s=>Date.parse(s.updatedAt)));
 if(ignored>=4&&(!lastYes||t-lastYes>21*DAY))return 'dormant';
 if(ignored>=2)return 'low';
 const kinds=new Set([...yes.filter(x=>t-Date.parse(x.at)<60*DAY).map(x=>familyOf(x.id)),...built.map(s=>s.id)]);
 if(kinds.size>=3)return 'established';
 if(yes.length+built.length===0)return p.proactive?.answeredAt&&t-Date.parse(p.proactive.answeredAt)<14*DAY?'new':'returning';
 if(yes.length+built.length===1)return 'first';
 return 'returning';
}
// How hard Bear should hold back, from where she is and what she chose (an ignored notification is weak evidence, never a dislike).
export function pacing(p:Profile,now:Date){
 const e=engagementOf(p,now);const fewer=p.proactive?.notify==='fewer';
 if(p.proactive?.notify==='none')return {gap:999,why:'no notifications: Bear Helps only',e};
 if(e==='dormant')return {gap:14,why:'gone quiet: once a fortnight at most, and only something ready',e,preparedOnly:true};
 if(e==='low')return {gap:fewer?5:3,why:'two ignored in a row: every few days at most',e};
 return {gap:fewer?4:2,why:fewer?'a couple a week':'',e};   // never two days running (the weekly plan she picked aside)
}
// Her best time, learned from when she actually answers (opens a help, says yes, "not today", anything) on weekdays over the
// last 60 days, a notification she let go counting a little against the window it was sent in. Only among the windows she
// chose (all four if she chose none), only with at least three answers, and only when one window clearly leads. No model.
const WEEKDAY_WINDOWS:WindowKey[]=['morning','lunch','afternoon','evening'];
const windowAt=(m:number):WindowKey|null=>m>=360&&m<720?'morning':m>=720&&m<900?'lunch':m>=900&&m<1110?'afternoon':m>=1110&&m<1380?'evening':null;
export const LEARN_MIN_ANSWERS=3;
export function bestWindow(p:Profile,now:Date):{key:WindowKey;answers:number}|null{
 const tz=p.lifeRhythm?.timezone||'Australia/Sydney';const chosen=((p.proactive?.windows||[]) as WindowKey[]).filter(w=>w!=='weekend');
 const among=chosen.length?chosen:WEEKDAY_WINDOWS;if(among.length<2)return null;
 const score:Partial<Record<WindowKey,number>>={};let answers=0;
 const add=(iso:string|undefined,by:number)=>{if(!iso)return 0;const l=localParts(iso,tz);if(l.weekday==='sat'||l.weekday==='sun')return 0;const w=windowAt(l.minuteOfDay);
  if(!w||!among.includes(w))return 0;score[w]=(score[w]||0)+by;return 1;};
 for(const x of pastOf(p,now)){if(now.getTime()-Date.parse(x.at)>60*DAY)continue;
  if(x.state==='ignored')add(x.sent,-0.5);else if(x.state!=='offered')answers+=add(x.at,1);}
 if(answers<LEARN_MIN_ANSWERS)return null;
 const ranked=(Object.entries(score) as [WindowKey,number][]).sort((a,b)=>b[1]-a[1]);
 const [top,second]=ranked;if(!top||top[1]<2||(second&&top[1]-second[1]<1))return null;
 return {key:top[0],answers};
}
// Which window on day d, from the ones she chose (none chosen: weekday afternoons, weekend mornings). On a weekday, the window
// she has been answering in comes first when this kind of help suits it.
export function slotFor(o:Opportunity,windows:WindowKey[],d:string,learned?:WindowKey|null):WindowKey|null{
 const weekend=wdOf(d)===0||wdOf(d)===6;
 const usable=(windows.length?windows:[weekend?'weekend':'afternoon'] as WindowKey[]).filter(w=>w==='weekend'?weekend:true);
 if(weekend&&usable.includes('weekend'))return 'weekend';
 if(!weekend&&learned&&o.slots.includes(learned)&&(windows.length?windows.includes(learned):true))return learned;
 return o.slots.find(s=>usable.includes(s))||null;
}
// The plan for the next `days` days: at most one unsolicited notification a day and not on consecutive days, in a window she
// chose, the most useful first (prepared help ahead of an offer); never on a day she said was wiped out; never because she
// hasn't opened the app. What she hasn't answered makes Bear quieter, not louder.
export function decide(i:OppInput,days=7):Decided[]{
 const c=ctxOf(i);const p=i.profile;if(!p.proactive?.on||p.proactive.notify==='none')return [];const now=i.now.getTime();
 const pace=pacing(p,i.now);const past=pastOf(p,i.now);const out:Decided[]=[];const arm=armOf('help_window',p.userId,i.env);
 const learned=bestWindow(p,i.now)?.key||null;
 // The last notification (not an answer she gave while looking in Bear Helps).
 const lastSent=past.map(x=>x.sent||(x.state==='offered'||x.state==='ignored'?x.at:'')).filter(x=>x&&Date.parse(x)<=now).sort().pop();
 let lastDay:string|null=lastSent?todayISO(c.tz,new Date(lastSent)):null;
 const used=new Set(past.filter(x=>now-Date.parse(x.at)<5*DAY).map(x=>familyOf(x.id)));   // nothing offered in the last five days again
 const hard=(p.dayMode==='wiped'||p.dayMode==='chaos')&&!!p.dayModeSetAt&&todayISO(c.tz,new Date(p.dayModeSetAt))===c.today;
 const value=(o:Opportunity)=>o.value+(o.prepared?0.1:0)+0.1*(p.systemHints?.[o.systemId]?.weight||0);
 // Settled days: on a day she has shown is usually busy, only something already prepared (or that she asked for) comes unasked.
 const busy=new Set(settledDays(p.adaptive).busy);
 for(let k=0;k<days;k++){const d=addDays(c.today,k);if(k===0&&hard)continue;
  const cands=candidatesOn(i,d).filter(o=>!allowed(p,o,i.now)&&!used.has(familyOf(o.id))&&(!pace.preparedOnly||!!o.prepared)).sort((a,b)=>value(b)-value(a));
  const gapOk=!lastDay||(daysBetween(lastDay,d)??0)>=pace.gap;
  // What she asked for, and the weekly plan she picked, have their own place (they aren't unsolicited).
  const weekly=cands.find(o=>o.requested)||(pace.gap<=4?cands.find(o=>o.systemId==='025'):undefined);
  const pick=(gapOk?cands:weekly?[weekly]:[]).filter(o=>!busy.has(wdOf(d))||!!o.prepared||!!o.requested).find(o=>slotFor(o,c.windows,d,learned));if(!pick)continue;   // the best that suits a window she chose
  const slot=slotFor(pick,c.windows,d,learned)!;
  const at=zonedDateTime(d,WINDOW_MINUTE[slot]+(arm==='later'?60:0),c.tz);if(Date.parse(at)<=now)continue;
  out.push({...pick,at,why:pace.why||`best of ${cands.length} for ${d}`,engagement:pace.e,arm});lastDay=d;used.add(familyOf(pick.id));
 }
 return out;
}
// For Bear Helps: what is relevant today (and anything from the last two days she hasn't answered), up to three. Not
// paced like notifications, because looking is never an interruption.
export function readyNow(i:OppInput):Opportunity[]{
 const c=ctxOf(i);if(!i.profile.proactive?.on)return [];const seen=new Set<string>();const out:Opportunity[]=[];
 for(const d of [c.today,addDays(c.today,-1),addDays(c.today,-2)])for(const o of candidatesOn(i,d)){
  if(allowed(i.profile,o,i.now,true)||seen.has(o.systemId))continue;if(o.cycle==='daily'&&d!==c.today)continue;seen.add(o.systemId);out.push(o);}
 return out.sort((a,b)=>b.value-a.value).slice(0,3);
}
// One opportunity by id (a notification's link, or a tap in Bear Helps), from the last week; still worked out from her data.
export function findOpportunity(i:OppInput,id:string):Opportunity|null{
 const c=ctxOf(i);for(let k=0;k<8;k++){const o=candidatesOn(i,addDays(c.today,-k)).find(x=>x.id===id);if(o)return o;}return null;
}
export type {OppState,Knowledge,Prepared};
