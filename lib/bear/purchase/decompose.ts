// Purchase Intelligence, Module B: what a bigger responsibility usually involves. Stored internally on the one task; it
// never creates extra visible tasks (spec §8). Every part is a possibility, not an assumption: most are conditional,
// optional or could be met with what the household already has.
import type {Alternative,Necessity,OpportunityType} from './taxonomy.ts';

export interface Part{sub:string;resource:string;necessity:Necessity;dependsOn:string[];alternatives:Alternative[];existing?:string;types?:OpportunityType[]}
export interface Template{key:string;outcome:string;pattern:string;types:OpportunityType[];actions:string[];parts:Part[]}

const p=(sub:string,resource:string,necessity:Necessity,dependsOn:string[],alternatives:Alternative[],existing?:string,types?:OpportunityType[]):Part=>({sub,resource,necessity,dependsOn,alternatives,existing,types});

export const TEMPLATES:Record<string,Template>={
 birthday_party:{key:'birthday_party',outcome:'A birthday celebration has been organised',pattern:'organise_event',types:['event_driven','bundled','implicit_purchase'],
  actions:['Confirm the date','Work out roughly how many are coming','Decide where','Send invitations','Sort food','Sort entertainment','Get decorations','Sort the cake','Check who is coming'],
  parts:[p('venues','party venue','conditional',['location decided','rough guest count'],['use_existing','community','hire'],'home or a free local park'),
   p('cake','cake','likely_required',['date'],['simplify','buy_new'],'could be home-made'),
   p('catering','food for guests','conditional',['guest count','dietary needs'],['use_existing','simplify','buy_new']),
   p('entertainment','entertainment','optional',['age','party format'],['simplify','delegate','hire']),
   p('decorations','decorations','substitutable',[],['reuse','borrow','buy_new'],'decorations from last time'),
   p('invitations','invitations','optional',['date','guest list'],['free_service','buy_new'],'a free digital invite'),
   p('party_supplies','party supplies','likely_required',['guest count'],['use_existing','buy_new'])]},
 christmas:{key:'christmas',outcome:'Christmas is organised',pattern:'organise_event',types:['event_driven','seasonal','bundled','implicit_purchase'],
  actions:['Decide who is hosting','Make a gift list','Plan the food','Sort travel or visits'],
  parts:[p('gifts','gifts','likely_required',['gift list'],['simplify','second_hand','buy_new']),
   p('groceries','Christmas food','likely_required',['who is hosting','numbers'],['delegate','buy_new']),
   p('decorations','decorations','substitutable',[],['reuse','buy_new'],'last year\'s decorations'),
   p('family_visits','travel or visits','conditional',['plans confirmed'],['defer','buy_new']),
   p('cards','cards and wrapping','optional',[],['use_existing','buy_new'])]},
 camping:{key:'camping',outcome:'The camping trip is ready to go',pattern:'plan_travel',types:['travel','bundled','implicit_purchase'],
  actions:['Book a campsite','Check the gear','Plan meals','Pack'],
  parts:[p('accommodation','campsite','likely_required',['dates','location'],['use_existing','buy_new']),
   p('camping','camping gear','substitutable',['gear check'],['use_existing','borrow','hire','second_hand','buy_new'],'gear you already own'),
   p('groceries','food for the trip','likely_required',['meal plan'],['buy_new']),
   p('fuel','fuel','likely_required',['route'],['buy_new'])]},
 moving:{key:'moving',outcome:'The move is done with nothing missed',pattern:'life_transition',types:['transitional','bundled','implicit_purchase'],
  actions:['Book removalists or helpers','Get boxes','Arrange cleaning','Move utilities','Update your address'],
  parts:[p('equipment_hire','removalist, truck or trailer','likely_required',['moving date','amount of stuff'],['borrow','hire','outsource'],'friends with a ute',['hire']),
   p('organisation','boxes and packing supplies','likely_required',[],['community','second_hand','buy_new'],'free boxes from shops'),
   p('cleaning','end of lease clean','optional',['lease terms'],['delegate','outsource']),
   p('utilities','power and internet connection','required',['new address','moving date'],['buy_new'],undefined,['administrative'])]},
 back_to_school:{key:'back_to_school',outcome:'The kids are ready for school',pattern:'prepare_for_school',types:['educational','seasonal','bundled','implicit_purchase'],
  actions:['Check the school list','See what still fits','Get what\'s missing','Label everything'],
  parts:[p('school_uniforms','uniform','likely_required',['what still fits'],['use_existing','second_hand','buy_new'],'last year\'s uniform'),
   p('school_shoes','school shoes','likely_required',['size'],['use_existing','buy_new']),
   p('stationery','stationery','likely_required',['school list'],['use_existing','buy_new'],'leftover stationery'),
   p('school_bags','school bag','substitutable',[],['reuse','buy_new'],'last year\'s bag'),
   p('lunchbox','lunchbox supplies','optional',[],['use_existing','buy_new'])]},
 holiday:{key:'holiday',outcome:'The holiday is booked and ready',pattern:'plan_travel',types:['travel','bundled','implicit_purchase'],
  actions:['Decide where and when','Book travel','Book accommodation','Plan activities'],
  parts:[p('accommodation','accommodation','likely_required',['destination','dates'],['use_existing','buy_new'],'family or friends to stay with'),
   p('flights','travel there','conditional',['destination'],['use_existing','buy_new'],'driving'),
   p('activities','activities','optional',['destination'],['free_service','buy_new']),
   p('travel_admin','travel insurance','optional',['destination'],['entitlement','buy_new'],'cover through a credit card or existing policy')]},
 occasion:{key:'occasion',outcome:'Ready for the occasion',pattern:'organise_event',types:['event_driven','implicit_purchase'],
  actions:['Confirm the date','Decide on a gift or contribution','Sort what to wear'],
  parts:[p('gifts','gift','likely_required',['who it is for'],['simplify','buy_new']),
   p('clothing','outfit','optional',[],['use_existing','borrow','buy_new'],'something you already have'),
   p('cards','card','optional',[],['use_existing','buy_new'])]},
};
export const templateFor=(key:string):Template|null=>TEMPLATES[key]||null;
