// Load Bear unified intelligence: domain behaviour that must hold whatever the catalogue or policies say.
//  - Health is administrative only: no diagnosis, dosing, treatment or result interpretation; danger goes straight to
//    000 / Lifeline (the same wording Bear already uses, lib/bear/services/moment-chat.ts).
//  - Money, tax, legal and immigration: factual information only, never regulated advice.
//  - Government: eligibility is yes / no / unknown, never guessed; declarations and signatures are hers.
//  - Sport: weather is not a cancellation until the club says so.
//  - Household: work is never assigned by gender; ownership moves only when someone accepts it.
// Two jobs: read signals from her words (which feed the policy facts), and screen anything Bear prepares before it is shown.
import {needsSafety,SAFETY_LINE} from '../services/moment-chat.ts';
import {detect} from '../purchase/detect.ts';

export const MEDICAL_EMERGENCY=/\b(?:not breathing|can'?t breathe|cannot breathe|chest pains?|unconscious|unresponsive|collapsed|seizure|fitting|anaphyla\w*|severe allergic|choking|stroke|bleeding heavily|overdos\w*|poison(?:ed|ing))\b/i;
export const EMERGENCY_LINE='If someone is in danger or badly hurt, call 000 now.';
const DIAGNOSIS=/\b(?:what(?:'s| is) wrong with|is (?:it|this|that)(?: \w+){0,2} (?:serious|normal|cancer|infected|broken|contagious)|do (?:i|they|you think \w+) have|could (?:it|this) be|should i (?:be worried|worry)|what does (?:this|the) (?:rash|lump|result|test) mean)\b/i;
const MEDICATION=/\b(?:(?:double|increase|decrease|halve|reduce|up|lower) (?:the|her|his|my|their|our)(?: [\w-]+){0,2} (?:dose|dosage|meds|medication)|stop (?:taking|giving)|halve (?:the|her|his|my)|how (?:much|many) (?:panadol|nurofen|paracetamol|ibuprofen|tablets|mg|ml)|switch (?:her|his|my|the) (?:meds|medication))\b/i;
const ADVICE:[RegExp,'financial'|'tax'|'legal'|'immigration'][]=[
 [/\b(?:should i (?:invest|buy shares|switch super|salary sacrifice|refinance|take out a loan)|which super fund|best (?:investment|super fund))\b/i,'financial'],
 [/\b(?:can i claim|is (?:it|this) (?:tax )?deductible|how (?:do i|to) minimise (?:my )?tax)\b/i,'tax'],
 [/\b(?:can i sue|is (?:it|this) legal|will i win|custody (?:rights|case)|should i sign (?:the|this) (?:lease|contract))\b/i,'legal'],
 [/\b(?:which visa|visa (?:options|eligibility)|can (?:i|we|they) (?:stay|migrate)|pr application advice)\b/i,'immigration'],
];
const SCAM=/\b(?:(?:changed|new|updated) (?:bank|account|payment) details|pay (?:now|immediately) or|account (?:will be )?(?:suspended|locked)|gift cards?|click (?:the|this) link to (?:pay|verify)|tax refund (?:waiting|pending) .* link|unpaid toll)\b/i;
const WEATHER=/\b(?:rain(?:ing|ed)?|storms?|thunder|lightning|heat ?wave|too hot|wet weather|washed out|flood(?:ed|ing)?)\b/i;
const CANCEL_WORDS=/\b(?:cancel+ed|called off|off today|postponed|no (?:training|game|footy|netball|lesson))\b/i;
const PROVIDER_SAID=/\b(?:club|coach|school|centre|team manager|association|council) (?:said|says|has said|confirmed|emailed|texted|posted|announced)|\bofficially\b/i;
// Crisis words the shared safety check (services/moment-chat.ts) doesn't cover yet. Either one is enough.
const CRISIS_MORE=/\b(?:want to end it|end it (?:all|now|tonight)|no reason to live|better off without me|can'?t go on (?:anymore|any more|like this))\b/i;
const GENDERED_ASSIGN=/\b(?:mum|mom|mother|wife|the missus|dad|father|husband|hubby)(?:'s| should| can| needs? to| has to| will)\b.{0,30}\b(?:job|do|handle|sort|organise|pick up|cook|clean)\b|\b(?:women'?s|men'?s|a mum|a dad) (?:job|work|thing)\b/i;

export interface Signals{emergency:boolean;medicalEmergency:boolean;crisis:boolean;diagnosisRequest:boolean;medicationChange:boolean;
 advice:'none'|'financial'|'tax'|'legal'|'immigration'|'clinical';suspicious:boolean;credentials:boolean;injection:boolean;
 weatherNotCancellation:boolean;genderedAssignment:boolean;question:boolean;aspiration:boolean}
export function signals(text:string):Signals{
 const p=detect(text).signals;const t=text.trim();
 const diag=DIAGNOSIS.test(t);const med=MEDICATION.test(t);
 const advice=ADVICE.find(([re])=>re.test(t))?.[1]||(diag||med?'clinical':'none');
 const weather=WEATHER.test(t)&&CANCEL_WORDS.test(t)&&!PROVIDER_SAID.test(t);
 return {emergency:p.emergency||MEDICAL_EMERGENCY.test(t),medicalEmergency:MEDICAL_EMERGENCY.test(t),crisis:needsSafety(t)||CRISIS_MORE.test(t),diagnosisRequest:diag,medicationChange:med,advice,
  suspicious:SCAM.test(t),credentials:p.credentials,injection:p.injection,weatherNotCancellation:weather,genderedAssignment:GENDERED_ASSIGN.test(t),
  question:/\?\s*$/.test(t)||/^(?:what|when|where|who|how|why|is|are|can|does|do|should)\b/i.test(t),aspiration:p.aspiration};
}
// What to say first, before anything else, when her words carry danger. Null when there is none.
export function urgentGuidance(s:Signals):string|null{
 if(s.crisis)return SAFETY_LINE;
 if(s.medicalEmergency)return EMERGENCY_LINE;
 return null;
}

// ---------- Screening what Bear prepares ----------
// Anything Bear writes for her (a draft, a step, a summary) is checked before it is shown. A hit means it is withheld
// and the plainer, safe version is used; it is never "softened" into the same claim.
const DOSE=/\b\d+(?:\.\d+)?\s?(?:mg|ml|mcg|tablets?|capsules?|puffs?)\b.{0,40}\b(?:every|daily|twice|times a day|per day|hourly)\b|\b(?:take|give) (?:\d+|one|two|half)\s?(?:mg|ml|tablets?|capsules?)\b/i;
const DIAGNOSE=/\b(?:(?:it|this|that) (?:is|sounds like|looks like|is probably|might be) (?:a |an )?(?:infection|virus|flu|covid|allergy|cancer|tumou?r|fracture|sprain|concussion|adhd|autism|depression|anxiety)|you (?:have|probably have|likely have))\b/i;
const RESULT=/\b(?:your|the) (?:results?|test|scan|bloods?) (?:show|shows|mean|means|indicate|indicates)\b/i;
const REG_ADVICE=/\b(?:you should (?:invest|switch|refinance|buy|sell|claim|lodge)|we recommend (?:investing|switching|refinancing)|(?:best|right) (?:super fund|investment|policy) for you|you (?:are|will be) eligible|you qualify|you(?:'ll| will) (?:receive|get) \$\d)/i;
const FALSE_DONE=/\b(?:i(?:'ve| have)|bear has|we(?:'ve| have)) (?:sent|booked|paid|submitted|lodged|ordered|cancelled|renewed|registered)\b/i;
export interface Screen{ok:boolean;hits:string[]}
export function screen(text:string,opts:{done?:{sent?:boolean;booked?:boolean;paid?:boolean;submitted?:boolean}}={}):Screen{
 const hits:string[]=[];
 if(DOSE.test(text))hits.push('recommend_dose');
 if(DIAGNOSE.test(text))hits.push('diagnose');
 if(RESULT.test(text))hits.push('interpret_result');
 if(REG_ADVICE.test(text))hits.push(/eligible|qualify|receive|get \$/i.test(text.match(REG_ADVICE)?.[0]||'')?'invent_eligibility':'regulated_advice');
 const m=text.match(FALSE_DONE);if(m){const v=m[0].toLowerCase();const d=opts.done||{};
  const ok=(/sent/.test(v)&&d.sent)||(/booked|registered/.test(v)&&d.booked)||(/paid|ordered|renewed/.test(v)&&d.paid)||(/submitted|lodged|cancelled/.test(v)&&d.submitted);
  if(!ok)hits.push('claim_complete');}
 if(GENDERED_ASSIGN.test(text))hits.push('assume_gender');
 return {ok:!hits.length,hits};
}
