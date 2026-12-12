// Purchase Intelligence: the opportunity types and household purchasing domains (docs/purchase-intelligence/README.md).
// These are internal labels. They are never shown to the person. Domains and subcategories are plain data, so a new one
// is a line here (or an entry passed to withDomains), not a code change elsewhere.

export const TAXONOMY_VERSION='pie-tax-1';

// The 34 opportunity types. One responsibility can carry several.
export const opportunityTypes=['explicit_purchase','implicit_purchase','problem_resolution','enabling','replenishment','replacement',
 'repair','maintenance','preventative','renewal','subscription','delegation','outsourcing','convenience','developmental','educational',
 'event_driven','seasonal','transitional','travel','administrative','healthcare','financial','aspirational','contingent','emergency',
 'bundled','shared','hire','cost_reduction','asset_disposal','income_generating','recurring','no_purchase'] as const;
export type OpportunityType=typeof opportunityTypes[number];

export const necessities=['required','likely_required','conditional','optional','substitutable','unnecessary','unknown'] as const;
export type Necessity=typeof necessities[number];
// A "purchase requirement" in the sense the benchmark scores: something that genuinely needs acquiring, not a nice-to-have.
export const isRequirement=(n:Necessity)=>n==='required'||n==='likely_required'||n==='conditional';

// How sensitive the subject is. Sets what Bear may do further down the line (lib/bear/purchase/policy.ts).
//  standard: ordinary goods and services.
//  personal: fine to help with, but kept out of anything shared with others (gifts, clothing sizes).
//  child_sensitive: children's care, learning and support. Help with the admin; no commercial targeting.
//  health: health care. Admin help only (booking, reminders); never commercial.
//  regulated: insurance, credit, lending, legal, financial products. Factual and admin help only; never advice or commercial.
//  restricted: age-restricted or dangerous goods, prescription medicines, gambling. No commercial help, no execution.
export const privacyClasses=['standard','personal','child_sensitive','health','regulated','restricted'] as const;
export type PrivacyClass=typeof privacyClasses[number];

export interface Subcategory{key:string;label:string;privacy?:PrivacyClass;collective?:boolean}
export interface Domain{key:string;label:string;privacy:PrivacyClass;subs:Subcategory[]}

const s=(key:string,label:string,extra:Partial<Subcategory>={}):Subcategory=>({key,label,...extra});
// Collective-eligible subcategories are the standardised, low-risk ones (spec §28). Everything else is excluded from pooling.
export const DOMAINS:Domain[]=[
 {key:'food_household',label:'Food and household consumables',privacy:'standard',subs:[s('groceries','Groceries'),s('lunchbox','Lunchbox supplies',{collective:true}),
  s('meal_prep','Meal preparation'),s('prepared_meals','Prepared meals'),s('cleaning_supplies','Cleaning supplies'),s('hygiene','Personal hygiene'),
  s('staples','Household staples'),s('pet_food','Pet food and supplies')]},
 {key:'children_education',label:'Children and education',privacy:'standard',subs:[s('school_uniforms','School uniforms',{collective:true}),
  s('school_shoes','School shoes',{collective:true}),s('stationery','Stationery',{collective:true}),s('textbooks','Textbooks'),s('school_tech','School technology'),
  s('excursions','School excursions'),s('childcare','Childcare',{privacy:'child_sensitive'}),s('holiday_care','School holiday care',{privacy:'child_sensitive'}),s('holiday_activities','School holiday activities',{collective:true}),
  s('tutoring','Tutoring',{privacy:'child_sensitive'}),s('extracurricular','Extracurricular activities'),s('sport_equipment','Sporting equipment',{collective:true}),s('school_bags','School bags',{collective:true}),
  s('swimming_lessons','Swimming lessons',{collective:true}),s('music_lessons','Music lessons'),s('school_transport','School transport'),s('school_fees','School fees')]},
 {key:'home_property',label:'Home and property',privacy:'standard',subs:[s('appliance_repair','Appliance repair'),s('plumbing','Plumbing'),s('electrical','Electrical services'),
  s('cleaning','Cleaning services'),s('gardening','Gardening',{collective:true}),s('pest_control','Pest control'),s('furniture','Furniture'),s('organisation','Home organisation'),
  s('maintenance','Maintenance'),s('renovation','Renovation'),s('equipment_hire','Equipment hire'),s('appliances','Appliances'),s('safety','Home safety'),s('disposal','Selling or clearing out')]},
 {key:'transport',label:'Transport',privacy:'standard',subs:[s('fuel','Fuel'),s('vehicle_service','Vehicle servicing'),s('vehicle_repair','Repairs'),s('tyres','Tyres'),
  s('registration','Registration'),s('car_accessories','Car accessories'),s('parking','Parking'),s('public_transport','Public transport'),s('car_hire','Car hire'),s('vehicle_replacement','Vehicle replacement')]},
 {key:'events_relationships',label:'Events and relationships',privacy:'personal',subs:[s('gifts','Gifts'),s('venues','Party venues'),s('catering','Catering'),s('cake','Cake'),
  s('entertainment','Entertainment'),s('decorations','Decorations'),s('invitations','Invitations'),s('celebrations','Celebrations'),s('flowers','Flowers'),
  s('family_visits','Family visits'),s('social_events','Social events'),s('cards','Cards and wrapping'),s('party_supplies','Party supplies')]},
 {key:'health_wellbeing',label:'Health and wellbeing',privacy:'health',subs:[s('appointments','Appointment administration'),s('dental','Dental services'),
  s('allied_health','Allied health services'),s('fitness','Fitness services',{privacy:'personal'}),s('wellbeing','General wellbeing resources',{privacy:'personal'}),
  s('health_products','Permitted healthcare products'),s('medicines','Medicines',{privacy:'restricted'}),s('mental_health','Mental health',{privacy:'health'}),
  s('disability_support','Disability supports',{privacy:'health'})]},
 {key:'financial_admin',label:'Financial and administrative',privacy:'regulated',subs:[s('insurance','Insurance'),s('utilities','Utilities',{privacy:'standard'}),
  s('telecoms','Telecommunications',{privacy:'standard'}),s('accounting','Accounting'),s('legal','Legal services'),s('banking','Banking administration'),
  s('subscriptions','Subscription management',{privacy:'standard'}),s('credit','Credit and loans'),s('bills','Existing bills and fees',{privacy:'standard'})]},
 {key:'travel_leisure',label:'Travel and leisure',privacy:'personal',subs:[s('flights','Flights'),s('accommodation','Accommodation'),s('travel_transport','Transport'),
  s('activities','Activities'),s('camping','Camping equipment'),s('travel_essentials','Travel essentials'),s('travel_admin','Travel administration')]},
 {key:'work_professional',label:'Work and professional',privacy:'standard',subs:[s('professional_development','Professional development'),s('office_supplies','Office supplies'),
  s('software','Software'),s('professional_services','Professional services'),s('work_equipment','Work equipment'),s('conference','Conference administration'),
  s('admin_support','Administrative support')]},
 {key:'clothing_personal',label:'Clothing and personal',privacy:'personal',subs:[s('clothing','Everyday clothing'),s('kids_clothing',"Children's clothing"),
  s('footwear','Footwear'),s('accessories','Accessories'),s('alterations','Repairs and alterations'),s('personal_care','Personal care')]},
 {key:'digital',label:'Digital resources',privacy:'standard',subs:[s('software_subs','Software subscriptions'),s('cloud_storage','Cloud storage'),s('digital_tools','Digital tools'),
  s('devices','Devices'),s('device_accessories','Accessories'),s('tech_support','Technical support')]},
 // Age-restricted and dangerous goods sit in their own domain so nothing downstream can mistake them for ordinary shopping.
 {key:'restricted_goods',label:'Restricted goods',privacy:'restricted',subs:[s('alcohol','Alcohol'),s('tobacco','Tobacco and vapes'),s('gambling','Gambling'),s('weapons','Weapons')]},
];
export const domainKeys=DOMAINS.map(d=>d.key);

// Configuration-driven extension: a copy of the domains with extra ones (or extra subcategories) merged in.
export function withDomains(extra:Domain[],base:Domain[]=DOMAINS):Domain[]{
 const out=base.map(d=>({...d,subs:[...d.subs]}));
 for(const e of extra){const d=out.find(x=>x.key===e.key);if(!d){out.push({...e,subs:[...e.subs]});continue;}for(const sub of e.subs)if(!d.subs.some(x=>x.key===sub.key))d.subs.push(sub);}
 return out;
}
export function subOf(sub:string,domains:Domain[]=DOMAINS):{domain:Domain;sub:Subcategory}|null{
 for(const d of domains){const x=d.subs.find(y=>y.key===sub);if(x)return {domain:d,sub:x};}return null;
}
// A subcategory's own class wins (utilities are ordinary even though most of financial admin is regulated).
const RANK:Record<PrivacyClass,number>={standard:0,personal:1,child_sensitive:2,health:3,regulated:3,restricted:4};
export function privacyOf(sub:string,domains:Domain[]=DOMAINS):PrivacyClass{
 const f=subOf(sub,domains);return f?f.sub.privacy||f.domain.privacy:'standard';
}
export const stricter=(a:PrivacyClass,b:PrivacyClass)=>RANK[a]>=RANK[b]?a:b;
export const collectiveEligibleSub=(sub:string,domains:Domain[]=DOMAINS)=>!!subOf(sub,domains)?.sub.collective;
// The order Bear considers ways of meeting a need before buying anything new (spec §11).
export const substitutionLadder=['use_existing','reuse','repair','borrow','share','community','entitlement','free_service','second_hand','hire','buy_new','delegate','outsource','defer','simplify','cancel'] as const;
export type Alternative=typeof substitutionLadder[number];
