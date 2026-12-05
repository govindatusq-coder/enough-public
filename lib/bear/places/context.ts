// "What can I do here?" beyond shops: Bear reads the moment (where she is: home, near shops, out; and when: the day, the time,
// whether places are open, how long she has) and picks the open task that fits it best. Everything is a plain rule she could
// check, and the reason she sees says which ones applied: "You're at home this evening, and this can be done online. It's due
// tomorrow. About 10 min, and you have 15."
//
// Home is the spot she told Bear is home (saved once, on her say-so). Being within about 150 m of it is "at home".
import {distanceM,errandKindOf,type Home,type PlaceBook} from './model.ts';
import {actionable,isSensitive,type ErrandTask} from './errands.ts';

export type Setting='home'|'shops'|'out'|'unknown';
export const HOME_RADIUS_M=150;
export interface Moment{setting:Setting;weekday:number;hour:number;minute:number;daypart:'morning'|'afternoon'|'evening'|'night';minutes:number|null;label:string}

// At home: within the home radius (allowing for how sure the phone is). A very rough fix says nothing either way.
export function atHome(home:Home|null|undefined,here:{lat:number;lng:number;accuracyM:number|null}|null):boolean|null{
 if(!home||!here)return null;if((here.accuracyM??0)>800)return null;
 return distanceM(home,here)<=Math.max(home.radiusM,HOME_RADIUS_M)+Math.min(here.accuracyM??0,200);
}
export function readMoment(now:Date,tz:string,setting:Setting,minutes:number|null):Moment{
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-AU',{timeZone:tz,weekday:'long',hour:'numeric',minute:'numeric',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
 const hour=Number(parts.hour)%24,minute=Number(parts.minute);const day=parts.weekday as string;
 const weekday=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].indexOf(day);
 const daypart=hour>=5&&hour<12?'morning':hour>=12&&hour<17?'afternoon':hour>=17&&hour<21?'evening':'night';
 const where=setting==='home'?'At home':setting==='shops'?'Near the shops':setting==='out'?'Out':'';
 return {setting,weekday,hour,minute,daypart,minutes,label:[where,`${day} ${daypart}`,minutes?`${minutes} min`:''].filter(Boolean).join(' · ')};
}
// Businesses (the GP, the school office, the council) answer the phone weekdays 9 to 5 and Saturday mornings.
const open=(m:Moment)=>{const t=m.hour+m.minute/60;return (m.weekday>=1&&m.weekday<=5&&t>=9&&t<16.75)||(m.weekday===6&&t>=9&&t<11.75);};
// A friend or family member: 8 am to 8 pm.
const sociable=(m:Moment)=>m.hour>=8&&m.hour<20;

type Doing='call_business'|'call_person'|'online'|'at_home'|'errand'|'other';
const CALL=/\b(call|ring|phone|rang)\b|\b(?:book|make|change)\b.*\b(?:appointment|podiatrist|physio\w*|dentist|doctor|gp|vet|optometrist|hairdresser|chiro\w*)\b/i;
const BUSINESS=/\b(doctor|dentist|gp|vet|clinic|hospital|school|office|council|bank|insurance|insurer|appointment|plumber|electrician|builder|mechanic|centrelink|medicare|ato|optometrist|physio\w*|podiatrist|hairdresser|chiro\w*|pharmacy|chemist|airline|telstra|optus|energy|agent|landlord|daycare|childcare|kindy|kinder|club|coach)\b/i;
const ONLINE=/^(?!.*\b(?:pick(?:ing)? up|drop(?:ping)? off|collect|in person)\b)(?:(?:pay|email|e-mail|reply|respond|rsvp|sms|text|message|order|renew|book|register|enrol|sign|fill in|transfer|submit|update)\b.*|.*\b(?:bills?|invoices?|permission (?:slip|form|note)s?|forms?|online|website|app)\b.*)$/i;
const HOME=/\b(laundry|washing|wash|fold|iron|clean|vacuum|mop|tidy|declutter|sort (?:out|through)|clear out|clean out|cook|bake|meal prep|prep (?:lunch|dinner|meals)|(?:make|pack|prep)\s+(?:the\s+)?lunch(?:es|boxes)?|lunch ?box(?:es)?|pack|label|wrap|garden|mow|weed|water the|fix|repair|paint|hang|assemble|put away|wardrobe|cupboard|garage|fridge|pantry|bins?|dishes|dishwasher|bath(?:e|s)?|homework|reading with|feed the|walk the dog)\b/i;
export function doingOf(t:Pick<ErrandTask,'title'|'listId'>):Doing{
 const s=t.title;
 if(t.listId==='calls'||CALL.test(s))return BUSINESS.test(s)?'call_business':'call_person';
 if(errandKindOf(s)&&!ONLINE.test(s))return 'errand';
 if(HOME.test(s)||t.listId==='spare')return 'at_home';
 if(t.listId==='night'||ONLINE.test(s))return 'online';
 return 'other';
}
const daysTo=(due:string|null|undefined,today:string)=>due?Math.round((Date.parse(due.slice(0,10))-Date.parse(today))/864e5):null;
const dayWord=(n:number,due:string)=>n<0?'It’s overdue.':n===0?'It’s due today.':n===1?'It’s due tomorrow.':n<7?`It’s due ${new Intl.DateTimeFormat('en-AU',{weekday:'long',timeZone:'UTC'}).format(new Date(due.slice(0,10)+'T12:00:00Z'))}.`:`It’s due in ${n} days.`;
const urgencyOf=(n:number|null)=>n==null?0:n<0?3:n===0?2.5:n===1?2:n<=3?1.5:n<=7?1:0.3;

export interface Idea{key:string;taskId:string;title:string;why:string;score:number;doing:Doing}
// The open tasks that can be done in this moment, best first. Errands at shops are left to the place logic.
export function ideasFor(tasks:(ErrandTask&{estimatedMinutes?:number})[],m:Moment,today:string,skip:Set<string>=new Set()):Idea[]{
 const out:Idea[]=[];
 const lead=m.setting==='home'?'You’re at home':m.setting==='shops'?'You’re near the shops':m.setting==='out'?'You’re out':'';
 const when=m.daypart==='night'?'tonight':`this ${m.daypart}`;
 for(const t of tasks){if(skip.has(t.id)||!actionable(t,today))continue;
  const doing=doingOf(t);const n=daysTo(t.dueAt,today);const urgent=urgencyOf(n);
  let fit=0,because='';
  switch(doing){
   case 'call_business':if(!open(m))continue;fit=2;because=m.weekday===6?'and places are open this morning, so it’s a good time to ring':'and places are open now, so it’s a good time to ring';break;
   case 'call_person':if(!sociable(m))continue;fit=m.setting==='home'||m.daypart==='evening'?1.5:1;because='and it’s a good time for a quick call';break;
   case 'online':if(m.setting==='home'||m.setting==='unknown'){fit=m.daypart==='evening'||m.daypart==='night'?2:1.5;because='and it can be done online from here';}
    else if((t.estimatedMinutes??10)<=10){fit=0.3;because='and it can be done on your phone';}else continue;break;
   case 'at_home':if(m.setting!=='home')continue;if(m.daypart==='night'&&m.hour>=22)continue;fit=1.8;because='and this one needs you at home';break;
   case 'errand':continue;
   default:if(urgent<2)continue;fit=0.5;because='';
  }
  const est=t.estimatedMinutes??null;let timeFit=0,timeWords='';
  if(m.minutes!=null&&est!=null){if(est<=m.minutes){timeFit=1;timeWords=`About ${est} min, and you have ${m.minutes}.`;}else{timeFit=-2;timeWords=`It might take longer than you have (about ${est} min).`;}}
  else if(est!=null)timeWords=`About ${est} min.`;
  const sens=!!t.sensitive||isSensitive(t.title);
  const first=[lead&&`${lead} ${when}`,because].filter(Boolean).join(', ');
  const why=[first?first.charAt(0).toUpperCase()+first.slice(1)+'.':'',n!=null&&t.dueAt?dayWord(n,t.dueAt):'',timeWords].filter(Boolean).join(' ');
  // Only what really fits: a so-so match with nothing due is left out rather than offered for the sake of it.
  if(fit+urgent+timeFit<1.5)continue;
  out.push({key:t.id,taskId:t.id,title:sens?'Something on your list':t.title,why,score:fit+urgent+timeFit,doing});
 }
 return out.sort((a,b)=>b.score-a.score);
}
export const homeOf=(book:PlaceBook)=>book.home||null;
