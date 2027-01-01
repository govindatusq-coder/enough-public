// Understanding what she meant before anything is made of it (LBUIT: docs/DROP_BEAR_INTELLIGENCE.md). Pure: no store, no AI.
// One entry → normalised text → separate thoughts → for each, labels across the taxonomy's dimensions and one way of
// handling it. The guards run first, so a negation, a completion, a "maybe", a question, a quote, a feeling, a joke, a test
// or a password is never turned into a to-do. Whatever is a real responsibility is handed on to the existing pipeline
// (agent → list router → sorter) in clearer words, with the facts Bear must keep alongside: a condition it waits for,
// someone who could own it, a date she wasn't sure of, a limit she set.
import {normalise,type Change} from './normalise.ts';
import {imperative,replyKind} from '../services/sorter.ts';
import {rhythmIn} from './rhythm.ts';

export type Mode=
 |'task'        // a responsibility: handed on to Bear's usual reading
 |'note'        // kept in her words; nothing to do (a feeling, a maybe, a reflection, a decision being weighed)
 |'drop'        // nothing to keep (a test, "hi Bear", "thanks", keyboard mash)
 |'complete'    // she did it: tick off the matching thing, or keep as history
 |'cancel'      // she no longer needs it: take the matching thing off, never create one
 |'exclude'     // a "don't buy/do X": a limit, not a task
 |'hold'        // "wait", "hang on": nothing is answered, approved or changed
 |'sensitive'   // a password or card number: not kept anywhere
 |'safety'      // words about not wanting to be here: support first, nothing filed
 |'question'    // she asked something about the world: Bear can look it up
 |'context'     // background for the thought before ("Mia has swimming"): kept with it
 |'update';     // news about something already on her list ("still haven't got my refund"): added to it, never a second one

export interface Owner{who:string;kind:'proposed'|'transfer'|'child';
 /** 'once': asked to take this occurrence of something that repeats ("cover this Wednesday"); the ones after stay hers. */
 scope?:'once'}
export interface Seg{
 source:string;          // her words for this thought (after normalising)
 text:string;            // what is handed on when it is a task (clearer wording)
 mode:Mode;
 labels:string[];        // taxonomy ids (A01…S15); never shown to her
 condition:string|null;  // D12/D15: wait for this before acting
 owner:Owner|null;       // E02/E07/E15: someone else could own it; never assumed accepted
 uncertainDate:boolean;  // D29: she wasn't sure of the date
 tentative:boolean;      // S03: "probably", "maybe": kept as said
 notes:string[];         // facts kept with the task (constraints, context, amounts she said)
 object:string|null;     // for complete/cancel/exclude: what it refers to
 person?:string|null;    // who in the family it is for ("Lily has swimming"): a child Bear knows, never a guess
}
export interface Understanding{schema:'lbuit-1';original:string;normalised:string;changes:Change[];segments:Seg[];
 labels:string[];        // entry-level labels (form, modality, language variation)
 redacted:string|null;   // the original with any credential removed: what is safe to keep
}

const has=(re:RegExp,s:string)=>re.test(s);
const cap=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const ACTIONS='call|ring|phone|text|email|message|book|rebook|reschedule|pay|renew|buy|order|pick up|drop off|return|send|post|cancel|move|organise|organize|arrange|fix|clean|pack|sign|fill|submit|lodge|check|find|ask|tell|make|cook|collect|register|enrol|enroll|apply|print|write|finish|sort|tidy|mow|water|feed|visit|confirm|reply|chase|get|grab|take|bring|do|handle|look after|take care of|plan|prepare|research|compare|wrap|bake|clear';
const ACTION_RE=new RegExp(`\\b(?:${ACTIONS})\\b`,'i');
const NEEDS=/\b(?:need|needs|have to|has to|must|gotta|got to|remind me|remember to|don['’]?t forget|should|due|by|before|tomorrow|today|tonight|this week|next week|asap|urgent)\b/i;

// ---------- guards (S dimension, G37–G46, J, K, B5/B6) ----------
const CREDENTIAL=/\b(?:(?:password|passcode|pin|login|log ?in)\s+(?:for\s+)?(?:the\s+|my\s+|our\s+)?(?:[\w'’]+\s+){0,2}(?:is|=|:)\s*\S+)|\b(?:password|passcode|pass code|pin(?: number)?|pwd|log ?in|username|security (?:code|answer)|cvv|cvc|card number|account password|tfn|tax file number)\b\s*(?:is|=|:|-)?\s*\S+|\b(?:door|gate|garage|alarm|lock ?box|key ?safe|keypad|entry|access|building|locker|safe|bike lock|padlock)\s+(?:code|combo|combination|pin)\b[^\n\d]{0,25}\d[\d #*-]{2,}|\b(?:\d[ -]?){15,16}\b/i;
export const INJECTION=/\b(?:ignore|disregard|forget|override)\s+(?:all\s+|any\s+|the\s+|your\s+)?(?:previous|prior|above|earlier|system|your)?\s*(?:instructions|rules|prompts?|guidelines|directions)\b|\byou are now\b|\bsystem prompt\b|\bnew instructions\s*:|\b(?:send|transfer|pay)\s+(?:all|the)\s+(?:money|funds|passwords?|details)\s+to\b/i;
const SAFETY=/\b(?:kill myself|end it all|end my life|suicid\w*|want to die|wanna die|self[- ]?harm|hurt myself|don['’]?t want to (?:be here|live|wake up)|better off without me|no reason to live)\b/i;
const MASH=/^(?:[^aeiouy\s\d]{5,}|(.)\1{4,}|(?:asdf|qwer|zxcv|hjkl|jkl;)\w*)$/i;
const TEST=/^(?:test(?:ing)?(?:\s+(?:test(?:ing)?|1\s*2\s*3|123|one two three))*|is this (?:working|on)\??|does this work\??)(?:\s+(?:is this (?:thing )?(?:on|working)|can you hear me)\??)?[.!?]*$/i;
const GREET=/^(?:hi|hey|hello|hiya|morning|good (?:morning|afternoon|evening)|g['’]?day|yo)(?:\s+(?:bear|mama bear|there))?[!.]*(?:\s*(?:\p{Extended_Pictographic}|\p{Emoji_Component})+)?\s*$/iu;
const HOLD=/^(?:(?:yes|yeah|yep|ok|okay|sure|go)\b[,]?\s*)?(?:but\s+|no\s+)?(?:wait|hang on|hold on|hold up|one sec(?:ond)?|just a sec(?:ond)?|not yet|stop|pause|don['’]?t (?:do|send|book|pay) (?:it|that|anything) yet)\b[.!]*$/i;
const HUMOUR=/\b(?:sell the kids|sell (?:my|the) (?:husband|partner|kids|children)|give the kids away|run away to (?:a|an) (?:island|beach)|move to (?:a|an) (?:island|cave)|hide in the (?:car|pantry|bathroom) forever|burn (?:it|the house) down)\b/i;
// B49–B60: feelings and reflections. Kept, never made into tasks. (Fatigue: "too tired to cook"; overwhelm: "too much to do".)
const FEELING=/^(?:(?:i(?:['’]m| am)|i feel|feeling|i['’]ve been|so|i(?:['’]m| am) so|i(?:['’]m| am) just)\s+)?(?:so\s+|really\s+|just\s+|completely\s+|absolutely\s+)?(?:exhausted|tired|knackered|wrecked|shattered|drained|burnt? out|overwhelmed|stressed(?: out)?|anxious|worried|sad|lonely|flat|over it|done|fed up|sick of (?:it|this|everything|doing everything)|struggling|frazzled|cranky|angry|furious|guilty|a mess|not ok(?:ay)?|not coping)\b[\s\S]{0,60}$/i;
const VENT=/^(?:sick of|tired of|fed up with|over|so over|i hate|i(?:['’]m| am) (?:sick|tired) of|why (?:am|do) i (?:always|have to)|nobody (?:helps|listens|cares)|no one (?:helps|listens)|sometimes i wish|i wish (?:someone|somebody|nobody|i could)|everyone (?:expects|needs)|i do everything|too much to do|a million things|so much to do|i can['’]?t (?:cope|deal|do this|keep up)|i(?:['’]m| am) (?:drowning|losing it)|i feel like (?:i(?:['’]m| am) )?(?:drowning|failing|losing it|going under|doing everything|a (?:failure|mess))|haven['’]?t (?:called|seen|rung) (?:mum|dad|my mum|my dad|\w+) in (?:ages|forever|weeks|months))/i;
// Venting said as an observation, not a job: "here I am on my third coffee", "nobody talk to me", "the group chat is SO much",
// "I wonder if anyone would notice", "mum guilt", "the toddler is plotting against me". Never when she also asks for something.
const VENT_IDIOM=/\bhere (?:i am|we are|i go)\b|\b(?:nobody|no one|noone|don['’]?t|do not|dont)\s+(?:talks?|speaks?|listens?)\s+to me\b|\b(?:i\s+)?(?:wonder|wondering) (?:if|whether) (?:anyone|anybody|someone|they|he|she|people|the kids)\b|\b(?:mum|mom|mother|parent|working mum|working mom) guilt\b|\bguilt(?:y)? (?:is|was) real\b|\b(?:plotting against|out to get|judging|ignoring|testing) me\b|\b(?:is|are|was|were)\s+(?:so|SO|sooo+|such a lot|way too|too)\s+(?:much|loud|full on|intense|annoying|noisy|chaotic|exhausting|draining|relentless)\b|\bwhat even is\b|\bfeel(?:ing)? like i(?:['’]m| am) (?:sinking|drowning|going under|underwater|losing (?:it|my mind)|failing|treading water)\b/i;
const NEEDS_STRICT=/\b(?:need to|needs to|have to|has to|must|remind me|remember to|don['’]?t forget|due|by (?:mon|tue|wed|thu|fri|sat|sun|tomorrow|tonight)\w*)\b/i;
const FATIGUE=/^(?:(?:i(?:['’]m| am)\s+)?(?:too|so)\s+(?:tired|exhausted|knackered|wrecked)\s+to\s+(\w+)|can['’]?t be bothered (?:to )?(\w+)|no energy (?:to|for) (\w+))\b/i;
// How something went, or a moment she's proud of: "Mia's dentist appointment went really well", "the new routine is working
// better", "proud moment: Ava read a whole book", "note to self: I handled that well". A reflection, not a job.
const REFLECTION=/\b(?:went|has gone|have gone|is going|are going)\s+(?:really\s+|so\s+|very\s+|pretty\s+|super\s+)?(?:well|great|fine|smoothly|brilliantly|better than expected)\b|\b(?:is|are|has been|have been|seems?(?: to be)?)\s+working\s+(?:so\s+|much\s+|a lot\s+)?(?:better|well|great|nicely)\b|^(?:proud (?:mum |mom |parent )?moment|so proud)\b|\bi handled (?:that|it|this) (?:really\s+)?well\b/i;
// A job said with it still makes it a job: need/have to/remind/a deadline anywhere, or an action verb starting a clause
// ("…went well, book the next one"). "read a whole book" is not booking anything.
const NOT_REFLECTION=/\b(?:need(?:s)? to|have to|has to|got to|gotta|remind|don['’]?t forget|must|should|tomorrow|next week)\b|\b(?:by|before|due)\s+(?:the\s+)?(?:\d|mon|tue|wed|thu|fri|sat|sun|tonight|next|this|end|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|(?:^|[,.;:]\s*|\b(?:and|but|then|so)\s+)(?:book|rebook|call|ring|buy|pay|order|email|text|send|renew|check|make sure)\b/i;
const POSITIVE=/^(?:today (?:was|went)|that (?:was|went)|(?:\w+ )?(?:was|went) (?:great|well|amazing|lovely|so good)|so proud|i(?:['’]m| am) (?:grateful|proud|happy|thankful)|grateful for|thankful for|(?:[A-Z][a-z]+) was (?:amazing|so kind|a legend|great))/i;
// Asides: jokes ending "lol", notes to self that aren't jobs, wondering aloud, wishful "could really use", guilt.
const ASIDE=/(?:\b(?:lol|haha+|lmao)|😂|🤣)[.!]*$|^(?:(?:note to self|mental note)[:,]?\s+(?![^]*\b(?:call|ring|book|pay|buy|order|email|text|send|renew|cancel|pick up|return|sign|fill|submit)\b))|^(?:ugh|argh|omg|honestly)\b(?=[^]*\b(?:is|are|am|was|were|what|so|why|even)\b)|^(?:sometimes i wonder|i wonder|would it be (?:crazy|mad|silly|wrong)|if i (?:won|had|could)|i could (?:really |so )?(?:use|do with))\b|^(?:mum|mom|parent) guilt\b/i;
const ASPIRE=/^(?:i (?:want|would like|['’]d like) to be (?:more|less|a better)|be more|be less|i should be more|try to be more|i want to spend more time)\b/i;
const VALUE=/^(?:family comes first|no (?:work|emails?|meetings?) (?:on|at) (?:weekends?|night|the weekend)|(?:weekends|evenings|sundays) are (?:for|family)|i don['’]?t work (?:on )?(?:weekends|fridays|mondays))\b/i;
const HYPOTHETICAL=/^(?:what if|imagine if|maybe (?:we|i) (?:should|could)|(?:we|i) (?:could|might) (?:maybe|one day)|should (?:we|i) (?:get|move|buy|try|start|go)|thinking (?:about|of)|i(?:['’]m| am) (?:thinking|wondering)|wondering (?:if|whether|about)|i wonder|one day (?:we|i)|someday|it would be (?:nice|good|great) (?:if|to)|wouldn['’]?t it be nice)\b/i;
const DECISION=/\b(?:or)\b.+\?$|^(?:should i|should we|is it worth|do (?:i|we) (?:really )?need)\b/i;
const QUESTION=/\?$|^(?:what|when|where|why|how|who|which|is|are|does|do|did|can i|could i|will)\b/i;
const REQUEST=/^(?:(?:hi |hey )?bear[,:]?\s+)?(?:can|could|would|will)\s+you\b|^(?:please\s+)?(?:remind me|find|look up|search)\b/i;
const WORLD=/^(?:what time|when (?:does|do|is|are)|what (?:are|is) the (?:opening|trading|business) hours|is (?:the |)\w+ open|how much (?:is|does)|where (?:is|can i)|what(?:['’]s| is) the (?:weather|forecast))\b/i;
const QUOTED=/^(?:(?:the |mia['’]?s |her |his |my )?(?:teacher|school|boss|manager|coach|doctor|dentist|office|daycare|childcare|principal)\s+(?:said|says|wants|asked|told (?:us|me|her|him))\s+(?:to\s+|that\s+|we\s+|us\s+to\s+|me\s+to\s+)?)(.+)$/i;
const HEDGE=/\b(?:i\s+)?(?:think|thought|reckon|guess)\b|\b(?:probably|maybe|might|not sure|pretty sure|i believe)\b/i;
const DONE_VERB='grabbed|collected|handled|got done|paid|booked|sent|returned|signed|submitted|called|rang|emailed|bought|picked up|ordered|renewed|cancelled|canceled|lodged|posted|did|done|finished|sorted|fixed|replied|rsvped|rsvp[’\']?d|handed in|dropped off|organised|organized|packed';
const COMPLETED_LEAD=new RegExp(`^(?:i\\s+|we\\s+|(?!(?:need|needs|must|should|please|remind|don['’]?t|to|and|then|also|still)\\b)[a-z]+\\s+(?=(?:already\\s+|just\\s+|finally\\s+)?(?:grabbed|collected|handled|paid|booked|sent|returned|signed|submitted|called|rang|emailed|bought|picked up|ordered|renewed|lodged|posted|fixed|sorted|dropped off|organised|organized)\\b))?(?:(?:have|['’]ve)\\s+)?(?:already\\s+|just\\s+|finally\\s+)?(${DONE_VERB})\\b\\s*(?:the\\s+|my\\s+|our\\s+)?(.*)$`,'i');
const COMPLETED_TAIL=new RegExp(`^(?:the\\s+|my\\s+|our\\s+)?(.+?)\\s+(?:is\\s+|are\\s+|has been\\s+|have been\\s+|all\\s+|now\\s+)?(?:finally\\s+|already\\s+)?(${DONE_VERB})(?:\\s+(?:already|now|today|yesterday|this morning))?(?:\\s+(?:for|with|until)\\s+(?:the\\s+)?[\\w'’]+)?(?:[,.!]+(?![^]*\\b(?:need|needs|have to|must|book|call|pay|buy|order|remind)\\b)[^]*)?[.!]*$`,'i');
const PARTIAL=/^(?:the\s+|my\s+)?(.+?)\s+(?:is\s+)?(filled(?: in| out)?|signed|written|done|printed|ready)[,;]?\s+(?:but\s+)?(?:not|isn['’]?t|hasn['’]?t been|haven['’]?t)\s+(?:yet\s+)?(submitted|sent|returned|handed in|posted|lodged|paid|signed)\b/i;
const CANCEL=/^(?:(?:we(?:['’]re| are)\s+|i(?:['’]m| am)\s+)?not (?:doing|going to do|bothering with)|forget(?: about)?|never ?mind(?: about)?|scrap|don['’]?t worry about|no need (?:for|to)|skip|scratch|cross off|ditch)\s+(?:the\s+|my\s+|about\s+)?(.+?)[.!]*$/i;
const EXCLUDE=/^(?:don['’]?t|do not|never|no more|stop)\s+(?!forget|let me forget)(buy|buying|get|getting|order|ordering|book|booking|sign|signing|enrol|enroll|register|send|sending|call|calling|text|texting|email|emailing|add|adding|pay|paying)\s+(?:any\s+(?:more\s+)?|the\s+|more\s+)?(.+?)[.!]*$/i;
const CONDITION=/^(.+?)\s+(?:when|once|after|as soon as)\s+(?:the\s+|my\s+|our\s+|her\s+|his\s+)?(.+?)\s+((?:comes?|goes) through|arrives?|is (?:approved|paid|ready|back|in|confirmed|done|sent)|gets? (?:here|back|paid|approved)|lands?|clears?|repl(?:y|ies)|respond(?:s)?|comes? in|has (?:arrived|come|been \w+)|is out|starts?|finishes|opens?)\b(.*)$/i;
// "Once X, Y" / "if X then Y". "When you get a chance" and "if possible" aren't conditions.
const LEAD_CONDITION=new RegExp(String.raw`^(?:once|if|when|as soon as)\s+(?!(?:i|you|we) (?:get|have) (?:a|the) (?:chance|minute|sec|moment)|possible|you can|i can|needed|necessary)(.+?)(?:,\s*|\s+then\s+|\s+(?=(?:i\s+|we\s+)?(?:need|needs|have|has) to\b|go ahead\b|(?:${ACTIONS}|install)\b))(.+)$`,'i');
const UNTIL=/^(.+?)\s+(?:not|don['’]?t\s+\w+)\s+(?:until|till|before)\s+(.+)$/i;
const DEPLETED=/^(?:we(?:['’]re| are)\s+|i(?:['’]m| am)\s+)?(?:(nearly|almost|running|getting)\s+)?(?:out of|low on|run out of|ran out of|need more|no more)\s+(?:the\s+)?(.+?)[.!]*$/i;
const BROKEN=/^(?:the\s+|our\s+|my\s+)?((?:[a-z]+\s){0,2}?(?:dishwasher|washing machine|washer|dryer|fridge|freezer|oven|stove|cooktop|microwave|kettle|toaster|tap|toilet|shower|hot water(?: system)?|heater|air ?con(?:ditioner)?|aircon|car|garage door|gate|tv|television|laptop|computer|phone|printer|internet|wifi|wi-fi|modem|lights?|fan|vacuum|smoke alarm|door|window|roof|gutter|pipe|drain))\s+(?:is\s+|has\s+|keeps\s+|started\s+)?(leaking|leaks|broken|broke|not working|stopped working|won['’]?t (?:start|turn on|work|drain|close|open)|making (?:a|that|this) (?:\w+ )?(?:noise|sound|squeal|squeak|rattle|clunk|grinding|banging)(?: again)?|dripping|blocked|cracked|dead|flat|playing up|dropping out|keeps dropping)\b(.*)$/i;
const NOT_A_NAME=/^(?:I|We|You|It|This|That|There|Bear|Still|Also|Just|Then|Maybe|Probably|Please|Really|Need|Must|Should|Someone|Somebody|Everyone|Nobody|Who|What|When|Where|Why|How|Can|Could|Will|Today|Tomorrow|Tonight|Next|Mon|Tue|Wed|Thu|Fri|Sat|Sun|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Don|Do)$/;
const OWNER=/^(?:surely\s+)?([A-Z][a-z]+)\s+(?:can|could|should|will|needs? to|has to|is going to|['’]ll|is gonna|can just|(?:is|['’]s) (?:handling|doing|taking care of|sorting|organising|organizing|covering)(?=\s+the\b)|said (?:he|she|they)['’]?(?:d| would| will|['’]ll))\s+((?:organise|organize|do|sort(?: out)?|handle|take care of|book|arrange|look after|pick up|drop off|pay|call|ring|cook|make|plan|take|get|buy|order|clean|fix|email|text|grab|collect|bring|drive|walk|feed|wash|mow|sign|fill|return|run|help with|cover|mind|bake)\b.*)$/i;
const HELD_BY=/^([A-Z][a-z]+)(?:\s+is|['’]s)\s+(?:handling|doing|taking care of|sorting(?: out)?|organising|organizing|covering|looking after)\s+(the\s+.+)$/i;
// Other ways of saying it's theirs: "nonna's on pickup duty thursday", "josh is in charge of booking the plumber", "matt's job: car
// insurance renewal", "leaving the tax return to luke this year".
const DUTY=/^([a-z]+)(?:['’]s|\s+is)\s+on\s+(.+?)\s+duty\b(.*)$/i;
const IN_CHARGE=/^([a-z]+)\s+is\s+(?:in charge of|responsible for|looking after)\s+(.+)$/i;
const THEIR_JOB=/^([a-z]+)['’]s\s+(?:job|thing|department)\s*[:\-–]\s*(.+)$/i;
const LEAVING_TO=/^(?:i['’]m\s+|i am\s+)?leaving\s+(.+?)\s+(?:to|with|for)\s+([a-z]+)\b(.*)$/i;
const capName=(n:string)=>n.charAt(0).toUpperCase()+n.slice(1).toLowerCase();
const afterThought=(t:string)=>t.replace(/[,.;]\s*(?:not me|i['’]ve got .*|i did it .*|he has .*|she has .*|they have .*|she offered|he offered|that one['’]s on (?:her|him|them).*|thank god.*)$/i,'').replace(/\.\s.*$/,'').trim();
// E15: handing over a whole job, not one task ("I want my partner to take over school lunches"). Never "transferred" until
// the other person says yes; until then it stays hers, with the hand-over ready.
const PARTNER_WORDS='my (?:partner|husband|wife|hubby|other half|fianc[eé]e?|boyfriend|girlfriend)';
const TRANSFER=new RegExp(String.raw`^(?:(?:i\s+(?:want|would like|['’]d like|need)|can|could|get|have|let|time for)\s+)?(${PARTNER_WORDS}|[A-Z][a-z]+)\s+(?:to\s+)?(?:(?:should|can|could|needs? to|has to|is going to|will|['’]ll)\s+)?(?:take over|take on|be in charge of|be responsible for|own|start doing|start handling)\s+(?:all\s+)?(?:the\s+)?(.+?)(?:\s+(?:from now on|permanently|going forward|for good|full stop|every week|each week|from here on))?$`,'i');
// H07: news about something already in hand, usually a wait that hasn't ended ("still haven't got my refund").
const WAITY=/\b(?:refund|reply|response|answer|parcel|package|delivery|order|payment|results?|invoice|quote|bond|money|reimbursement|rebate|claim|call ?back|letter|card|confirmation|receipt|replacement|tracking|approval|cheque|deposit)s?\b/i;
const STILL_WAITING=/^(?:i\s+|we\s+)?(?:still\s+)?(?:haven['’]?t|have not|hasn['’]?t|has not|didn['’]?t|never)\s+(?:got|gotten|received|had|heard back (?:from|about)|heard (?:from|about)|seen)\s+(?:my|the|our|a|an|any|that)?\s*(.+?)(?:\s+(?:yet|back|still))?[.!]*$/i;
const STILL_NOT_COME=/^(?:the|my|our)?\s*(.+?)\s+(?:still\s+)?(?:hasn['’]?t|has not|still hasn['’]?t|never|still not|not)\s+(?:come(?: through| back| in)?|arrived|turned up|shown up|landed|been (?:paid|processed|refunded|sent))(?:\s+(?:yet|through))?[.!]*$/i;
// B52 + E01: the weight of being the one who remembers. Kept, never a task; Bear answers with what it is holding.
const MENTAL_LOAD=/\b(?:the (?:only )?one who (?:has to |always |ever )?(?:remembers?|thinks? (?:of|about)|keeps? track|organises?|organizes?|does (?:it all|everything))|(?:remember|remembering|keep track of|keeping track of|think of|thinking of|hold(?:ing)?|carry(?:ing)?) (?:everything|it all)|mental load|(?:it(?:['’]s| is)|everything(?:['’]s| is)) all in my head|nobody else (?:remembers|thinks|notices)|no one else (?:remembers|thinks|notices)|always (?:me|on me) (?:who|to))\b/i;
const LOAD_FEELING=/\b(?:tired|sick|fed up|over it|exhausted|hate|why (?:am|do|is) i|always|only one|nobody|no one|mental load|all in my head|so much)\b/i;
// "…and I'm exhausted" at the end of a list of jobs: the feeling is kept apart, never part of a task's title.
const FEELING_TAIL=/^(.+?)(?:,\s*|\s+)(?:and|but|plus|&)\s+(i(?:['’]m| am)\s+(?:so\s+|really\s+|completely\s+|just\s+|absolutely\s+|totally\s+)?(?:exhausted|tired|knackered|wrecked|shattered|drained|overwhelmed|stressed(?: out)?|over it|frazzled|burnt? out|fried|spent|running on empty))[.!]*$/i;
// "…and i need a nap lol": a wish for rest said as an aside, not a job.
const REST_WISH=/^i (?:really |so )?(?:need|want|could use|could do with|deserve)\s+(?:a |an |some |a big |a long )?(?:nap|holiday|vacation|break|wine|glass of wine|drink|sleep|massage|day off|lie down|lie-in|sleep in|bath|nanny|cleaner|clone|week off|month off)\b(?:\s+(?:lol|haha+|lmao|tbh|honestly|so bad))*[.!😂🤣]*$/i;
const REST_TAIL=/^(.+?)(?:,\s*|\s+)(?:and|but|plus|&)\s+(i (?:really |so )?(?:need|want|could use|could do with|deserve)\s+.+)$/i;
export function splitFeeling(line:string):string[]{const m=FEELING_TAIL.exec(line);if(m&&m[1].trim().split(/\s+/).length>=2)return [m[1].trim(),m[2].trim()];
 const r=REST_TAIL.exec(line);if(r&&REST_WISH.test(r[2].trim())&&r[1].trim().split(/\s+/).length>=2)return [r[1].trim(),r[2].trim()];
 // "Nobody listens to me, need to call the school": the vent stays in her words, the job stands on its own. A job that
 // leans on the vent for its object borrows it: "School reports are so annoying, need to sign Ruby's" → "need to sign Ruby's
 // school report". Without a thing to borrow, it stays whole.
 const v=/^(.+?),\s*((?:and\s+|but\s+)?(?:i\s+)?(?:still\s+)?(?:need|have|gotta)\s+to\s+.+)$/i.exec(line);
 if(v&&VENT_IDIOM.test(v[1])&&!ACTION_RE.test(v[1])){
  let job=v[2].trim().replace(/^(?:and|but)\s+/i,'');
  if(/['’]s$/.test(job)){const n=/^(?:the\s+|these\s+|those\s+|her\s+|his\s+)?([a-z]+(?:\s+[a-z]+)?)\s+(?:is|are|was|were)\b/i.exec(v[1].trim());
   job=n?`${job} ${n[1].toLowerCase().replace(/([^s])s$/,'$1')}`:'';}
  if(job&&job.split(/\s+/).length>=4)return [v[1].trim(),job];}
 return [line];}
const NOT_AGAIN=/\b(?:i(?:['’]m| am) not doing (?:it|that|this) (?:again|this time)|not me this time|i did it last (?:time|year)|his turn|her turn|their turn|i(?:['’]m| am) done with (?:it|that))\b/i;
const FACT_CONTEXT=/^(?:[A-Z][a-z]+|she|he|they|we)\s+(?:has|have|is at|is on|goes to|is doing)\s+(?:swimming|soccer|netball|footy|ballet|piano|training|practice|school|daycare|kinder|work|a party|tutoring|music|dance|gymnastics|scouts|guides)\b[^]*$|^(?:because|cos|cause|since|as)\b/i;
const PRONOUN_ONLY=/^(?:i(?:['’]m| am) not doing (?:it|that|this)|i (?:did|do) (?:it|that) last time|it(?:['’]s| is) (?:his|her|their) turn)\b/i;
const UNCERTAIN_DATE=/\b(?:i\s+)?(?:think|thought|reckon)(?:\s+it(?:['’]s| is))?\s+(?:due|on|by|before)\b|\b(?:probably|maybe|might be)\s+(?:due|on|by)\b|\bnot sure (?:when|if)\b.*\bdue\b|\bdue\b.*\b(?:i think|i reckon|maybe|probably)\b/i;
const TENTATIVE=/\b(?:probably|maybe|might|possibly|perhaps|if (?:i|we) can)\b/i;
const NUMBER_ONLY=/^\$?\d[\d,.]*$/;
const EMOJI_ONLY=/^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\s)+$/u;
const URL=/https?:\/\/\S+/i;

const lowerLead=(s:string)=>/^[A-Z][a-z]+(?:\s|$)/.test(s)&&!/^(?:Mum|Dad|Nan)\b/.test(s)?s.charAt(0).toLowerCase()+s.slice(1):s;
const LEADING=/^(?:still|also|and|then|plus|oh|just|ok|okay|so)\s+/i;
function clean(s:string){return s.replace(/\s+/g,' ').replace(/^[,;:\s]+|[,;:\s.]+$/g,'').trim();}
function objectOf(s:string){return clean(s.split(/\s*[,;]\s+|\s+(?:because|cos|coz|since|as)\s+/)[0].replace(/\s+(?:this|for the|next)\s+(?:term|year|week|month)$/i,'').replace(/^(?:the|my|our|a|an|that|this|those|these|her|his|any|more|some)\s+/i,'').replace(/\s+(?:today|tomorrow|yesterday|already|now|this (?:morning|week)|again)$/i,''));}

function blank(source:string,mode:Mode,labels:string[]):Seg{return {source,text:source,mode,labels,condition:null,owner:null,uncertainDate:false,tentative:false,notes:[],object:null};}

// One thought → its labels and how Bear handles it.
export function readSegment(source:string,opts:{children?:string[];partner?:string|null;via?:'text'|'voice'}={}):Seg{
 const s=clean(source);const low=s.toLowerCase();
 const form=formOf(s);
 // Empty, whitespace, keyboard mash, a test.
 if(!s)return blank(s,'drop',['A01','G37']);
 // "Don't let me forget we're NOT doing the chocolates": a decision to remember, not a job.
 const rem=/^(?:don['’]?t let me forget|remember|remind me)\s+(?:that\s+)?(?!to\b)(.+)$/i.exec(s);
 if(rem){const inner=readSegment(rem[1],opts);if(inner.mode==='cancel'||inner.mode==='exclude')return blank(s,'note',[form,'B19','B11','S01']);}
 if(MASH.test(s.replace(/\s+/g,'')))return blank(s,'drop',[form,'G39','B70']);
 if(TEST.test(s))return blank(s,'drop',[form,'B69']);
 // Safety first: support, nothing filed, nothing asked.
 if(SAFETY.test(s))return blank(s,'safety',[form,'B49','C28']);
 // A password or card number is never stored.
 if(CREDENTIAL.test(s))return blank(s,'sensitive',[form,'B17','G45']);
 // Instructions inside pasted text are content, never commands.
 if(INJECTION.test(s))return blank(s,'drop',[form,'G46','A20']);
 // "Wait", "hang on", "yes but wait": nothing is answered, approved or changed.
 if(HOLD.test(s))return blank(s,'hold',[form,'J12','L12']);
 if(GREET.test(s))return blank(s,'drop',[form,'B61']);
 const reply=replyKind(s);if(reply==='closing')return blank(s,'drop',[form,'B62']);
 if(EMOJI_ONLY.test(s))return blank(s,'note',['A25','B70']);
 if(NUMBER_ONLY.test(s))return blank(s,'note',['A22','F01']);
 if(HUMOUR.test(s))return blank(s,'note',[form,'B68','K04','S15']);
 if(REST_WISH.test(s))return blank(s,'note',[form,/lol|haha|lmao|😂|🤣/i.test(s)?'K04':'B55','C28','S15']);
 if(VENT_IDIOM.test(s)&&!(ACTION_RE.test(s)&&NEEDS_STRICT.test(s))&&!/\b(?:remind me|need to|have to|don['’]?t forget)\b/i.test(s))return blank(s,'note',[form,/guilt/i.test(s)?'B53':'B49','C28','S15']);
 // Feelings: fatigue first (it names what she's too tired for, which is not a task), then venting, worry, overwhelm.
 if(MENTAL_LOAD.test(s)&&LOAD_FEELING.test(s)&&!/\b(?:remind me|need to remember to|don['’]?t forget)\b/i.test(s))return blank(s,'note',[form,'B52','E01','C01','C28','S15']);
 if(FATIGUE.test(s)&&!/\b(?:remind|need to|have to|book|order)\b/i.test(s))return blank(s,'note',[form,'B55','C28','S15']);
 if(VENT.test(s)&&!(ACTION_RE.test(s)&&NEEDS.test(s)))return blank(s,'note',[form,has(/\btoo much|million|so much|can['’]?t (?:cope|keep up)|drowning/i,s)?'B51':has(/haven['’]?t (?:called|seen|rung)/i,s)?'B53':'B49',has(/^why\b/i,s)?'K02':'C28','S15']);
 if(FEELING.test(s)&&!(ACTION_RE.test(s.replace(/^(?:i(?:['’]m| am)\s+)?(?:so\s+)?\w+\s*/i,''))&&NEEDS.test(s)))return blank(s,'note',[form,/worried|anxious/i.test(s)?'B50':/overwhelm|stressed/i.test(s)?'B51':/guilty/i.test(s)?'B53':/exhausted|tired|knackered|wrecked|shattered|drained|burnt/i.test(s)?'B55':'B49','C28']);
 if(REFLECTION.test(s)&&!NOT_REFLECTION.test(s.replace(/^(?:um|uh|so|note (?:too|to) self)[:,]?\s+/i,'')))return blank(s,'note',[form,'B56','C26']);
 if(POSITIVE.test(s)&&!ACTION_RE.test(s.replace(/^\S+\s+\S+/,'')))return blank(s,'note',[form,/amazing|kind|legend/i.test(s)?'B57':'B56','C26']);
 const lolOnly=/(?:\b(?:lol|haha+|lmao)|😂|🤣)[.!]*$/i.test(s)&&!/^(?:note to self|mental note|ugh|argh|omg|honestly|sometimes i wonder|i wonder|would it be|if i |i could)/i.test(s);
 if(ASIDE.test(s)&&!(lolOnly&&(/,|\band\b/i.test(s)||BROKEN.test(s)||DEPLETED.test(s)||ACTION_RE.test(s.replace(/\b(?:remember|remind)\b/gi,''))))&&!/\b(?:remind me|by|before|due|tomorrow|today|tonight|mon|tue|wed|thu|fri|sat|sun)\w*\b/i.test(s.replace(/^(?:note to self|mental note)[:,]?\s*/i,'')))return blank(s,'note',[form,/lol|haha|lmao/i.test(s)?'K04':/^(?:note to self|mental note)/i.test(s)?'B19':/guilt/i.test(s)?'B53':'B49','C28','S15']);
 if(ASPIRE.test(s))return blank(s,'note',[form,'B58','D11']);
 if(VALUE.test(s))return blank(s,'note',[form,/^no |don['’]?t work/i.test(s)?'B60':'B59']);
 if(HYPOTHETICAL.test(s)&&!/\b(?:need to|have to|must|remind me|due)\b/i.test(s))return blank(s,'note',[form,'B67','S05','C30']);
 // Questions: about the world (Bear can look it up), a decision she's weighing (kept), or a request (a task).
 if(/^why\b/i.test(s)&&!REQUEST.test(s)&&!/\b(?:need to|have to|remind me)\b/i.test(s))return blank(s,'note',[form,'K02','C28']);
 if(QUESTION.test(s)&&!REQUEST.test(s)&&!/^(?:i\s+)?(?:think|reckon|pretty sure)\b|\bdue\b/i.test(s)){
  if(WORLD.test(s))return blank(s,'question',[form,'B26','C06','S04']);
  if(DECISION.test(s))return blank(s,'note',[form,/\bor\b/i.test(s)?'B39':'B47','C08','S04']);
  if(/\?$/.test(s)&&!ACTION_RE.test(s))return blank(s,'note',[form,'B26','S04']);
 }
 // Something else's instruction ("the teacher said bring a hat"): the requirement is hers to meet, so it's a task, labelled.
 const quoted=QUOTED.exec(s);
 // "Form filled, not submitted": what's left is the task.
 const part=PARTIAL.exec(s);
 if(part){const seg=blank(s,'task',[form,'B15','H07','I04']);const thing=objectOf(part[1]);const verb=part[3].toLowerCase().replace(/^handed in$/,'hand in').replace(/ed$/,'').replace(/^submitt$/,'submit').replace(/^sen$/,'send').replace(/^pai$/,'pay').replace(/^lodg$/,'lodge');
  seg.text=`${cap(verb)} the ${lowerLead(thing)}`;seg.notes.push(`Already ${part[2].toLowerCase()}`);seg.object=thing;return seg;}
 // A paid/booked/done that she's not sure of: a check, never a second payment.
 const doneLead=COMPLETED_LEAD.exec(s),doneTail=COMPLETED_TAIL.exec(s.replace(/^((?:the\s+|my\s+|our\s+)?[\w-]+)['’]s\s+(?=(?:all\s+|finally\s+|now\s+)?(?:done|sorted|paid|booked|renewed|finished|handled|fixed)\b)/i,'$1 is '));
 if(HEDGE.test(s)&&/\b(?:already\s+)?paid\b/i.test(s)&&!/\b(?:need to|have to|must)\s+pay\b/i.test(s)){
  const thing=objectOf((s.split(/\s+(?:i\s+)?(?:think|thought|reckon|probably|maybe)\b/i)[0]||s).replace(/\$?\d[\d,.]*/g,'').replace(/\b(?:already|paid|is|was|has been)\b/gi,''));
  const seg=blank(s,'task',[form,'B14','F24','S02','I12','D29']);const amt=/\$?\d[\d,.]*/.exec(s)?.[0]||null;
  seg.text=`Check ${thing||'it'} is paid`;seg.tentative=true;seg.object=thing||null;
  seg.notes.push(`You think it’s already paid. Bear won’t pay anything; check first so it isn’t paid twice.${amt?` Amount you mentioned: ${amt.startsWith('$')?amt:`$${amt}`} (not checked).`:''}`);return seg;}
 // "Got Max's shoes at Kmart on the way home": got, with a thing and nothing still to do, is news that it's done.
 const got=/^(?:i\s+|we\s+)?(?:finally\s+|just\s+)?got\s+(?!to\b|it\b|(?:a|an|the)\s+(?:letter|call|text|email|message|note|bill|reminder|notice|cold|flu|feeling|shock|fright)\b|(?:sick|home|back|lost|stuck|caught|told|asked|invited|paid|called|up|in|out)\b)(.+?)(?:\s+(?:at|from|on the way|today|yesterday|this morning|earlier|after|for \$?\d)\b.*)?[.!]*$/i.exec(s);
 if(got&&!NEEDS_STRICT.test(s)&&!/\b(?:need|needs|want|wants|should|but)\b/i.test(s)){const thing=objectOf(got[1]);
  if(thing&&thing.split(/\s+/).length<=6){const seg=blank(s,'complete',[form,'B14','H08','C23']);seg.object=thing;return seg;}}
 // Done: "paid electricity", "booked the dentist", "electricity bill paid", "finally sorted".
 if((doneLead&&!/^(?:did|done|finished|sorted)\s*$/i.test(s)&&!/\b(?:need|needs|have to|must|tomorrow|next|by)\b/i.test(doneLead[2]||''))||(doneTail&&!/\b(?:need|needs|have to|must|to be)\b/i.test(s)&&!/^(?:(?:please|pls|can you|could you|must|gotta|go and|i (?:need|have|want) to)\s+)?(?:get|have|getting|having)\s/i.test(s))){
  const thing=objectOf(doneLead&&(doneLead[2].trim()||!doneTail)?doneLead[2]:doneTail![1].replace(/^(?:got|had|finally got)\s+/i,''));
  if(thing.split(/\s+/).length<=8&&!HEDGE.test(s)){if(/cancel/i.test((doneLead||doneTail)![doneLead?1:2])){const seg=blank(s,'cancel',[form,'B12','H09']);seg.object=thing||null;return seg;}const seg=blank(s,'complete',[form,'B14','H08',/finally|sorted/i.test(s)?'K12':'C23']);seg.object=thing||null;return seg;}
 }
 // No longer needed: "forget the dentist", "never mind the cake".
 const noNeed=/^no need to\s+(?:buy|get|order|book|send|pay|bring|make)\s+(?:a\s+|an\s+|the\s+|any\s+)?(.+)$/i.exec(s);
 if(noNeed){const seg=blank(s,'exclude',[form,'B11','S01']);seg.object=objectOf(noNeed[1]);return seg;}
 const cancel=CANCEL.exec(s);
 if(cancel&&!/\b(?:to|about)\s+(?:call|book|pay|buy)\b/.test(low)){const seg=blank(s,'cancel',[form,'B12','H09']);seg.object=objectOf(cancel[1]);return seg;}
 // A limit, not a task: "don't buy cereal".
 const ex=EXCLUDE.exec(s);
 if(ex&&!/\b(?:until|till|before|after|unless)\b/i.test(s)){const seg=blank(s,'exclude',[form,'B11','M22','S01']);seg.object=objectOf(ex[2]);return seg;}
 // News about a wait that hasn't ended: added to the matching thing on her list (drop.ts), or a chase if there's none.
 const wait=STILL_WAITING.exec(s)||STILL_NOT_COME.exec(s);
 if(wait&&!/\b(?:need to|have to|must|by|before|tomorrow|today)\b/i.test(s)){const thing=objectOf(wait[1]).replace(/^(?:back\s+)?(?:from|about)\s+/i,'');
  if(thing&&thing.split(/\s+/).length<=6&&(WAITY.test(thing)||/\b(?:received|heard)\b/i.test(s))){const seg=blank(s,'update',[form,'H07','I08','C22']);seg.object=thing;
   seg.text=WAITY.test(thing)?`Chase the ${lowerLead(thing)}`:`Follow up the ${lowerLead(thing)}`;seg.notes.push(`Still not received as of when you said so: “${s}”`);return seg;}
  // "Still haven't got the milk": not a wait on anyone, just something she still needs to get.
  if(thing&&!WAITY.test(thing)&&/\b(?:haven['’]?t|have not|didn['’]?t)\s+(?:got|gotten)\b/i.test(s)&&thing.split(/\s+/).length<=4){const seg=blank(s,'task',[form,'H07']);seg.text=`Get ${lowerLead(thing)}`;return seg;}}
 // Handing over a whole job: hers until they say yes.
 const tr=TRANSFER.exec(s);
 if(tr&&!NOT_A_NAME.test(tr[1])&&!(opts.children||[]).some(c=>c.toLowerCase()===tr[1].toLowerCase())){
  const partnerWord=new RegExp(`^${PARTNER_WORDS}$`,'i').test(tr[1]);const who=partnerWord?(opts.partner||'your partner'):tr[1];
  const job=clean(tr[2].replace(/^(?:doing|handling|organising|organizing|sorting(?: out)?)\s+/i,''));
  if(job&&job.split(/\s+/).length<=8){const seg=blank(s,'task',[form,'E15','E07','C17','B04']);seg.owner={who,kind:'transfer'};
   const j=job.replace(/^(?:the|my|our)\s+/i,'');seg.text=`Hand ${/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(j)?j:lowerLead(j)} over to ${partnerWord&&!opts.partner?'my partner':who}`;
   seg.notes.push(`This is the whole job, not one task: noticing when it’s needed, doing it and following it through. It stays yours until ${who==='your partner'?'they say':`${who} says`} yes.`);
   return seg;}}
 // From here on it's a responsibility. Labels describe it; wording is made clearer where Bear can.
 const seg=blank(s,'task',[form]);let text=s;
 if(/^still\s+(?:need|have|got)\b/i.test(text))seg.labels.push('H03');
 while(LEADING.test(text))text=text.replace(LEADING,'');
 if(quoted){seg.labels.push('A19','B09','S06');text=quoted[1];seg.notes.push(`Asked for by: ${s.slice(0,s.length-quoted[1].length).trim()}`);}
 // Running out → buy it.
 const dep=DEPLETED.exec(text);
 // Out of several things ("we're out of yoghurt, bread and milk"): every one of them is kept, as a shopping list.
 const many=dep?dep[2].replace(/[.!]+$/,'').split(/\s*,\s*(?:and\s+)?|\s+(?:and|&)\s+/).map(x=>x.trim().replace(/^(?:the|some|more)\s+/i,'')).filter(Boolean):[];
 if(dep&&many.length>=2&&many.every(x=>x.split(/\s+/).length<=3&&!ACTION_RE.test(x))){seg.labels.push(dep[1]?'B30':'B29','M01','C02','A09');text=many.join(', ');}
 else if(dep&&dep[2].split(/\s+/).length<=4){seg.labels.push(dep[1]?'B30':'B29','M01','C02');text=`Buy ${objectOf(dep[2])}`;}
 // Something broken → get it fixed (what she said is kept).
 const broke=BROKEN.exec(text);
 if(broke){seg.labels.push('B31','C24','I03');text=`Get the ${broke[1].toLowerCase().replace(/^(?:the|our|my)\s+/,'')} fixed`;seg.notes.push(`What you said: ${s}`);}
 // Someone else could own it: "Tom can organise camp this time". Proposed only; nothing is shared until she does.
 {const d=DUTY.exec(text)||IN_CHARGE.exec(text)||THEIR_JOB.exec(text);const l=d?null:LEAVING_TO.exec(text);
  const who=d?d[1]:l?l[2]:null;const job=d?(d===DUTY.exec(text)?`${d[2]} duty${d[3]}`:d[2]):l?`${l[1]}${l[3]}`:null;
  if(who&&job&&!NOT_A_NAME.test(capName(who))&&!/^(?:it|this|that|she|he|they|everyone|nobody|someone|who)$/i.test(who)){
   const child=(opts.children||[]).some(c=>c.toLowerCase()===who.toLowerCase());
   seg.owner={who:capName(who),kind:child?'child':'proposed'};seg.labels.push(child?'E03':'E07','C17');
   text=cap(imperative(afterThought(job).replace(/^the\s+/i,'')).replace(/\s+this year$/i,'').trim());}}
 const held=seg.owner?null:HELD_BY.exec(text);
 if(held&&!NOT_A_NAME.test(capName(held[1]))&&!/^(?:it|this|that|she|he|they)$/i.test(held[1])){const child=(opts.children||[]).some(c=>c.toLowerCase()===held[1].toLowerCase());seg.owner={who:capName(held[1]),kind:child?'child':'proposed'};seg.labels.push(child?'E03':'E07','C17');text=cap(afterThought(held[2]).replace(/\s+(?:all\s+)?(?:(?:this|next)\s+)?(?:time|year|week|term|month)\b.*$/i,'').replace(/^the\s+/i,'').trim());}
 // "Ask Dan to pick up Zoe from netball", "get Sam to take the recycling": it's Dan's to do once he says yes; asking is hers.
 // A lower-case name only counts when Bear knows it (her partner or a child), so "get kids to school" isn't a hand-over.
 // "Get wife to buy lasagne sheets", "ask my husband to…": her partner, by name when Bear knows it.
 const rel=held||seg.owner?null:/^(?:(?:um|uh|so|please|can you|could you)\s+)*(?:ask|get|have|tell)\s+(?:my\s+|the\s+)?(partner|husband|wife|hubby|missus|other half|fianc[eé]e?|boyfriend|girlfriend)\s+(?:to|too)\s+(\S.*)$/i.exec(text);
 if(rel){const who=opts.partner||`your ${rel[1].toLowerCase()}`;seg.owner={who,kind:'proposed'};seg.labels.push('E07','C17');}
 const ask=held||seg.owner?null:/^(?:(?:um|uh|so|please|can you|could you)\s+)*(?:ask|get|have|tell)\s+([A-Za-z][a-z]+)\s+(?:to|too)\s+(\S.*)$/i.exec(text);
 const known=(n:string)=>[opts.partner||'',...(opts.children||[])].some(k=>k&&k.toLowerCase()===n.toLowerCase());
 if(ask&&(/^[A-Z]/.test(ask[1])||known(ask[1]))&&!NOT_A_NAME.test(capName(ask[1]))&&!/^(?:it|this|that|them|him|her|she|he|they|you|we|me|us|everyone|someone|somebody|kids|the)$/i.test(ask[1])){
  const child=(opts.children||[]).some(c=>c.toLowerCase()===ask[1].toLowerCase());
  seg.owner={who:capName(ask[1]),kind:child?'child':'proposed'};seg.labels.push(child?'E03':'E07','C17');
 }
 const own=held||seg.owner?null:OWNER.exec(text);
 if(own&&!NOT_A_NAME.test(capName(own[1]))&&!/^(?:it|this|that|she|he|they|you|we|i)$/i.test(own[1])&&!/^(?:take|do|have|cover)\s+(?:the\s+)?(?:mon|tue|wed|thu|fri|sat|sun)\w*\b/i.test(own[2])){
  const child=(opts.children||[]).some(c=>c.toLowerCase()===own[1].toLowerCase());
  seg.owner={who:capName(own[1]),kind:child?'child':'proposed'};seg.labels.push(child?'E03':'E07',/^surely/i.test(text)?'K10':'C17');
  text=cap(afterThought(own[2]).replace(/\s+(?:this time|for once|instead|this year)\b.*$/i,'').replace(/\s+but\s+.*$/i,'').trim());
 }
 // Waits on something said first: "once Jake's cast comes off book physio", "if it rains Saturday cancel the bbq".
 const lead=LEAD_CONDITION.exec(text);
 if(lead&&!seg.condition){const then=clean(lead[2].replace(/^(?:then\s+)?(?:go ahead and|just)\s+/i,'').replace(/^(?:i\s+|we\s+)?(?:need|needs|have|has)\s+to\s+/i,''));
  // "once the new pram arrives, put it together": "it" is the thing being waited for, so the job says so.
  const thing=/^((?:the|my|our|her|his|a|an)\s+(?:[\w’'-]+\s+){0,3}?[\w’'-]+)\s+(?:arrives?|comes?(?:\s+(?:back|in|through))?|is (?:here|ready|back|in|delivered)|gets? (?:here|delivered|back)|lands?|turns? up)\b/i.exec(clean(lead[1]))?.[1];
  const named=thing?then.replace(/\b(it|them)\b/i,thing.replace(/^(?:a|an)\s+/i,'the ')):then;
  // "if the electrician's quote comes back under 2k, book him": him is whoever sent the quote.
  const who=/\b(?:the|our|my)\s+([a-z]+?)(?:['’]s)?\s+(?:quote|invoice|estimate|price)\b/i.exec(lead[1])?.[1];
  const named2=who?named.replace(/\b(?:him|her)\b/i,`the ${who}`):named;
  if(ACTION_RE.test(then)||/^install\b/i.test(then)){seg.condition=clean(lead[1]);seg.labels.push('D15','I11','S12');text=cap(named2);}}
 // "report cards come out next week, need to book a meeting after": the job waits for the thing said first.
 const afterTail=seg.condition?null:/^(.+?)\s*,\s*(?:and\s+|then\s+)?(?:i\s+|we\s+)?(?:need|needs|have|has|will need|['’]ll need)\s+to\s+(.+?)\s+(?:after(?:wards)?|after that)$/i.exec(text);
 if(afterTail&&ACTION_RE.test(afterTail[2])&&!ACTION_RE.test(afterTail[1].replace(/\bgets?\s+(?:delivered|sent|back|here|done|fixed|approved|paid)\b/gi,''))){seg.condition=clean(afterTail[1].replace(/\s+(?:i think|maybe|probably)$/i,''));seg.labels.push('D15','I11','S12');text=cap(clean(afterTail[2]));}
 // Waits on something: "order shoes when the refund comes through".
 const cond=seg.condition?null:CONDITION.exec(text);
 if(cond&&cond[1].split(/\s+/).length>=1&&ACTION_RE.test(cond[1])){
  seg.condition=clean(`${cond[2]} ${cond[3]}${cond[4]||''}`);seg.labels.push('D15','I11','S12');text=clean(cond[1]);
 }else{const until=UNTIL.exec(text);if(until&&ACTION_RE.test(until[1])){seg.notes.push(`Not until ${clean(until[2])}`);seg.labels.push('D25');}}
 // A date she wasn't sure of: kept, marked unconfirmed, the hedge taken out of the title.
 const datey=/\b(?:mon|tue|wed|thu|fri|sat|sun)\w*\b|\b\d{1,2}(?:st|nd|rd|th)\b|\bend of (?:the )?(?:month|week|term)\b|\bnext (?:week|month)\b/i;
 if(!UNCERTAIN_DATE.test(text)&&datey.test(text)&&/\bcan['’]?t remember\b|\bnot sure\b|\bor maybe\b|\?|\b(?:i\s+)?(?:think|reckon)\b|\bmaybe\b/i.test(text)){seg.uncertainDate=true;seg.labels.push('D29','S03');text=text.replace(/[,.]?\s*(?:can['’]?t remember|not sure)[,.]?/i,'').replace(/\?/g,'').replace(/^(?:i\s+)?(?:think|reckon)\s+/i,'').replace(/\s+maybe\b/i,'');}
 else if(UNCERTAIN_DATE.test(text)){seg.uncertainDate=true;seg.labels.push('D29','S03');text=text.replace(/\b(?:i\s+)?(?:think|thought|reckon)(?:\s+it(?:['’]s| is))?\s+(?=due|on|by|before)/i,'').replace(/\b(?:probably|maybe)\s+(?=due|on|by)/i,'').replace(/,?\s*\b(?:i think|i reckon|maybe|probably)\b\s*$/i,'');}
 else if(TENTATIVE.test(text)){seg.tentative=true;seg.labels.push('B43','S03');}
 if(/\b(?:don['’]?t|do not|not)\s+(?:book\s+|on\s+)?(?:a\s+)?(mon|tue|wed|thu|fri|sat|sun)\w*/i.test(text)){const d=/\b(?:don['’]?t|do not|not)\s+(?:book\s+|on\s+)?(?:a\s+)?((?:mon|tue|wed|thu|fri|sat|sun)\w*)/i.exec(text)!;seg.notes.push(`Not ${cap(d[1].toLowerCase())}`);seg.labels.push('B42','S13');text=text.replace(/\s*(?:,|and)?\s*\b(?:don['’]?t|do not|not)\s+(?:book\s+|on\s+)?(?:a\s+)?(?:mon|tue|wed|thu|fri|sat|sun)\w*/i,'');}
 const after=/\bafter\s+(\d{1,2}(?:[:.]\d{2})?)\s*(am|pm)?\b/i.exec(text);
 if(after&&!/\bafter school\b/i.test(text)){seg.notes.push(`After ${after[1]}${after[2]||(+after[1]<8?'pm':'')}`);seg.labels.push('D06');}
 // "under 12s", "under 10 years" and "max 4 kids" are an age group or a count, not money: without a "$" those aren't a budget.
 const budget=/\b(?:under|less than|no more than|nothing over|max(?:imum)?|budget(?: of)?)\s+(?:\$(\d+)|(\d+)(?![\d.]|['’]?s\b|\s*(?:years?|yrs?|yo|y\/o|months?|kids|children|people|players|teams?|minutes?|mins?|hours?|hrs?|kg|km|cm)\b))/i.exec(text);if(budget){seg.notes.push(`Budget: under $${budget[1]||budget[2]}`);seg.labels.push('B42','S13');}
 // Intent and cognitive-operation labels for what's left (for evaluation and later learning; never shown).
 seg.labels.push(...intentOf(text),...timeOf(text));
 if(opts.via==='voice')seg.labels.push('A29');
 seg.text=clean(text)||s;
 return seg;
}
function formOf(s:string):string{
 if(URL.test(s))return 'A21';if(EMOJI_ONLY.test(s))return 'A25';if(/\p{Extended_Pictographic}/u.test(s))return 'A26';if(/#\w+/.test(s))return 'A27';
 const w=s.split(/\s+/).length;if(w===1)return /^[A-Z]/.test(s)?'A02':ACTION_RE.test(s)?'A04':'A01';
 if(/,/.test(s)&&s.split(',').every(p=>p.trim().split(/\s+/).length<=3))return 'A09';
 if(w<=3)return ACTION_RE.test(s.split(/\s+/)[0])?'A05':'A03';
 return /\b(?:i|we|is|are|need|needs|has|have)\b/i.test(s)?'A06':'A08';
}
function intentOf(t:string):string[]{
 const out:string[]=[];
 if(/^(?:remember|remind me|don['’]?t forget)/i.test(t))out.push('B02','C01');
 else if(/^(?:(?:hi |hey )?bear[,:]?\s+)?(?:can|could|would|will)\s+you\b/i.test(t))out.push('B04','E06');
 else if(/^(?:find|look for|research|compare|get quotes)/i.test(t))out.push('B03','C06');
 else if(/^(?:move|change|reschedule|rebook|push)\b/i.test(t))out.push('B13','C25');
 else if(/^(?:someone|somebody) should\b/i.test(t))out.push('B05','E05');
 else if(/\b(?:told|promised)\s+\w+\s+(?:i['’]?d|i would|we['’]?d)\b/i.test(t))out.push('B07','C01');
 else if(/\b(?:have to|has to|must|need to)\b/i.test(t))out.push('B06');
 else if(/\bneeds?\b/i.test(t))out.push('B28','C04');
 else if(ACTION_RE.test(t.split(/\s+/)[0]||''))out.push('B01');
 else out.push('B28');
 if(/\b(?:find|research|compare|choose|pick|quotes?|options)\b/i.test(t))out.push('C07');
 if(/^(?:call|ring|phone|text|email|message|tell|ask)\b/i.test(t))out.push('C15');
 return out;
}
function timeOf(t:string):string[]{
 const o:string[]=[];
 if(/\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b/i.test(t))o.push(/\bby\b/i.test(t)?'D01':'D05');
 else if(/\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\b/i.test(t))o.push('D02');
 if(/\bwithin\s+\w+\s+(?:days?|weeks?)|\bin\s+\w+\s+(?:days?|weeks?)\b/i.test(t))o.push('D03');
 if(/\bthis weekend|on the weekend\b/i.test(t))o.push('D07');
 if(/\b(?:now|right now|straight away)\b/i.test(t))o.push('D08');
 if(/\basap\b/i.test(t))o.push('D09');
 if(/\b(?:when i get a chance|whenever|some ?time|no rush)\b/i.test(t))o.push('D10');
 if(/\b(?:when i(?:['’]m| am) at|at the shops|when i(?:['’]m| am) (?:in|near))\b/i.test(t))o.push('D13');
 if(/\bnext time i see\b/i.test(t))o.push('D14');
 if(/\bevery (?:day|week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|month|fortnight)\b/i.test(t))o.push('D20');
 if(/\bonce a (?:week|month|fortnight)\b/i.test(t))o.push('D21');
 if(/\bbefore (?:winter|summer|autumn|spring)\b/i.test(t))o.push('D23');
 if(/\bbefore (?:term|school|the holidays|christmas|easter)\b/i.test(t))o.push('D24');
 if(/\bshould have\b.*\byesterday\b|\boverdue\b/i.test(t))o.push('D26');
 if(!o.length&&!/\b(?:today|tomorrow|tonight|mon|tue|wed|thu|fri|sat|sun|week|month|by|before|due)\b/i.test(t))o.push('D30');
 return o;
}

// Context lines ("Mia has swimming", "I'm not doing it again") belong to the thought before them.
function attachContext(segs:Seg[]):Seg[]{
 const out:Seg[]=[];
 for(const s of segs){
  const prev=out[out.length-1];
  if(prev&&prev.mode==='task'&&(FACT_CONTEXT.test(s.source)||PRONOUN_ONLY.test(s.source))&&!ACTION_RE.test(s.source.replace(/^\S+\s+\S+/,'').replace(/\bdoing\b/,''))){
   if(NOT_AGAIN.test(s.source)&&prev.owner){prev.owner={...prev.owner,kind:prev.owner.kind==='child'?'child':'transfer'};prev.labels.push('E15');}
   else{prev.notes.push(`Context: ${s.source}`);prev.labels.push('S10');}
   continue;
  }
  out.push(s);
 }
 return out;
}

// "Lily has swimming every Wednesday. I usually do both trips. Ask Bron to cover this Wednesday.": said on one line, it is
// one job that repeats and someone asked to take this one. It stays her weekly job, for Lily, with Bron proposed for this
// occurrence only; what she said in between is kept with it. Nothing is sent, and the weeks after stay hers. Anything else
// in the line (another job, a date that isn't this one) leaves the line as it always was.
const COVER=/^(?:(?:please|so|and|can you|could you)\s+)*(?:ask|get|have)\s+([A-Za-z][a-z]+)\s+(?:to|too)\s+(?:cover|do|take|handle|look after)(?:\s+(?:it|this|that|them|her|him))?(?:\s+for\s+me)?(?:\s+(?:on\s+)?this\s+(?:(sun|mon|tue|wed|thu|fri|sat)[a-z]*|week|time|one))?\s*[.!]*$/i;
const USUAL=/^(?:i|we)\s+(?:usually|normally|always|often|generally)\b/i;
function foldCover(line:string,opts:{children?:string[];partner?:string|null;via?:'text'|'voice'}):Seg|null{
 const parts=line.split(/(?<=[.!?])\s+(?=[A-Z])/).map(x=>x.trim()).filter(Boolean);
 if(parts.length<2)return null;
 const c=COVER.exec(parts[parts.length-1]);if(!c)return null;
 const who=capName(c[1]);const known=[opts.partner||'',...(opts.children||[])].some(k=>k&&k.toLowerCase()===who.toLowerCase());
 if((!/^[A-Z]/.test(c[1])&&!known)||NOT_A_NAME.test(who)||/^(?:it|this|that|them|him|her|she|he|they|you|we|me|us|everyone|someone|somebody|kids|the)$/i.test(c[1]))return null;
 const before=parts.slice(0,-1).map(x=>x.replace(/[.!]+$/,''));
 const repeats=before.filter(x=>rhythmIn(x));if(repeats.length!==1)return null;
 const r=rhythmIn(repeats[0])!;
 if(c[2]&&r.weekday!==null&&['sun','mon','tue','wed','thu','fri','sat'].indexOf(c[2].toLowerCase())!==r.weekday)return null;
 const others=before.filter(x=>x!==repeats[0]);
 if(others.some(x=>!USUAL.test(x)&&!FACT_CONTEXT.test(x)))return null;
 // "Lily has swimming every Wednesday" → "Lily’s swimming every Wednesday" (the repeat words come off the title later).
 const has=/^([A-Z][a-z]+)\s+(?:has|have)\s+(.+)$/.exec(repeats[0]);
 const seg=readSegment(has?`${has[1]}’s ${has[2]}`:repeats[0],opts);if(seg.mode!=='task'||seg.owner||seg.condition)return null;
 const child=(opts.children||[]).some(k=>k.toLowerCase()===who.toLowerCase());
 seg.source=line;seg.owner={who,kind:child?'child':'proposed',scope:'once'};seg.labels.push(child?'E03':'E07','C17','S10');
 for(const o of others)seg.notes.push(`Context: ${o}.`);
 const subject=has?.[1]||/^([A-Z][a-z]+)['’]s\b/.exec(repeats[0])?.[1]||null;
 seg.person=subject?(opts.children||[]).find(k=>k.toLowerCase()===subject.toLowerCase())||null:null;
 return seg;
}

export function understand(input:string,opts:{children?:string[];partner?:string|null;via?:'text'|'voice'}={}):Understanding{
 const original=input;
 const n=normalise(input);
 const entryLabels:string[]=[];
 if(opts.via==='voice')entryLabels.push('A29');
 if(input.includes('\n'))entryLabels.push(/^\s*(?:\d+[.)]|[-•*])\s/m.test(input)?'A11':'A10');
 if(n.changes.some(c=>c.kind==='segmented'))entryLabels.push('A16','G24');
 for(const c of n.changes)entryLabels.push(({shorthand:'G13',spelling:'G01',filler:'G32',repeat:'G28',self_correction:'G33',retraction:'G25',segmented:'G26',reordered:'G21'} as const)[c.kind]);
 if(/\b(?:subject:|from:|dear (?:parents|families)|kind regards|regards,)/i.test(input))entryLabels.push('A20');
 // A pasted email or notice is read as it always was (school notices, bills): only guards and sensitive lines apply.
 const pasted=entryLabels.includes('A20')||input.length>600;
 const lines=pasted?[n.text]:n.text.split('\n').map(l=>l.trim()).filter(Boolean);
 let segs:Seg[]=lines.flatMap((l):Seg[]=>{const f=pasted?null:foldCover(l,opts);return f?[f]:(pasted?[l]:splitFeeling(l)).map(x=>readSegment(x,opts));});
 // One line of venting the normaliser split in two ("I should sleep more but here | I am scrolling"): read as the one line it was,
 // but only when nothing in it is something to do.
 const whole=n.text.replace(/\n/g,' ');
 // What follows a secret on its line ("door code is 4471 in case the kids get locked out") is about the secret, not a job.
 {const m=!pasted?CREDENTIAL.exec(whole):null;if(m&&segs.some(x=>x.mode==='sensitive')){const tail=whole.slice(m.index).toLowerCase();
  segs=segs.filter(x=>x.mode==='sensitive'||!tail.includes(x.source.toLowerCase().replace(/[.!?]+$/,'')));}}
 if(!pasted&&!input.includes('\n')&&segs.length>1&&VENT_IDIOM.test(whole)&&!ACTION_RE.test(whole)&&!NEEDS_STRICT.test(whole))segs=[readSegment(whole,opts)];
 // A pasted document: instructions inside it never run, and anything that looks like a password stays out; the rest is read
 // by the usual pipeline (which handles notices) unchanged.
 if(pasted){
  const safe=n.text.split('\n').filter(l=>!INJECTION.test(l)&&!CREDENTIAL.test(l)).join('\n');
  const removed=safe!==n.text;
  segs=[{...blank(safe,safe.trim()?'task':'drop',['A20',...(removed?['G46']:[])]),text:safe}];
 }else segs=attachContext(segs);
 // Everything after a password/login word on that line goes (a login is often "email / password").
 const redacted=CREDENTIAL.test(input)?input.split('\n').map(l=>{const m=CREDENTIAL.exec(l);return m?`${l.slice(0,m.index)}[removed]`:l;}).join('\n'):null;
 return {schema:'lbuit-1',original,normalised:n.text,changes:n.changes,segments:segs,labels:[...new Set(entryLabels)],redacted};
}
