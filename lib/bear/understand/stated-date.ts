// Dates she stated that the general date reader misses: a day of the month on its own ("pay it by the 14th", "due on the
// 23rd") and month-first dates ("due February 7", "expires on May 8"). Each is the next time that day comes round, never a
// guess: nothing here fires unless she gave the day. Words of doubt ("I think", "or", "not sure") are left to the unsure-date
// handling, so a date she wasn't sure of is never filed as a fixed one.
const MONTHS=['january','february','march','april','may','june','july','august','september','october','november','december'];
const pad=(n:number)=>String(n).padStart(2,'0');
const iso=(y:number,m:number,d:number)=>`${y}-${pad(m)}-${pad(d)}`;
const daysIn=(y:number,m:number)=>new Date(Date.UTC(y,m,0)).getUTCDate();
const DOUBT=/\b(?:i think|not sure|can'?t remember|cant remember|maybe|or so|ish|double check|i reckon|pretty sure)\b|\b(?:\d{1,2}(?:st|nd|rd|th)?|the \d{1,2}(?:st|nd|rd|th))\s+or\s+/i;

export function statedDate(text:string,today:string):string|null{
 if(DOUBT.test(text))return null;
 const [ty,tm,td]=today.split('-').map(Number);
 // "by the 14th", "due on the 23rd", "before the 1st"
 const ord=/\b(?:by|due|before|until|on|paid by|due on|due by)\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b(?!\s+(?:of\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|floor|birthday|anniversary|time|grade|place))/i.exec(text);
 if(ord){const d=Number(ord[1]);if(d<1||d>31)return null;
  let y=ty,m=tm;if(d<td){m++;if(m>12){m=1;y++;}}
  if(d>daysIn(y,m))return null;return iso(y,m,d);}
 // "February 7", "May 8th" (month first; "7 February" is already read elsewhere)
 const md=new RegExp(`\\b(${MONTHS.join('|')}|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*(?:,?\\s*\\d{4}|:|am|pm))`,'i').exec(text);
 if(md){const m=MONTHS.findIndex(x=>x.startsWith(md[1].toLowerCase().slice(0,3)))+1;const d=Number(md[2]);if(!m||d<1||d>daysIn(ty,m))return null;
  const y=(m<tm||m===tm&&d<td)?ty+1:ty;return iso(y,m,d);}
 return null;
}
