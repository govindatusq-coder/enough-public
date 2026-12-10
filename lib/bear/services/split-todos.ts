// "Call mum, buy milk and book the dentist" is three things, not one. This splits a short typed or spoken input into its
// separate to-dos using fixed rules (no model): a new to-do starts where a new action starts. Anything that does not start
// with an action ("eggs and bread") stays with the to-do before it, so a shopping list remains one list.
// Long text, pasted messages and school notices are never split here: they have their own readers.
const VERBS=new Set(('call ring phone text email message msg buy get grab pick drop book rebook schedule reschedule organise organize arrange plan pay renew cancel return send post mail order reorder fix clean wash vacuum pack unpack sign fill complete submit lodge check find ask tell remind make cook prepare take bring collect register enrol enroll apply update change transfer print write read finish start sort tidy mow water feed walk visit see meet confirm reply respond follow chase look research compare download upload set put move replace repair service donate sell wrap bake do speak talk contact invite rsvp return review file claim top sew iron fold hang charge measure label photocopy scan backup back refill restock swap exchange deliver hire quote decide choose pickup dropoff declutter defrost assemble install test try learn practise practice study revise edit draft proofread upload finalise finalize catch share approve discuss present prep reconcile hand give grade mark sweep chat attend go').split(' '));
const LEAD=/^(?:(?:and|then|also|plus|next|after that|afterwards|finally|lastly|oh|ok|okay|so|first|firstly|second|secondly|third|thirdly)\b[\s,]*)*(?:(?:i|we)\s+(?:also\s+)?(?:need|have|want|ought|should|must|gotta|got)\s*(?:to\s+)?|(?:i|we)(?:'|’)?ve\s+got\s+to\s+|(?:please\s+)?remind\s+me\s+to\s+|don(?:'|’)?t\s+(?:let\s+me\s+)?forget\s+to\s+|remember\s+to\s+|need\s+to\s+|have\s+to\s+|got\s+to\s+|gotta\s+|please\s+|also\s+|to\s+)*/i;
const NOT_A_LIST=/\b(?:subject:|from:|dear\b|hi (?:parents|families|all|everyone)|regards|permission|excursion|incursion|camp\b|newsletter|invoice|account number|bpay|biller code|unsubscribe)\b/i;
const strip=(s:string)=>s.replace(/^[\s\-–—•*·>]+/,'').replace(/^\(?\d{1,2}[.):]\s*/,'').replace(LEAD,'').trim();
const firstWord=(s:string)=>(/^[a-z’']+/i.exec(s)?.[0]||'').toLowerCase().replace(/[’']/g,'');
const actionLed=(s:string)=>VERBS.has(firstWord(strip(s)));
const tidy=(s:string)=>{const t=strip(s).replace(/[\s,;.]+$/,'').trim();return t?t.charAt(0).toUpperCase()+t.slice(1):t;};
export function splitTodos(text:string,max=10):string[]{
 const whole=[text];const src=text.trim();
 if(src.length<8||src.length>700||NOT_A_LIST.test(src))return whole;
 // 1. Hard breaks: new lines, numbered or bulleted items, sentence ends, semicolons.
 const hard=src.replace(/\s+(?=\(?\d{1,2}[.)]\s+\S)/g,'\n').split(/\n+/).map(l=>l.replace(/^[\s\-–—•*·>]+/,'').replace(/^\(?\d{1,2}[.):]\s*/,''))
  .flatMap(l=>l.split(/;\s*|(?<=[a-z0-9)’'"])[.!?]\s+(?=\S)/i)).map(s=>s.trim()).filter(Boolean).flatMap(runOn);
 // 2. Soft breaks inside each piece: commas and "and / then / also", but only where a new action starts.
 const parts:string[]=[];
 for(const piece of hard){
  const bits=piece.split(/\s*,\s*(?:and\s+|then\s+|also\s+)?|\s+(?:and\s+then|and\s+also|and|then|also|plus)\s+/i).map(s=>s.trim()).filter(Boolean);
  let current='';let rebuilt=piece;
  const out:string[]=[];
  // Walk the original piece so the words between actions are kept exactly as written.
  let cursor=0;const starts:number[]=[];
  for(const b of bits){const at=rebuilt.indexOf(b,cursor);if(at<0){starts.length=0;break;}starts.push(at);cursor=at+b.length;}
  if(!starts.length){parts.push(piece);continue;}
  for(let i=0;i<bits.length;i++){
   const seg=rebuilt.slice(starts[i],i+1<bits.length?starts[i+1]:rebuilt.length);
   const comma=i>0&&/,\s*$/.test(rebuilt.slice(0,starts[i]).replace(/\s*(?:and|then|also)\s*$/i,''));
   if(i===0||actionLed(bits[i])||(comma&&looseItem(bits[i])&&!hasAction(current))){if(current)out.push(current);current=seg;}else current+=seg;
  }
  if(current)out.push(current);
  parts.push(...out.map(s=>s.replace(/[\s,]+(?:and\s+then|and\s+also|and|then|also|plus)?[\s,]*$/i,'')));
 }
 // 3. Only a real list of actions is split: every part must start with an action, and there must be at least two.
 const cleaned=parts.map(tidy).filter(Boolean);
 if(cleaned.length<2||cleaned.length>max||!parts.every(p=>actionLed(p)||looseItem(p)))return whole;
 if(cleaned.some(c=>c.length<4))return whole;
 return cleaned;
}

// A thing with its own timing or a clear job, said without a verb: "Dentist appointment Tuesday", "swim fees due Friday",
// "school photos form". Counted as its own to-do when items are separated by commas or sentences (never by "and"), and only
// after something that isn't an action itself: "buy eggs, bread, birthday candles for Friday" is one shop.
const DATEWORD=/\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b(?:today|tomorrow|tonight|weekend|next week|this week|morning|arvo|afternoon|evening)\b|\b\d{1,2}(?:st|nd|rd|th)\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}\b|\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)/i;
const TASK_NOUN=/\b(?:appointment|appt|fees?|bill|form|meeting|rego|renewal|deadline|booking|report|slides|interview|service|haircut|invoice|payment|excursion|assignment|presentation|party|birthday|dinner|lunch|check-?up|rsvp|tax return|insurance|subscription|vaccination|photos)\b/i;
// Any action in it at all ("Can you handle paying school fees"): then what follows its commas belongs to that action.
const NOT_GERUND=new Set(['morning','evening','nothing','something','anything','everything','thing','king','ring','spring','string','wedding','building','ceiling','sibling','meeting','clothing','swimming','training','parking','booking','reading','painting','setting','spelling','lightning','pudding','stuffing','dressing','icing']);
export const hasAction=(s:string)=>strip(s).toLowerCase().split(/[^a-z’']+/).filter(Boolean).some(w=>VERBS.has(w)||w==='handle'||(/ing$/.test(w)&&!NOT_GERUND.has(w)&&w.length>5));
export const looseItem=(s:string)=>{const w=s.trim().split(/\s+/).filter(Boolean);return w.length>=2&&(DATEWORD.test(s)||TASK_NOUN.test(s));};
// Spoken without any punctuation: "reply to John about the proposal book a haircut renew car rego" is three things. A new to-do
// starts at a clear action word in the middle, only where it can't be part of the one before ("…the proposal book a…"),
// never after "to", "the", "a", "and", "I", "can"… ("email the client to book a meeting" stays one).
const RUN_VERBS=new Set('call ring phone text email message buy book pay renew cancel reply send order submit finalise finalize collect return post drop pick grab organise organize schedule reschedule fix clean wash sign fill lodge chase confirm finish prepare print'.split(' '));
const NOT_BEFORE=new Set('to the a an and or i we you he she they it can could will would should must need needs please not my our your his her their this that for about of with from at on in by up off then also just also was is are be been get got have has had do does did me us them him some any one more new old spare broken cracked extra mobile'.split(' '));
// …and a verb that is really a noun here ("phone charger", "book club", "text book").
const NOT_AFTER=new Set('to and of is was for with at on in up off out back charger chargers case cases bill number screen plan cover club fair shelf list voucher order'.split(' '));
export function runOn(piece:string):string[]{
 if(/[,;.!?\n]/.test(piece.trim().replace(/[.!?]$/,''))||/\b(?:and|then|also|plus)\b/i.test(piece))return [piece];
 const w=piece.trim().split(/\s+/);if(w.length<6)return [piece];
 const cuts:number[]=[];
 for(let i=2;i<w.length-1;i++){
  const v=w[i].toLowerCase().replace(/[^a-z]/g,'');if(!RUN_VERBS.has(v))continue;
  const before=w[i-1].toLowerCase().replace(/[^a-z']/g,''),after=w[i+1].toLowerCase().replace(/[^a-z]/g,'');
  if(NOT_BEFORE.has(before))continue;
  if((v==='pick'&&after!=='up')||(v==='drop'&&after!=='off'))continue;
  if(v!=='pick'&&v!=='drop'&&NOT_AFTER.has(after))continue;
  if(i-(cuts.at(-1)??0)<2)continue;
  cuts.push(i);
 }
 if(!cuts.length)return [piece];
 const out:string[]=[];let from=0;for(const c of [...cuts,w.length]){out.push(w.slice(from,c).join(' '));from=c;}
 return out.every(o=>o.split(/\s+/).length>=2)?out:[piece];
}
