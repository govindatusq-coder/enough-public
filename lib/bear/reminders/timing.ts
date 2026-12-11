// How far before a deadline Bear reminds her, decided from what the task actually depends on and what could go wrong, and said
// in plain words. Pure: everything it needs is passed in, so every case is tested (tests/bear-reminder-optin.test.mjs).
//
// Lead time is the most any one need asks for: her own time on it, how long the chosen way takes (ordering, booking, processing),
// anything it waits on (a person, an approval, a delivery, another task), missing details. Then a buffer for risk: someone
// relying on her, places only open in business hours, a task already put off, a money/form/appointment deadline. The time lands
// on a sensible moment she can act (8:30 am, or 7:30 pm when it doesn't need places open), never in her quiet hours, never past.

export type Risk='low'|'medium'|'high';
export interface TimingInput{
 dueDate:string;dueTime:string|null;            // YYYY-MM-DD, HH:MM
 now:Date;tz:string;quiet:{startMinute:number;endMinute:number};
 minutes:number;effort:'low'|'medium'|'high'|'unknown';
 leadDays:number;                                // the chosen way's own lead time (delivery, booking, processing)
 dependencies:{what:string;kind:'external'|'person'|'delivery'|'approval'|'task';expectedBy:string|null;open:boolean}[];
 prerequisites:string[];                         // titles of other open tasks this one needs first
 askedSomeone:string|null;                       // she asked someone to do it and they haven't said yes yet
 needsInfo:boolean;businessHours:boolean;reliance:'yes'|'little'|'no'|null;postpones:number;kind:string;
 busyDays?:number[];                             // learned busy days of the week (0 Sunday … 6 Saturday), see settledDays
}
export interface Timing{at:string;due:string;leadHours:number;risk:Risk;reasons:string[];soon:boolean}

const H=3600e3;
// The parts of a moment in her time zone.
function parts(d:Date,tz:string){const p=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,weekday:'short'}).formatToParts(d);
 const g=(k:string)=>p.find(x=>x.type===k)?.value||'';return {date:`${g('year')}-${g('month')}-${g('day')}`,minute:(+g('hour')%24)*60+(+g('minute')),weekday:g('weekday')};}
// The instant for a local date and minute of day in her time zone (two passes settle daylight saving).
export function zoned(date:string,minute:number,tz:string):Date{
 let guess=new Date(`${date}T${String(Math.floor(minute/60)).padStart(2,'0')}:${String(minute%60).padStart(2,'0')}:00Z`);
 for(let i=0;i<2;i++){const p=parts(guess,tz);const have=Date.parse(`${p.date}T00:00:00Z`)+p.minute*60e3;const want=Date.parse(`${date}T00:00:00Z`)+minute*60e3;guess=new Date(guess.getTime()+(want-have));}
 return guess;
}
const addDays=(date:string,n:number)=>{const d=new Date(`${date}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const inQuiet=(q:TimingInput['quiet'],m:number)=>q.startMinute===q.endMinute?false:q.startMinute>q.endMinute?m>=q.startMinute||m<q.endMinute:m>=q.startMinute&&m<q.endMinute;
const MORNING=8*60+30,EVENING=19*60+30,DEADLINE_DEFAULT=17*60;
const WEEKDAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];const DAY_FULL=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const plural=(n:number,w:string)=>`${n} ${w}${n===1?'':'s'}`;

export function reminderTiming(i:TimingInput):Timing|null{
 const [hh,mm]=(i.dueTime||'').split(':').map(Number);
 const due=zoned(i.dueDate,i.dueTime?hh*60+(mm||0):DEADLINE_DEFAULT,i.tz);
 if(due.getTime()<=i.now.getTime())return null;               // already past: nothing to remind ahead of
 const needs:{hours:number;why:string}[]=[];
 // Her own time on it.
 needs.push(i.minutes<=15?{hours:4,why:''}:i.minutes<=60?{hours:24,why:`It needs about ${i.minutes} minutes of your time.`}:{hours:48,why:`It needs ${i.minutes>=90?`about ${Math.round(i.minutes/60)} hours`:'over an hour'} of your time.`});
 // How long the chosen way takes before it's done (ordering, booking, processing).
 if(i.leadDays>0)needs.push({hours:i.leadDays*24+24,why:`Getting it done takes about ${plural(i.leadDays,'day')} after you start.`});
 // What it waits on.
 for(const d of i.dependencies.filter(x=>x.open)){
  const h=d.kind==='delivery'?72:d.kind==='person'||d.kind==='approval'?48:d.kind==='task'?24:36;
  needs.push({hours:h,why:d.kind==='person'?`It depends on ${d.what}, so Bear leaves time for that.`:d.kind==='approval'?`It needs ${d.what} first.`:d.kind==='delivery'?`It waits on ${d.what} arriving.`:`It waits on ${d.what}.`});
 }
 if(i.prerequisites.length)needs.push({hours:24*Math.min(3,i.prerequisites.length),why:`“${i.prerequisites[0]}” has to happen first.`});
 if(i.needsInfo)needs.push({hours:24,why:'Some details are still missing.'});

 // Risk: what makes missing it costly or likely.
 let score=0;const riskWhy:string[]=[];
 const openDeps=i.dependencies.filter(x=>x.open).length+i.prerequisites.length;if(openDeps)score+=2;
 if(i.askedSomeone)score+=1;if(i.needsInfo)score+=1;
 if(i.businessHours){score+=1;riskWhy.push('It has to be done while places are open.');}
 if(i.reliance==='yes'){score+=2;riskWhy.push('Someone is relying on you for it.');}else if(i.reliance==='little')score+=1;
 if(i.postpones>=2){score+=1;riskWhy.push('It’s been put off before.');}
 if(['bill','form','appointment'].includes(i.kind)){score+=1;}
 if(i.effort==='high')score+=1;
 const risk:Risk=score>=4?'high':score>=2?'medium':'low';
 // Asked someone who hasn't said yes: a day for their answer ON TOP of her own lead, so a "no" still leaves her time to do it.
 if(i.askedSomeone)needs.push({hours:Math.max(...needs.map(n=>n.hours))+24,why:`You’ve asked ${i.askedSomeone}, and they haven’t said yes yet: this leaves time to do it yourself if they can’t.`});
 const base=Math.max(...needs.map(n=>n.hours));
 const leadHours=base+(risk==='high'?24:risk==='medium'?12:0);
 const target=new Date(due.getTime()-leadHours*H);
 // A moment she can act: the latest 8:30 am (or 7:30 pm, unless it needs places open) at or before the target, on a weekday if
 // it needs business hours, not in quiet hours, and at least 15 minutes from now.
 // On a day she has shown is usually busy, it comes a day or two earlier instead, on a calmer day, when there is one in time.
 const earliest=i.now.getTime()+15*60e3;let at:Date|null=null;let first:Date|null=null;let firstBack=0;
 const start=parts(target,i.tz).date;const busy=new Set(i.busyDays||[]);const dayNo=(d:Date)=>WEEKDAYS.indexOf(parts(d,i.tz).weekday);
 for(let back=0;back<30&&!at;back++){const day=addDays(start,-back);if(first&&back>firstBack+2)break;
  for(const m of i.businessHours?[MORNING]:[EVENING,MORNING]){const c=zoned(day,m,i.tz);
   if(c.getTime()>target.getTime()||c.getTime()<earliest)continue;
   if(i.businessHours&&['Sat','Sun'].includes(parts(c,i.tz).weekday))continue;
   if(inQuiet(i.quiet,m))continue;
   if(busy.has(dayNo(c))){if(!first){first=c;firstBack=back;}continue;}
   at=c;break;}
  if(day<parts(i.now,i.tz).date)break;}
 let movedFrom:Date|null=null;if(at&&first)movedFrom=first;else if(!at&&first)at=first;
 let soon=false;
 if(!at){soon=true;let c=new Date(Math.max(earliest,Math.min(target.getTime(),due.getTime()-H)));if(c.getTime()<earliest)c=new Date(earliest);
  // Not inside quiet hours even when it's close: the moment they end, unless that's after the deadline.
  const p=parts(c,i.tz);if(inQuiet(i.quiet,p.minute)){const end=zoned(p.minute>=i.quiet.endMinute?addDays(p.date,1):p.date,i.quiet.endMinute,i.tz);if(end.getTime()<due.getTime())c=end;}
  at=c;}
 const reasons=[...needs.filter(n=>n.why&&n.hours===base).map(n=>n.why),...needs.filter(n=>n.why&&n.hours!==base).map(n=>n.why),...riskWhy];
 if(soon)reasons.unshift('It’s close, so Bear reminds you soon.');
 if(movedFrom&&!soon)reasons.unshift(`${DAY_FULL[dayNo(movedFrom)]} is usually a busy day for you, so Bear reminds you on ${DAY_FULL[dayNo(at)]} instead.`);
 if(!reasons.length)reasons.push(leadHours<=6?'It’s quick, so a reminder on the day is enough.':'This leaves you a comfortable margin.');
 return {at:at.toISOString(),due:due.toISOString(),leadHours,risk,reasons:[...new Set(reasons)].slice(0,3),soon};
}

// "Tue 3 Dec, 7:30 pm · 2 days before it's due"
export function describeTiming(t:Timing,tz:string){
 const when=new Intl.DateTimeFormat('en-AU',{timeZone:tz,weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(t.at)).replace(/\s+/g,' ');
 const hours=(Date.parse(t.due)-Date.parse(t.at))/H;
 const ahead=hours>=36?`${Math.round(hours/24)} days before it’s due`:hours>=20?'the day before it’s due':hours>=2?`${Math.round(hours)} hours before it’s due`:'shortly before it’s due';
 return {when,ahead};
}
