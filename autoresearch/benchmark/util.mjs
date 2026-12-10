// Small helpers for the benchmark generator: a seeded random source, calendar arithmetic for expected dates (independent
// of Load Bear's own date code, so the benchmark doesn't grade the system against itself), and realistic noise.

export function rng(seed){let h=2166136261;for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);let s=h>>>0;
 const next=()=>{s+=0x6D2B79F5;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};
 return {next,int:(n)=>Math.floor(next()*n),pick:(a)=>a[Math.floor(next()*a.length)],chance:(p)=>next()<p,
  shuffle:(a)=>{const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(next()*(i+1));[b[i],b[j]]=[b[j],b[i]];}return b;}};}

const DAYS=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
export const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
// Dates are plain YYYY-MM-DD in the person's own calendar; "today" is given per case.
export const iso=(d)=>d.toISOString().slice(0,10);
export const parse=(s)=>new Date(s+'T00:00:00Z');
export const addDays=(s,n)=>iso(new Date(parse(s).getTime()+n*864e5));
export const weekday=(s)=>parse(s).getUTCDay();
// "Friday" / "by Friday" / "on Friday": the next one after today (today itself if it's that day is ambiguous, so the
// generator never uses a weekday equal to today's).
export function nextWeekday(today,name){const want=DAYS.indexOf(name.toLowerCase());let d=today;for(let i=1;i<=7;i++){d=addDays(today,i);if(weekday(d)===want)return d;}return d;}
export function endOfMonth(today){const d=parse(today);return iso(new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)));}
// "the 23rd": this month if still ahead, otherwise next month.
export function nthOfMonth(today,n){const d=parse(today);let y=d.getUTCFullYear(),m=d.getUTCMonth();if(n<=d.getUTCDate()){m++;if(m>11){m=0;y++;}}
 return iso(new Date(Date.UTC(y,m,n)));}
export function monthDay(today,month,day){const d=parse(today);let y=d.getUTCFullYear();const c=iso(new Date(Date.UTC(y,month,day)));return c<=today?iso(new Date(Date.UTC(y+1,month,day))):c;}
export const dayName=(s)=>DAYS[weekday(s)];
export const cap=(s)=>s.charAt(0).toUpperCase()+s.slice(1);
export const ordinal=(n)=>n+(n%10===1&&n!==11?'st':n%10===2&&n!==12?'nd':n%10===3&&n!==13?'rd':'th');

// Realistic noise. Each returns the changed text; the expected answer never depends on the noise.
const TYPO_SWAPS=[['the','teh'],['tomorrow','tomorow'],['appointment','appointmnet'],['school','shcool'],['remember','remeber'],
 ['dentist','dentsit'],['friday','firday'],['renew','renw'],['because','becuase'],['birthday','bday'],['tonight','tonite']];
const SPEECH=[[/\bto\b/,'too'],[/\bfor\b/,'four'],[/\bbuy\b/,'by'],[/,/g,''],[/\./g,''],[/\bI'm\b/,'im'],[/\bdon’t\b/,'dont']];
export function typo(r,text){let t=text;for(const [a,b] of r.shuffle(TYPO_SWAPS).slice(0,3))t=t.replace(new RegExp(`\\b${a}\\b`,'i'),b);return t;}
export function speech(r,text){let t=text.replace(/[’']/g,'');for(const [a,b] of r.shuffle(SPEECH).slice(0,3))t=t.replace(a,b);
 return (r.chance(.5)?'um ':'')+t.toLowerCase().replace(/\s+/g,' ').trim();}
export function lower(text){return text.toLowerCase();}
