// The date button's days and words, shared by Drop Bear's picker and its tests. Dates are the phone's own local days.
export type Repeat='day'|'weekday'|'week'|'fortnight'|'month'|'year';
export interface When{date:string|null;time:string|null;urgent:boolean;repeat:Repeat|null;early:number|null}
export const NO_WHEN:When={date:null,time:null,urgent:false,repeat:null,early:null};
export const isSet=(w:When)=>!!w.date||w.urgent;

const pad=(n:number)=>String(n).padStart(2,'0');
export const iso=(d:Date)=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
export const parse=(s:string)=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,12);};
const plus=(d:Date,n:number)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x;};
// Next Week is next Monday; Next Weekend is the coming Saturday (next week's, if it's already the weekend).
export function presets(now=new Date()){
 const today=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12);const dow=today.getDay();
 const monday=plus(today,((8-dow)%7)||7);const saturday=plus(today,dow===6?7:dow===0?6:6-dow);
 return {today:iso(today),tomorrow:iso(plus(today,1)),nextWeek:iso(monday),nextWeekend:iso(saturday)};
}
export const DAYS_SHORT=['MON','TUE','WED','THU','FRI','SAT','SUN'];
const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
export function dayLabel(d:string,now=new Date()){const p=presets(now);if(d===p.today)return 'Today';if(d===p.tomorrow)return 'Tomorrow';const x=parse(d);
 return `${DAYS[x.getDay()].slice(0,3)} ${x.getDate()} ${MONTHS[x.getMonth()].slice(0,3)}${x.getFullYear()!==now.getFullYear()?' '+x.getFullYear():''}`;}
export function timeLabel(t:string){const h=Number(t.slice(0,2)),m=t.slice(3,5);return `${h%12||12}${m==='00'?'':':'+m} ${h<12?'am':'pm'}`;}
export const REPEATS:{key:Repeat|null;label:string}[]=[{key:null,label:'Never'},{key:'day',label:'Every day'},{key:'weekday',label:'Every weekday'},{key:'week',label:'Every week'},{key:'fortnight',label:'Every fortnight'},{key:'month',label:'Every month'},{key:'year',label:'Every year'}];
export const EARLY:{key:number|null;label:string}[]=[{key:null,label:'None'},{key:0,label:'At the time'},{key:15,label:'15 minutes before'},{key:30,label:'30 minutes before'},{key:60,label:'1 hour before'},{key:120,label:'2 hours before'},{key:1440,label:'1 day before'},{key:2880,label:'2 days before'},{key:10080,label:'1 week before'}];
export const repeatShort=(r:Repeat|null)=>REPEATS.find(x=>x.key===r)?.label||'Never';
export const earlyShort=(e:number|null)=>EARLY.find(x=>x.key===e)?.label||'None';
// What the chip under her words says: "Tomorrow · 9:30 am · Urgent · Every week".
export function summary(w:When,now=new Date()){return [w.date&&dayLabel(w.date,now),w.date&&w.time&&timeLabel(w.time),w.urgent&&'Urgent',w.date&&w.repeat&&repeatShort(w.repeat),w.date&&w.early!==null&&(w.early===0?'Remind at the time':`Remind ${earlyShort(w.early)}`)].filter(Boolean).join(' · ');}

