// Some things on her list are really several things: "Grocery shopping" is a list of what to buy, "Plan the week's meals" is a
// few dinners and a shopping list, "Clean the house" is rooms. Bear spots those and asks her what's involved, with a few
// suggestions she can tap. It never fills the list in for her: what she adds becomes a checklist she ticks off.
// Pure rules (no AI), so it works with AI off and is the same every time.
export interface PartsAsk{
 /** "items" for things to get, "steps" for parts of a job. */
 noun:'items'|'steps';
 /** The question on the task page. */
 ask:string;
 /** The short prompt on her list. */
 short:string;
 /** One line under the question. */
 hint:string;
 /** A few common parts she can tap to add. Never added for her. */
 suggest:string[];
 placeholder:string;
}
type Rule={re:RegExp;not?:RegExp;parts:PartsAsk};
const items=(ask:string,suggest:string[],placeholder:string,hint='Add what you need. Tick each one off as you go.'):PartsAsk=>({noun:'items',ask,short:'Add what you need',hint,suggest,placeholder});
const steps=(ask:string,suggest:string[],placeholder:string,hint='Break it into parts. Tick each one off as you go.'):PartsAsk=>({noun:'steps',ask,short:'Break it down',hint,suggest,placeholder});
// Most specific first.
const RULES:Rule[]=[
 {re:/\b(?:meal ?plan\w*|plan (?:the |this |next )?(?:week(?:’|')?s |weekly )?(?:meals|dinners|menu)|(?:week(?:’|')?s|weekly) (?:meals|dinners|menu)|meal prep|batch cook\w*|dinners? for the week|lunch(?:es|box(?:es)?) for the week)\b/i,
  parts:steps('Which meals this week?',['Monday dinner','Tuesday dinner','Wednesday dinner','Thursday dinner','Friday dinner','Weekend meals','School lunches','Check the fridge and pantry','Write the shopping list'],'e.g. Tacos on Tuesday','Add the meals or days to sort. Tick each one off as you go.')},
 {re:/\b(?:grocer(?:y|ies)|grocery shop\w*|food shop\w*|supermarket|weekly shop|big shop|the shopping|do the shop\w*|shopping list|restock the basics|stock up|coles|woolies|woolworths|aldi|iga)\b/i,not:/\b(?:shoes|uniform|present|gift|online order)\b/i,
  parts:items('What do you need?',['Milk','Bread','Eggs','Fruit','Vegetables','Meat','Toilet paper','Coffee','Snacks','Cleaning stuff'],'e.g. 2 L milk, bananas')},
 {re:/\b(?:back to school|school (?:supplies|stuff|list|year)|stationery|book ?list|school shopping)\b/i,
  parts:items('What’s on the school list?',['Uniform','School shoes','Hat','Books','Stationery','Lunchbox','Drink bottle','Name labels','Backpack'],'e.g. 2 glue sticks')},
 {re:/\b(?:pack(?:ing)?(?: for| the| list)?|camping gear|get ready for (?:the )?(?:trip|holiday|camping))\b/i,not:/\b(?:lunch(?:es|box)?|unpack|package|parcel)\b/i,
  parts:items('What needs packing?',['Clothes','Toiletries','Chargers','Medications','Documents','Snacks','Swimmers','Kids’ things'],'e.g. Phone charger')},
 {re:/\b(?:birthday party|party|celebration|baby shower|hens|bucks|bbq|barbecue|get-?together|host(?:ing)?)\b/i,not:/\b(?:rsvp|invit(?:e|ation) to|go(?:ing)? to|attend)\b/i,
  parts:steps('What needs sorting for it?',['Guest list','Invitations','Venue','Food','Cake','Drinks','Decorations','Party bags'],'e.g. Book the hall')},
 {re:/\b(?:christmas|xmas)\b/i,not:/\b(?:present|gift)s? for [A-Z]/,
  parts:steps('What’s involved this Christmas?',['Presents','Christmas food','Cards','Decorations','Who’s hosting','Wrap presents'],'e.g. Order the ham')},
 {re:/\b(?:plan (?:the |our |a )?(?:[a-z]+ )?(?:holiday|trip|getaway)|holiday plan\w*|trip to|book (?:the |our )?holiday)\b/i,
  parts:steps('What needs booking or sorting?',['Flights','Accommodation','Car hire','Pet care','Travel insurance','Packing','Passports'],'e.g. Book the dog sitter')},
 {re:/\b(?:move house|moving (?:house|out|in)|the move|relocat\w*)\b/i,
  parts:steps('What’s involved in the move?',['Removalists','Boxes','Change of address','Electricity and internet','End-of-lease clean','School and doctor'],'e.g. Get boxes')},
 {re:/\b(?:clean (?:the |our )?(?:house|home|place|flat|unit|apartment)|spring clean\w*|deep clean\w*|house ?work|tidy (?:the |our )?(?:house|home|place)|clean up before|clean before)\b/i,
  parts:steps('Which rooms or jobs?',['Kitchen','Bathroom','Toilet','Bedrooms','Lounge','Floors','Laundry','Bins'],'e.g. Wipe the fridge')},
 {re:/\b(?:declutter\w*|clear out|sort out (?:the )?(?:garage|shed|wardrobe|cupboards?|kids(?:’|')? rooms?|house)|organi[sz]e (?:the )?(?:garage|shed|wardrobe|pantry|cupboards?|house))\b/i,
  parts:steps('Which spaces?',['Wardrobe','Drawers','Kitchen cupboards','Pantry','Garage','Kids’ toys','Donate pile'],'e.g. Linen cupboard')},
 {re:/\b(?:renovat\w*|reno|build(?:ing)? (?:a |the )?(?:deck|extension|fence|pergola)|redo the (?:kitchen|bathroom))\b/i,
  parts:steps('What are the parts?',['Get quotes','Set a budget','Choose the design','Book the trades','Council approval'],'e.g. Get three quotes')},
 {re:/\b(?:tax return|do (?:my |the |our )?tax(?:es)?|eofy|end of (?:financial )?year)\b/i,
  parts:steps('What do you need for it?',['Income statements','Receipts','Work deductions','Private health statement','Bank interest','Lodge it'],'e.g. Find the donation receipts')},
 {re:/\b(?:wedding|funeral|wake|memorial)\b/i,not:/\b(?:go(?:ing)? to|attend|rsvp)\b/i,
  parts:steps('What needs sorting?',['Guest list','Venue','Food','Flowers','Invitations','Music','Order of service'],'e.g. Book the florist')},
 {re:/\b(?:marking|mark (?:the|my) [a-z0-9 ]*(?:essays|exams|assignments|papers|reports))\b/i,
  parts:steps('How will you split the marking?',['First batch','Second batch','Third batch','Moderation','Upload grades'],'e.g. Tutorial group 2')},
 // Her own bigger pieces of work. Submitting, reviewing, checking or sending one is a single job.
 {re:/\b(?:grant (?:application|proposal)|ethics (?:application|submission)|manuscript|thesis|journal article|paper(?! towels?| plates?)|report|presentation|lecture(?:s| slides)?|slides|conference abstract|abstract|proposal|tender|course (?:content|materials)|assessment)\b/i,not:/^(?:submit|review|check|upload|send|email|read|print|lodge|file)\b|\b(?:toilet paper|wrapping paper|baking paper|newspaper|school report|report card|report (?:it|a fault|the|to))\b/i,
  parts:steps('What are the parts?',['Outline','First draft','Figures and tables','References','Get feedback','Final check','Submit'],'e.g. Write the methods section')},
];
// A broad verb with nothing specific to go on: still worth asking what's involved, with no guesses.
const BROAD=/\b(?:organi[sz]e|plan|prepare|prep|sort out|get ready for|arrange|set up|coordinate|overhaul|work out)\b/i;
const NOT_BROAD=/\b(?:rsvp|call|ring|phone|email|text|reply|book (?:a|an|the|my) (?:appointment|dentist|doctor|gp)|pay|renew|sign)\b/i;

/** What Bear asks to break a broad thing down, or null when it's one clear job. */
export function partsFor(title:string,kind?:string|null):PartsAsk|null{
 const t=title.trim();if(!t)return null;
 // A habit or goal grows at her pace and gifts have their own shortlist. A bill, booking, call or form is only asked about
 // when it's one of the known broad things (a tax return).
 if(kind&&['aspiration','gifts'].includes(kind))return null;
 for(const r of RULES)if(r.re.test(t)&&!(r.not&&r.not.test(t)))return r.parts;
 if(kind&&['bill','appointment','call','form','followup'].includes(kind))return null;
 if(BROAD.test(t)&&!NOT_BROAD.test(t)&&t.split(/\s+/).length<=8)return steps('What’s involved?',[],'e.g. The first thing to do');
 return null;
}
/** Whether to ask her now: a broad thing with nothing added yet, and she hasn't said it's one job. */
export function partsToAsk(t:{title:string;items?:unknown[]|null;oneJob?:boolean|null},kind?:string|null):PartsAsk|null{
 if(t.oneJob||(t.items&&t.items.length))return null;
 return partsFor(t.title,kind);
}
