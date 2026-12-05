// Places she goes (a supermarket, a shopping centre, a parcel counter), kept apart from the lists and tasks linked to them, so
// one "Woolies Marrickville" serves her grocery list and a parcel waiting there. Pure data and helpers; no storage, no device.
//
// Privacy: a place holds only what she chose (name, the point and radius she confirmed, an optional address). Where she has been
// is never stored here: visit records live on her phone only (see visit.ts), and only for as long as a visit needs them.

export const PLACE_KINDS=['supermarket','shopping_centre','collection_point','post_office','pharmacy','hardware','petrol','other'] as const;
export type PlaceKind=typeof PLACE_KINDS[number];
export interface Place{id:string;name:string;kind:PlaceKind;lat:number;lng:number;radiusM:number;address:string|null;
 // How she found it: picked on Apple Maps search/map, or typed in. Hours are only ever shown as "not checked" unless she set them.
 source:'apple_maps'|'manual';travelMinutes:number|null;hours:{text:string;by:'user'}|null;createdAt:string;updatedAt:string}
// A list or task she asked to be reminded about at a place. Turning one off keeps the place; removing it removes only the link.
export interface PlaceLink{id:string;placeId:string;listId:string|null;taskId:string|null;enabled:boolean;createdAt:string}
// "Useful here" / "Wrong time or place" from Lighten Load. A "wrong" verdict is narrow and short-lived: that task at that place,
// until `until` (default 12 hours). Nothing permanent is inferred from one dismissal.
export interface PlaceFeedback{placeId:string|null;taskId:string|null;verdict:'useful'|'wrong';at:string;until:string|null}
export interface PlaceBook{v:1;places:Place[];links:PlaceLink[];
 // Places where she chose "Turn off for this place" (all prompts there stop; the place and its links stay so she can turn it back on).
 off:string[];
 // Minutes before the same place can prompt again (boundary jitter, popping back for something forgotten). Default 3 hours.
 cooldownMin:number;feedback:PlaceFeedback[];
 // Home: the spot she said is home ("Are you at home right now?" → Yes, or Settings → Places). Kept in her Load Bear only.
 home?:Home|null}
export interface Home{lat:number;lng:number;radiusM:number;setAt:string}

export const DEFAULT_COOLDOWN_MIN=180;
// Apple recommends regions of roughly 100–400 m for timely events; smaller ones are unreliable, bigger ones fire far away.
export const MIN_RADIUS_M=100,MAX_RADIUS_M=400,DEFAULT_RADIUS_M=150;
export const emptyBook=():PlaceBook=>({v:1,places:[],links:[],off:[],cooldownMin:DEFAULT_COOLDOWN_MIN,feedback:[]});
export const clampRadius=(r:number|null|undefined)=>Math.round(Math.min(MAX_RADIUS_M,Math.max(MIN_RADIUS_M,r||DEFAULT_RADIUS_M)));

// Great-circle distance in metres.
export function distanceM(a:{lat:number;lng:number},b:{lat:number;lng:number}){
 const R=6371000,toR=(d:number)=>d*Math.PI/180;const dLat=toR(b.lat-a.lat),dLng=toR(b.lng-a.lng);
 const h=Math.sin(dLat/2)**2+Math.cos(toR(a.lat))*Math.cos(toR(b.lat))*Math.sin(dLng/2)**2;return 2*R*Math.asin(Math.sqrt(h));
}

// What kind of place a list or task needs, from its own words. Used to word the action ("Remind me at my shops") and to match
// "What can I do here?". Returns null when a place would not help (most tasks).
export type ErrandKind='groceries'|'collection'|'post'|'pharmacy'|'hardware'|'fuel'|'shopping';
const ERRAND:[ErrandKind,RegExp][]=[
 ['collection',/\b(parcel|package|click (?:and|&) collect|collect(?:ion)?\b|pick ?up (?:the |my |a )?(?:order|parcel|package|delivery)|parcel locker|held for (?:you|collection))\b/i],
 ['post',/\b(post office|post (?:the|a|this)|send (?:the|a) (?:parcel|letter|package)|stamps?|registered mail|return (?:the|a) (?:parcel|package))\b/i],
 ['pharmacy',/\b(prescription|script|chemist|pharmacy|pharmacist|medication|medicine|panadol|nurofen|sunscreen|vitamins?)\b/i],
 ['hardware',/\b(bunnings|hardware|screws?|light ?bulbs?|batter(?:y|ies)|paint|tap washer|garden(?:ing)? supplies|potting mix)\b/i],
 ['fuel',/\b(fuel|petrol|diesel|fill (?:up|the car)|top up the tank|servo)\b/i],
 ['groceries',/\b(grocer(?:y|ies)|supermarket|woolies|woolworths|coles|aldi|iga|harris farm|milk|bread|eggs|butter|cheese|yoghurt|yogurt|fruit|veg(?:etables|gies)?|bananas?|apples?|nappies|toilet paper|loo paper|dishwashing|laundry powder|cereal|pasta|rice|chicken|mince|snacks?|lunchbox)\b/i],
 ['shopping',/\b(buy|pick up|get|grab|return|exchange|kmart|target|big w|officeworks|shopping centre|the shops)\b/i],
];
export function errandKindOf(text:string):ErrandKind|null{for(const [k,re] of ERRAND)if(re.test(text))return k;return null;}
// Which place kinds can serve an errand. A supermarket serves groceries and (often) a parcel locker or pharmacy counter, so a
// shopping centre serves almost anything except fuel. Petrol stations serve fuel only: being near one never suggests anything else.
export const SERVES:Record<PlaceKind,ErrandKind[]>={
 supermarket:['groceries','shopping'],shopping_centre:['groceries','collection','post','pharmacy','hardware','shopping'],
 collection_point:['collection','post'],post_office:['post','collection'],pharmacy:['pharmacy'],hardware:['hardware','shopping'],
 petrol:['fuel'],other:['shopping','collection'],
};
// The wording of the action on a list or task, by what it holds.
export function remindLabel(kind:ErrandKind|null){
 switch(kind){
  case 'groceries':return 'Remind me at my shops';
  case 'collection':return 'Remind me where I collect it';
  case 'post':return 'Remind me at the post office';
  case 'pharmacy':return 'Remind me at the chemist';
  case 'hardware':return 'Remind me at the hardware store';
  case 'fuel':return null;   // fuel is offered in "What can I do here?", never as a standing location alert
  case 'shopping':return 'Remind me when I’m there';
  default:return null;
 }
}
// A sensible kind for a place picked from Apple Maps (its point-of-interest category) or named by her.
export function kindFromCategory(category:string|null,name:string):PlaceKind{
 const c=(category||'').toLowerCase(),n=name.toLowerCase();
 // Apple's category first (a "Shell Coles Express" is a petrol station, whatever its name says), then the name.
 if(/gasstation|evcharger/.test(c))return 'petrol';
 if(/foodmarket|grocery|supermarket/.test(c))return 'supermarket';
 if(/pharmacy/.test(c))return 'pharmacy';
 if(/postoffice/.test(c))return 'post_office';
 if(/hardware|homegoods/.test(c))return 'hardware';
 if(/\b(shell|bp|ampol|caltex|7-eleven|united petrol|metro petroleum|servo|coles express)\b/.test(n))return 'petrol';
 if(/woolworths|woolies|\bcoles\b|aldi|\biga\b|supermarket|harris farm|foodworks/.test(n))return 'supermarket';
 if(/chemist|pharmacy|priceline/.test(n))return 'pharmacy';
 if(/post office|auspost|australia post|parcel locker/.test(n))return 'post_office';
 if(/bunnings|mitre 10|hardware/.test(n))return 'hardware';
 if(/store|mall/.test(c)||/westfield|shopping cent(?:re|er)|plaza|square|marketplace|village|metro\b/.test(n))return 'shopping_centre';
 if(/collect|locker|parcel point/.test(n))return 'collection_point';
 return 'other';
}
