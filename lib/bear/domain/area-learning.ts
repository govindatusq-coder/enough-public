// Work, Home, Family…: what Bear's general rules can't know is whose job uses which words. Two things fix that, both hers:
//  1. The kind of work she does (optional, onboarding or Settings): each brings the everyday words of that work, so a
//     teacher's "mark year 9 essays" or a tradie's "quote for the Smith reno" is Work.
//  2. Her corrections: when she moves a task to another area, the telling words of that task ("Hendricks", "quote") are
//     remembered for that area, and the next task that uses them goes there. Her latest correction wins.
// Pure: no store, no network. Applied when a task is made (board/service createOne) and learned in task-edit setTaskArea.
import type {AreaKey,Profile} from './types.ts';
import {classify} from '../services/sorter.ts';

export const workFields=[
 {key:'office',label:'Office or professional'},
 {key:'teaching',label:'Teaching or education'},
 {key:'health',label:'Healthcare or care work'},
 {key:'trades',label:'A trade or on the tools'},
 {key:'retail',label:'Retail or hospitality'},
 {key:'business',label:'My own business'},
 {key:'other',label:'Something else'},
] as const;
export type WorkField=typeof workFields[number]['key'];

// The everyday words of each kind of work: things that, for her, are almost always her job.
const FIELD_WORDS:Record<WorkField,RegExp|null>={
 office:/\b(?:contracts?|rollout|launch|deck|proposals?|briefs?|newsletter|campaign|website|shared drive|laptop|workshop|webinar|tender|recruiter|onboarding|offboarding|review (?:the|my) (?:draft|doc|document|report)|draft (?:the|a) (?:report|email|doc|document|brief|plan)|reconcil\w*|invoices? (?:to|for) \w+)\b/i,
 teaching:/\b(?:lesson(?: plans?)?|marking|mark (?:the |my )?(?:year \d+ )?(?:essays?|tests?|assessments?|books|papers|assignments?)|essays|assessments?|(?:write|writing|finish) (?:the |my )?reports|report writing|my class|my year \d+s?|year \d+ (?:class|students|essays|reports|tests|maths|english|science|history)|students|staff meeting|yard duty|curriculum|unit plans?|crt|relief lesson|pd day)\b/i,
 health:/\b(?:patients?|ward|handover|rounds|clinic|clinical notes|patient notes|on[- ]call|locum|cpd|ahpra|rostered|night shift|my shift|med(?:ication)? round|care plans?|clients? (?:notes|visit|visits))\b/i,
 trades:/\b(?:quotes?|quoting|the \w+ job|jobs? (?:at|in|for)|(?:job )?site visit|on site|supplier|suppliers|materials|the (?:van|ute)|tools|install|inspection|reno|fit-?out|apprentice|council approval|invoices?)\b/i,
 retail:/\b(?:stock|restock|stocktake|order stock|supplier|suppliers|the till|float|deliveries|delivery (?:from|for)|menu|specials|bookings|the (?:shop|store|cafe|café|restaurant|bar|kitchen pass)|customers?|pos|my shift|roster)\b/i,
 business:/\b(?:clients?|invoices?|quotes?|stock|supplier|suppliers|website|bookings|customers?|bas|gst|abn|(?:customer|online|wholesale) orders?|the orders|the shop|marketing|instagram|social media|socials|tender|bookkeep\w*|xero|myob)\b/i,
 other:null,
};
export function fieldOf(profile:Pick<Profile,'loadMap'>|null|undefined):WorkField|null{
 const lm=profile?.loadMap as {workPattern?:{type?:string;field?:string}}|undefined;
 if(lm?.workPattern?.type==='not_working')return null;
 const f=lm?.workPattern?.field;return f&&f in FIELD_WORDS?f as WorkField:null;
}
export const fieldSaysWork=(text:string,field:WorkField|null)=>!!field&&!!FIELD_WORDS[field]?.test(text);

// The telling words of a task: not the verb, the filler or the date, and not a word that on its own already belongs to a
// different area (correcting "Clean the office kitchen" to Work mustn't make every kitchen job Work).
const STOP=new Set(('the a an and or for with about to from on at in of by my our her his their your its this that these those next last '+
 'today tomorrow tonight week weekend month morning afternoon arvo evening monday tuesday wednesday thursday friday saturday sunday '+
 'call ring phone text email message book rebook buy get grab pick drop pay send post order return finish start check make do sort fix update '+
 'organise organize arrange plan prep prepare review reply follow set up clean write ask tell find see go take bring need needs have has must '+
 'should remind remember new more some any all done again please just also still before after due asap urgent thing things stuff').split(' '));
export function tellingWords(title:string,area:AreaKey,children:string[]=[]):string[]{
 const kids=new Set(children.map(c=>c.toLowerCase()));
 const words=(title.toLowerCase().match(/[a-z][a-z'’]+/g)||[]).map(w=>w.replace(/['’]s$/,'')).filter(w=>w.length>=3&&!STOP.has(w)&&!kids.has(w));
 return [...new Set(words)].filter(w=>{const d=classify(w).domain;return d==='me'||d===area;}).slice(0,6);
}
export function learnArea(learning:Profile['areaLearning'],title:string,area:AreaKey,at:string,children:string[]=[]):NonNullable<Profile['areaLearning']>{
 const out=[...(learning||[])];
 for(const word of tellingWords(title,area,children)){
  const i=out.findIndex(x=>x.word===word);
  if(i>=0)out[i]={word,area,n:out[i].area===area?out[i].n+1:1,at};else out.push({word,area,n:1,at});
 }
 return out.sort((a,b)=>b.at.localeCompare(a.at)).slice(0,300);
}

// Where a new task goes, after the general rules: her corrections first, then the words of her work.
export function refineArea(text:string,domain:AreaKey,profile:Pick<Profile,'areaLearning'|'loadMap'>,children:string[]=[]):AreaKey{
 const namesChild=children.some(n=>n&&new RegExp(`\\b${n.replace(/[^\w]/g,'')}\\b`,'i').test(text));
 const words=new Set((text.toLowerCase().match(/[a-z][a-z'’]+/g)||[]).map(w=>w.replace(/['’]s$/,'')));
 const votes=new Map<AreaKey,{n:number;at:string}>();
 for(const l of profile.areaLearning||[])if(words.has(l.word)){const v=votes.get(l.area)||{n:0,at:''};votes.set(l.area,{n:v.n+l.n,at:v.at>l.at?v.at:l.at});}
 const best=[...votes.entries()].sort((a,b)=>(b[1].n-a[1].n)||b[1].at.localeCompare(a[1].at))[0]?.[0];
 // Something for one of her children stays with the family unless she has taught Bear otherwise for exactly that.
 if(best&&!(namesChild&&best!=='family'))return best;
 if(domain!=='health'&&!namesChild&&fieldSaysWork(text,fieldOf(profile)))return 'work';
 return domain;
}
