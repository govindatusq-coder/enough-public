// What area of life a responsibility belongs to (work, wellbeing, family, home, money, goals…), from her own words, and
// which of her lists is named for that area. Kept on its own so Drop Bear's first guess and Bear Brain agree.
import {isWork,workAdmin} from '../domain/work.ts';
export const DOMAINS=['meals','cleaning_laundry','school_admin','childcare','child_health','wellbeing','work_admin','work_deliverables',
 'finances','home_maintenance','transport','shopping','family_coordination','adult_caregiving','pets','digital_admin','social',
 'travel','replenishment','personal_goals'] as const;
export type Domain=typeof DOMAINS[number]|'general';
const DOMAIN_RULES:[Domain,RegExp][]=[
 ['school_admin',/\b(school|excursion|permission|newsletter|uniform|term|teacher|class|homework|canteen|book ?club|book week|crazy hair|sport day|carnival|enrol\w*)\b/i],
 ['child_health',/\b(paediatric\w*|pediatric\w*|immuni[sz]\w*|vaccin\w*|kids?'? (?:dentist|doctor|gp)|(?:dentist|doctor|gp) for the kids|orthodont\w*|asthma)\b/i],
 ['childcare',/\b(daycare|day care|childcare|babysit\w*|nanny|before school care|after school care|vacation care|(?:pick(?:ing)? ?up|drop(?:ping)? ?off|collect)\s+(?:the\s+)?(?:kids?|children|boys|girls)|(?:pick(?:ing)? ?up|drop(?:ping)? ?off)\b.*\b(?:from|at|to)\s+(?:school|daycare|day care|childcare|kindy|kinder|swimming|soccer|footy|netball|ballet|training|practice))\b/i],
 ['adult_caregiving',/\b(?:mum|dad|nan|grandma|grandpa)(?= (?:at|in) (?:the )?(?:hospital|home))|\b(mum'?s|dad'?s|mother'?s|father'?s|nan|grandma|grandpa|aged care|carer|ndis)\b/i],
 ['pets',/\b(dog|cat|vet|flea|worming|pet|puppy|kitten|litter|kennel)\b/i],
 ['finances',/\b(bill|invoice|pay|tax|bank|budget|insurance|super|refund|rates|loan|mortgage|fees?|levy|levies)\b/i],
 ['travel',/\b(flight|passport|visa|hotel|holiday|trip|packing|airbnb|luggage)\b/i],
 ['transport',/\b(car|rego|registration|service the|tyre|tire|petrol|fuel|parking|opal|myki|license|licence)\b/i],
 ['home_maintenance',/\b(fix|repair|plumber|electrician|dishwasher|gutter\w*|leak|paint|garden|lawn|mow|hedge|fence|roof|filter|smoke alarm|handyman)\b/i],
 ['cleaning_laundry',/\b(clean|cleaners?|carpets?|bins?|rubbish|recycling|wash|laundry|iron\w*|vacuum|mop|tidy|declutter|dust\w*|sheets|towels|fold)\b/i],
 ['meals',/\b(defrost|thaw|dinners?|lunch(?:es)?|lunchbox(?:es)?|breakfasts?|meals?|cook\w*|recipes?|bak(?:e|ing)|batch|grocer(?:y|ies)|menus?|pantry|fridge|freezer|snacks?)\b/i],
 ['replenishment',/\b(toilet paper|milk|bread|nappies|nappy|diapers?|wipes|refill|restock\w*|run out|running low|staples|detergent|tablets|batteries|bin liners)\b/i],
 ['shopping',/\b(buy|order|get (?:a|an|some|the)|pick up a|scrunchie|present|gift|shop\w*)\b/i],
 ['social',/\b(birthday|party|rsvp|invite|catch up|wedding|anniversary|card for|thank[- ]you)\b/i],
 ['digital_admin',/\b(password|account|subscription|app|email inbox|photos|backup|login|update the|unsubscribe)\b/i],
 ['work_deliverables',/\b(report|presentation|deck|proposal|draft the|deadline at work|client|project)\b/i],
 ['work_admin',/\b(timesheet|expense|leave form|payroll|meeting|work email|roster|performance review)\b/i],
 ['wellbeing',/\b(my (?:doctor|gp|dentist|physio|psych\w*)|gym|walk|yoga|sleep|therap\w*|counsell\w*|massage|pap|mammogram|me time)\b/i],
 ['personal_goals',/\b(learn|course|one day|someday|goal|read more|start a|build a|renovat\w*)\b/i],
 ['family_coordination',/\b(family|schedule|calendar|roster|whose turn|carpool|organise the kids)\b/i],
];
const KIND_DOMAIN:Record<string,Domain>={acquire:'shopping',gifts:'social',appointment:'family_coordination',call:'family_coordination',form:'school_admin',bill:'finances',followup:'family_coordination',chore:'cleaning_laundry',aspiration:'personal_goals',general:'general'};
// Her job, said in its own words (academic, clinical, office): marking, a manuscript, an ethics application, CPD, clients.
// School things stay school ("parent teacher interviews", "homework"), and "toilet paper" is never a paper.
const WORK_TOPIC=/\b(?:marking|mark (?:the|my)|essays|exam papers?|manuscripts?|publications?|(?<!toilet |wrapping |baking |tissue |news)papers?\b(?! towels?| plates?)|journal articles?|reviewers?|peer review|ethics (?:application|approval|form)|grants?|lectures?|tutorials?|seminars?|honours|phd|thesis|theses|supervisions?|supervisees?|unit outlines?|semester|moodle|blackboard|canvas lms|grades|marks? (?:due|back)|cpd|ahpra|clinical notes|case notes|session notes|clients|head of (?:school|department)|lab meeting|faculty|teaching (?:evaluation|load|plan)|research|abstracts?|conference|onboarding|course (?:content|materials|outline)|curriculum|students?(?! card)|my (?:boss|manager|team)|board presentation|quarterly report)\b/i;
// Looking after herself: health, body and mind. A medical visit counts when it's hers ("my GP", "for me", a mammogram);
// the kids' appointments stay family. Walking the dog is the dog's, and running out of milk is the shopping.
const WELLBEING=/\b(?:drink (?:more |enough )?water|(?:litres?|glasses) of water|water (?:a|per|each) day|hydrat\w*|gym|work ?outs?|exercis\w*|go for a (?:run|walk|swim|jog)|morning (?:run|walk)|walk(?:ing)? \d|\d[\d,]* steps|steps a day|jog(?:ging)?|swim(?:ming)? laps|laps at|pilates|yoga|stretch(?:es|ing)?|meditat\w*|mindful\w*|sleep|bed earlier|go to bed|nap|massage|facial|hair ?cut for me|my hair|nails|manicure|pedicure|skin check|dermatolog\w*|mammogram|pap(?: smear| test)?|cervical screening|blood (?:tests?|work)|eyes? test(?:ed)?|optometrist|physio\w*|chiro\w*|osteo\w*|psycholog(?:ist|y appointment)|psychiatr\w*|therap(?:y|ist)|counsell\w*|mental health|self[- ]?care|me time|vitamins?|supplements|(?:my|refill (?:my )?)prescription|medications?|meds|prescriptions?|scripts?|repeat script|stimulants?|antidepressants?|adhd|anxiety|insulin|inhaler|contact lenses|contraceptive pill|the pill|pharmacy|chemist|my (?:doctor|gp|dentist|meds|medication|back|knee|health|skin)|(?:gp|doctor|dentist)(?: appointment)? for (?:me|myself|my)|(?:check ?up|appointment) for me|eat (?:more|less|healthier|better|clean)|(?:more|less) (?:vegetables|veggies|fruit|sugar|coffee|caffeine|alcohol|wine)|cut (?:back|down) on|diet|lose (?:\d+\s?kg|weight)|weights|drink less|quit (?:smoking|vaping|drinking|sugar)|vaping|smoking|screen time|journal(?:ing| every)|gratitude|half marathon|marathon|fun run|park ?run)\b/i;
// Something to grow into rather than get done: learning, a hobby, a someday plan.
const GOALS=/\b(?:learn(?: to)?|start a|read \d+ books|books this year|one day|someday|some day|bucket list|take up|pottery|write a (?:novel|book)|podcast)\b/i;
// Family and friends said plainly: a meal or coffee with someone, a parent in care, the kids' sport.
const FAMILY_EXTRA=/\b(?:(?:dinner|lunch|coffee|drinks|brunch|breakfast) with|catch up with|gold coin|free dress|mufti|nursing home|aged care|(?:soccer|footy|netball|swimming|basketball|dance|ballet|cricket|rugby|tennis|music) (?:registration|rego|lessons?|training|fees)|check on (?:mum|dad|nan|grandma|grandpa)|(?:call|ring|phone|text|visit|see) (?:my )?(?:mum|mom|dad|nan|nana|grandma|grandpa|parents|sister|brother|in-laws))\b/i;
const MONEY_EXTRA=/\b(?:school fees|savings|transfer money|medicare|rebate|claim (?:the|my|back)|credit card|cancel (?:the |my )?\w+ subscription|superannuation)\b/i;
export function domainOf(text:string,kind:string):{domain:Domain;confidence:number}{
 if(isWork(text))return {domain:workAdmin(text)?'work_admin':'work_deliverables',confidence:.75};
 if(WORK_TOPIC.test(text)&&!/\b(?:school|teacher|homework|kindy|kinder|daycare|parent[- ]teacher)\b/i.test(text.replace(/head of school/ig,'')))return {domain:workAdmin(text)?'work_admin':'work_deliverables',confidence:.7};
 if(MONEY_EXTRA.test(text))return {domain:'finances',confidence:.7};
 // A child's medicine is the family's job, not her own wellbeing ("Leo's medication for camp", "kids' medicine").
 if(/\b(?:(?:[Kk]ids?|[Cc]hildren|[Bb]oys|[Gg]irls)(?:’|')?s?|(?!My\b)[A-Z][a-z]+(?:’|')s)\s+(?:medications?|meds|medicines?|inhalers?|scripts?|prescriptions?|eczema cream|epipens?)\b/.test(text))return {domain:'child_health',confidence:.7};
 if(WELLBEING.test(text)&&!/\b(?:walk the dog|dog walk|for (?:the )?(?:kids?|children|boys|girls))\b/i.test(text))return {domain:'wellbeing',confidence:.7};
 if(FAMILY_EXTRA.test(text))return {domain:/\b(?:nursing home|aged care|check on)\b/i.test(text)?'adult_caregiving':/\bwith\b/i.test(text)?'social':'school_admin',confidence:.7};
 if(GOALS.test(text))return {domain:'personal_goals',confidence:.7};
 if(/\b(?:family|whose turn|carpool)\b/i.test(text)&&!/\b(?:holiday|trip|flights?)\b/i.test(text))return {domain:'family_coordination',confidence:.7};
 // An appointment for someone she names ("book the dentist for Leo") is family; "for me" was wellbeing above.
 if(/\b(?:dentist|doctor|gp|paediatrician|haircut|hair ?cut|appointment|immuni[sz]\w*|vaccin\w*|check ?up|optometrist|eye test)\b/i.test(text)&&/\bfor\s+(?!(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Christmas|Easter|Me|Myself)\b)[A-Z][a-z]+/.test(text))return {domain:'child_health',confidence:.7};
 for(const [d,re] of DOMAIN_RULES)if(re.test(text))return {domain:d,confidence:.7};
 return {domain:KIND_DOMAIN[kind]||'general',confidence:KIND_DOMAIN[kind]&&kind!=='general'?.4:.1};
}

// Her lists named for an area of life, by the words in their names. The first list whose name fits the area wins.
const AREA_NAMES:[RegExp,RegExp][]=[
 [/^work_/,/\b(work|job|office|uni|university|career|business|clients?|teaching|research|lab|practice|professional|academic)\b/i],
 [/^wellbeing$/,/\b(well[- ]?being|wellness|health|healthy|self[- ]?care|me time|fitness|body|mind|mental|exercise|gym|for me|just me|just for me|myself)\b/i],
 [/^personal_goals$/,/\b(goals?|aspirations?|dreams?|someday|bucket list|personal growth|learning|hobbies)\b/i],
 [/^finances$/,/\b(money|finance|finances|financial|bills?|budget|payments?)\b/i],
 [/^(school_admin|child_health|childcare|family_coordination|adult_caregiving)$/,/\b(family|kids?|children|school|parenting)\b/i],
 [/^social$/,/\b(social|friends|people|family)\b/i],
 [/^travel$/,/\b(travel|holidays?|trips?|family)\b/i],
 [/^(replenishment|shopping)$/,/\b(grocer(?:y|ies)|shopping|shops?)\b/i],
 [/^(meals|cleaning_laundry|home_maintenance|replenishment|shopping|pets|transport|digital_admin)$/,/\b(home|house|household|chores|errands)\b/i],
];
export function areaList(domain:string,lists:{id:string;title:string}[]):string|null{
 for(const [d,name] of AREA_NAMES)if(d.test(domain)){const l=lists.find(x=>name.test(x.title));if(l)return l.id;}
 return null;
}
/** Her list for what this clearly is (confident area only), or null. */
export function areaListFor(text:string,kind:string,lists:{id:string;title:string}[]):string|null{
 const d=domainOf(text,kind);
 if(d.confidence>=.7)return areaList(d.domain,lists);
 return kind==='aspiration'?areaList('personal_goals',lists):null;
}
