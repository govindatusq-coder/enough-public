// Shopping, sorted by kind, so it isn't all thrown in with the groceries: a present for someone (Gift ideas, under that
// person), something to wait for a sale on (Wait for a sale), and other things to buy (Things to buy). Groceries keep their
// own list (router.ts). Pure rules, no AI: each decision can be tested. Nothing is bought or looked up.

export type ShopKind='gift'|'sale'|'buy';
export interface ShopFamily{kind:ShopKind;title:string;icon:string;listRe:RegExp}
export const SHOP_FAMILIES:Record<ShopKind,ShopFamily>={
 gift:{kind:'gift',title:'Gift ideas',icon:'🎁',listRe:/^(?:gift ideas|gifts|presents|gift list|present ideas)$/i},
 sale:{kind:'sale',title:'Wait for a sale',icon:'🏷️',listRe:/\b(?:sales?|wish ?list|black friday|cyber monday|boxing day)\b/i},
 buy:{kind:'buy',title:'Things to buy',icon:'🛍️',listRe:/^(?:things to buy|to buy|buy list|shopping list|stuff to buy|to get)$/i},
};

const GIFT=/\b(?:gifts?|presents?|pressies?|gift cards?|gift vouchers?|stocking fillers?|secret santa|kris kringle)\b/i;
const SALE=/\b(?:(?:goes|go|is|are|comes?|when it'?s|when they'?re)\s+on\s+sale|on sale|in the sales?|(?:next|a|the)\s+sale|half price|price drops?|(?:gets?|is)\s+cheaper|discount(?:ed)?|clearance|black friday|cyber monday|boxing day sales?|eofy sales?|end of (?:financial )?year sales?|mid[- ]season sales?|wait (?:for|till|until)\b.*\bsale)\b/i;
// Buying words at the start: "buy", "order", "get", "pick up", "need a new…", with "I need to" and the like in front.
const BUY=/^(?:(?:i|we)\s+(?:also\s+)?)?(?:(?:need|have|got|must|should|want)\s+to\s+|must\s+|gotta\s+|remember\s+to\s+|don[’']?t forget to\s+)?(?:buy|order|purchase|get|grab|pick\s+up)\s+(.+)$/i;
const NEED=/^(?:(?:i|we)\s+)?(?:need|want)\s+(?:a\s+|an\s+|some\s+|new\s+|more\s+)(.+)$/i;
// Not shopping: getting a service, a person, a result or a thing done ("get the car serviced", "pick up the kids",
// "get a quote", "order the school photos form"…). These stay ordinary jobs.
const NOT_GOODS=/\b(?:appointments?|quotes?|rego|registration|licen[cs]e|passport|prescriptions?|scripts?|parcels?|packages?|deliver(?:y|ies)|results?|haircut|hair cut|babysitter|sitter|plumber|electrician|tradie|builder|cleaner|someone|somebody|kids|children|child|the boys|the girls|from (?:school|daycare|childcare|the station|the airport|work)|back to|back from|ready|done|sorted|fixed|serviced|cleaned|repaired|checked|vaccinated|signed|approved|tickets? to|flights?|a table|booking|reservation|form|forms|permission|tax|refund|loan|insurance|a job|leave|time off|some sleep|sleep|rest|fit|better|organised|organized|started|going|home|there|in touch|him|her|them|it|dinner|lunch|breakfast|brunch|takeaway|take-away|pizza|uber eats|petrol|fuel|gas|dry cleaning|laundry|washing|mail|post|bins?|money|cash|shots?|jabs?|vaccines?|flu shot|blood tests?|tests?|x-rays?|scans?|referral|certificate|keys?|car|the car|a lift|lift|ride|uber|taxi|a coffee|coffee with|drinks with|lunch with|tested|immuni[sz]ations?|check-?ups?|eyes|teeth|hearing|done|a job done)\b/i;
const MONEY_JOB=/\b(?:pay|paid|bill|invoice|fees?)\b/i;

// What kind of shopping this is, if it is shopping at all. Groceries are left to the grocery rules.
export function shopKind(text:string):ShopKind|null{
 const t=text.trim().replace(/[.!]+$/,'');if(!t||t.split(/\s+/).length>16||MONEY_JOB.test(t))return null;
 if(/\bideas?\b/i.test(t))return null;   // "gift ideas for Peter" is the ideas list (router.ts), not a purchase
 const buying=BUY.exec(t)||NEED.exec(t);
 if(SALE.test(t)&&(buying||/\b(?:wait|watch|keep an eye|look out)\b/i.test(t)))return 'sale';
 if(GIFT.test(t)&&!/\b(?:wrap|send|post|give|thank(?:-| )?you|return)\b/i.test(t.split(/\s+/)[0]||''))return 'gift';
 if(!buying)return null;const what=buying[1];
 // "Get" and "grab" are buying only with a thing after them ("get Jack new shoes", "grab some batteries").
 if(/^(?:(?:i|we)\s+)?(?:\w+\s+to\s+)?(?:get|grab)\b/i.test(t)&&!/\b(?:new|a|an|some|more|another|spare|replacement)\b/i.test(what))return null;
 if(NOT_GOODS.test(what)||/\bwith\s+[A-Z]/.test(what))return null;
 // "Get Bron to…", "get on to the bank": an ask or a call, not a thing to buy.
 if(/\bto\s+\w+/i.test(what)&&!/\bto\s+(?:wear|take|bring|use|replace|fix|fit)\b/i.test(what))return null;
 if(/^(?:on|in|out|up|off|over|through|around|round|away)\b/i.test(what))return null;
 return 'buy';
}

// Who a present is for, as the Gift ideas sub-list: "for Mum" → Mum, "for my sister Kate" → Kate, "for Tom and Ali" →
// Tom and Ali, "Dad's birthday present" → Dad. Null when it doesn't say.
const KIN='mum|mom|mother|dad|father|nan|nana|nanna|grandma|grandpa|granny|pop|poppy|aunty|auntie|aunt|uncle|sister|brother|son|daughter|wife|husband|partner|hubby|boyfriend|girlfriend|fiance|fiancee|cousin|niece|nephew|teacher|boss|friend|bestie|neighbour|mother-in-law|father-in-law|sister-in-law|brother-in-law';
const NAME="[A-Z][a-z’'-]+(?:\\s+(?:and|&)\\s+[A-Z][a-z’'-]+)?";
export function giftFor(text:string):string|null{
 const t=text.trim();
 const named=new RegExp(`\\bfor\\s+(?:my\\s+|our\\s+)?(?:(?:${KIN})\\s+)?(${NAME})\\b`).exec(t);
 if(named&&!/^(?:Christmas|Xmas|Easter|Mother|Father|Valentine|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|The|A|An|Me|Him|Her|Them)\b/.test(named[1]))return named[1].replace(/\s*&\s*/,' and ');
 const kin=new RegExp(`\\bfor\\s+(?:my\\s+|our\\s+)?(${KIN})\\b`,'i').exec(t)||new RegExp(`\\b(?:my\\s+)?(${KIN})[’']s\\b`,'i').exec(t);
 if(kin)return kin[1].charAt(0).toUpperCase()+kin[1].slice(1).toLowerCase();
 const poss=new RegExp(`\\b(${NAME})[’']s\\s+(?:\\d+\\w*\\s+)?(?:birthday|bday|christmas|xmas|wedding|engagement|baby shower|anniversary|graduation|present|gift)\\b`).exec(t);
 if(poss&&!/^(?:Christmas|Xmas|Mother|Father|Valentine)\b/.test(poss[1]))return poss[1];
 return null;
}
