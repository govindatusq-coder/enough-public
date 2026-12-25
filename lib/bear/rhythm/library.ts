// Bear Rhythm's responsibility library: 144 household responsibilities across 12 domains, built from the supplied seed
// (seed.ts, unchanged) plus the fields the seed lacked. Versioned: bump LIBRARY_VERSION whenever a pattern changes meaning,
// so stored mappings and dismissals can be read against the version they were made under.
//
// What was added to the seed, and where it came from (docs/bear-rhythm/library.md):
//  - aliases: Australian terms, abbreviations and everyday phrasings (curated by hand, EXTRA below)
//  - keys: required keyword combinations, for wordings no alias covers ("fill the tank")
//  - excludes: phrases that look like the pattern but aren't ("gas bill" is not petrol)
//  - secondary recurrence types, preparation links, compatible patterns, seasons
//  - risk class (health and money wording stays neutral; nothing sensitive is pushed)
//  - ask: the repeat Bear may offer at Drop Bear. Daily chores and depletion needs are never turned into fixed repeats
//    unless listed here; petrol stays a need met on a trip, not a weekly purchase
//  - leverage: infrastructure, delegation and ownership options, curated per domain with per-pattern overrides. These are
//    ideas, not verified providers, and nothing is bought, booked or sent.
// Pure data and lookups. No AI, no store.
import {SEED} from './seed.ts';
import type {Repeat} from '../services/when.ts';

export const LIBRARY_VERSION='2026.12.25-1';
export const TRIGGERS=['temporal','depletion','event','contextual','preparatory','condition','sequential'] as const;
export type Trigger=typeof TRIGGERS[number];
export const DOMAINS12=['Shopping and replenishment','Food preparation','Cleaning and laundry','School and children','Health','Transport','Finances','Home maintenance','Pets','Social and travel','Personal and work','Administration'] as const;
export type Domain12=typeof DOMAINS12[number];
export type Risk='none'|'health'|'money'|'safety'|'child';
export interface Leverage{infrastructure:string[];delegation:string[];ownership:string[]}
export interface Pattern{
 id:string;label:string;domain:Domain12;subdomain:string;
 aliases:string[];keys:string[][];excludes:string[];
 primary:Trigger;secondary:Trigger[];days:number|null;
 context:string;routine:string;prepFor:string|null;compatible:string[];seasons:string[];
 risk:Risk;priority:number;ask:Repeat|null;leverage:Leverage;
}

// ---------- additions to the seed ----------
// Everyday and Australian wordings. Kept specific: a word that means several things belongs in keys or nowhere.
const EXTRA:Record<string,string[]>={
 LB001:['groceries','grocery shopping','grocery shop','weekly shop','big shop','do the shopping','supermarket run','do woolies','do coles','do aldi','go to woolies','go to coles','go to aldi','click and collect','online shop','food shop','top up shop'],
 LB002:['milk','we need milk','out of milk','pick up milk','grab milk'],
 LB003:['bread','out of bread','pick up bread','grab bread','loaf of bread'],
 LB004:['fruit and veg','fruit and vegies','fruit and veggies','fruit','veggies','vegies','vegetables','buy vegetables','farmers market'],
 LB005:['meat','fish','butcher','go to the butcher','chicken breast','mince'],
 LB006:['pantry','pantry staples','rice','pasta','flour','tinned tomatoes','restock the pantry'],
 LB007:['lunchbox snacks','snacks for school','kids snacks','school snacks'],
 LB008:['shampoo','toothpaste','conditioner','deodorant','soap','toiletries','razors'],
 LB009:['dishwashing liquid','dishwasher tablets','laundry powder','laundry liquid','cleaning products','spray and wipe','detergent','bleach'],
 LB010:['toilet paper','toilet roll','loo paper','dunny roll','tp'],
 LB011:['dog food','cat food','pet food','dog biscuits','kibble'],
 LB012:['bin bags','bin liners','garbage bags','batteries','cling wrap','glad wrap','paper towel','tissues'],
 LB013:['meal plan','meal planning','plan dinners','plan the week s meals','plan meals for the week','dinner plan','menu plan'],
 LB014:['meal prep','batch cooking','cook for the week','prep meals','freezer meals'],
 LB015:['school lunches','make lunches','pack lunches','make the kids lunches','lunchboxes','pack the lunchboxes'],
 LB016:['breakfast','make breakfast','breakfast for the kids'],
 LB017:['dinner','make dinner','cook dinner','cook tea','make tea','dinner tonight'],
 LB018:['defrost','thaw','take the chicken out','take meat out of the freezer','get the mince out'],
 LB019:['clean out the fridge','clear out the fridge','fridge clean out','check the fridge'],
 LB020:['clean the oven','oven clean'],
 LB021:['clean the microwave'],
 LB022:['dishes','do the dishes','wash up','do the washing up','load the dishwasher','stack the dishwasher','run the dishwasher'],
 LB023:['unpack the dishwasher','unload the dishwasher','empty the dishwasher'],
 LB024:['compost','empty the compost','food scraps bin','green bin caddy'],
 LB025:['laundry','do a load of washing','put a wash on','hang out the washing','do the washing','fold the washing','bring in the washing','fold laundry'],
 LB026:['school uniforms','wash school uniforms','uniforms','wash the uniforms','sports uniform'],
 LB027:['change the sheets','wash the sheets','change the beds','strip the beds','bed linen','sheets'],
 LB028:['wash the towels','towels'],
 LB029:['vacuum','vacuuming','vacuum the house','hoover','do the vacuuming'],
 LB030:['mop','mop the floors','mopping'],
 LB031:['clean the bathroom','clean the toilet','clean the shower','scrub the shower','bathrooms','clean the loo'],
 LB032:['dust','dusting','do the dusting'],
 LB033:['bins','bins out','put the bins out','take the bins out','bin night','wheelie bins','bring the bins in','put the bin out','take the bin out','rubbish out','take the rubbish out','garbage out'],
 LB034:['recycling','put the recycling out','yellow bin','recycling bin out','return and earn','containers for change'],
 LB035:['declutter','tidy up','clear the clutter','declutter the wardrobe','sort out the cupboard','op shop run'],
 LB036:['ironing','do the ironing','iron the shirts'],
 LB037:['school calendar','school newsletter','check the newsletter','compass notifications','seesaw','school app','check compass'],
 LB038:['permission slip','permission note','consent form','sign the permission slip','sign the excursion form','excursion form'],
 LB039:['school fees','pay school fees','school invoice','pay the school','voluntary contribution','school levy'],
 LB040:['school supplies','stationery','booklist','book list','school books','stationery list'],
 LB041:['school shoes','new school shoes','black school shoes'],
 LB042:['uniform shop','new uniform','buy uniform','order uniform'],
 LB043:['homework','check homework','help with homework','reading log','home reader'],
 LB044:['library books','return library books','library bag','library day'],
 LB045:['school bag','pack school bag','check school bags','school bags'],
 LB046:['excursion','school excursion','incursion','pack for the excursion','camp gear','school camp'],
 LB047:['parent teacher interview','parent teacher interviews','parent teacher meeting','parent teacher','book parent teacher','teacher meeting'],
 LB048:['vacation care','vac care','holiday care','oshc','before and after school care','school holiday program','holiday program'],
 LB049:['dentist','dental','dental check up','dentist appointment','book the dentist','dental appointment'],
 LB050:['gp','doctor','doctors','book the gp','doctors appointment','gp appointment','see the doctor','book the doctor','telehealth'],
 LB051:['prescription pick up','script pick up','pick up script','collect prescription','pick up the prescription','pick up meds','pick up medication','collect script','collect medication','chemist pick up','pharmacy pick up'],
 LB052:['repeat script','renew script','new script','get a new script','prescription renewal','script renewal','renew my prescription','get prescription renewed'],
 LB053:['optometrist','eye test','eye check','new glasses','specsavers','contact lens check'],
 LB054:['vaccination','immunisation','immunization','flu shot','flu jab','booster','covid shot','needles'],
 LB055:['restock medication','refill medication','medication refill','restock meds','refill meds','order medication','medication','meds','tablets running out','running low on medication','order more insulin','refill my prescription','refill prescription'],
 LB056:['health insurance claim','claim health insurance','medicare claim','claim from medicare','private health claim','hicaps','claim the physio'],
 LB057:['test results','blood test results','follow up results','scan results','pathology results','check results'],
 LB058:['physio','physiotherapy','physio appointment','book physio','chiro','chiropractor','osteo','massage appointment'],
 LB059:['first aid kit','band aids','bandaids','plasters','first aid supplies','restock first aid'],
 LB060:['sunscreen','sunblock','sunnies','buy sunscreen'],
 LB061:['petrol','fuel','fill up','fill the car','fill up the car','servo','get petrol','fill the tank','top up the tank','fill up the ute','diesel','charge the car'],
 LB062:['car service','service the car','book the car in','car in for a service','logbook service','mechanic'],
 LB063:['tyres','new tyres','tyre rotation','flat tyre','tyre change','tyre puncture'],
 LB064:['tyre pressure','pump up the tyres','check the tyres','inflate the tyres'],
 LB065:['rego','car rego','renew the rego','registration','car registration','pay the rego','ctp','green slip','pink slip','safety certificate','rwc','roadworthy'],
 LB066:['car insurance','renew car insurance','comprehensive insurance'],
 LB067:['car wash','wash the car','clean the car','vacuum the car','clean out the car'],
 LB068:['school run','school pick up','school drop off','pick up the kids','drop off the kids','pick up from school','drop the kids at school','kiss and drop'],
 LB069:['go card','opal','myki','top up opal','top up myki','top up go card','smartrider','metrocard'],
 LB070:['parking','pay for parking','parking ticket','parking fine','parking permit'],
 LB071:['bike service','fix the bike','pump up the bike tyres','bike tyre'],
 LB072:['roadside assistance','racv','nrma','racq','raa','rac membership','roadside membership'],
 LB073:['electricity bill','power bill','electricity','energy bill','agl bill','origin bill'],
 LB074:['water bill','water rates','water usage'],
 LB075:['internet bill','nbn bill','wifi bill','broadband','internet'],
 LB076:['phone bill','mobile bill','telstra bill','optus bill','vodafone bill'],
 LB077:['mortgage','home loan','mortgage repayment'],
 LB078:['rent','pay rent','rent payment','rent is due'],
 LB079:['council rates','rates','rates notice','pay the rates'],
 LB080:['budget','review the budget','check the budget','do the budget','household budget','spending review','check spending'],
 LB081:['tax return','do my tax','do the tax','tax','lodge tax','mytax','tax time','ato','accountant'],
 LB082:['subscriptions','cancel subscriptions','check subscriptions','streaming subscriptions','cancel netflix','cancel stan','cancel spotify'],
 LB083:['home insurance','contents insurance','insurance renewal','renew insurance','review insurance','life insurance'],
 LB084:['receipts','file receipts','save receipts','scan receipts'],
 LB085:['smoke alarm','smoke alarms','smoke detector','test the smoke alarms','smoke alarm battery'],
 LB086:['aircon filter','air con filter','clean the aircon','air conditioner service','split system clean','aircon service'],
 LB087:['gutters','clean the gutters','gutter clean'],
 LB088:['water the garden','water the plants','water plants','water the veggie patch','water the pots'],
 LB089:['mow','mow the lawn','mow the lawns','mowing','lawns','cut the grass','lawn mowing','whipper snipper','edge the lawn'],
 LB090:['weeding','weed the garden','pull the weeds','weeds'],
 LB091:['pest control','pest inspection','termite inspection','book pest control','spray for bugs','cockroaches'],
 LB092:['leaking tap','dripping tap','fix the tap','plumber','blocked drain','leak','fix the leak'],
 LB093:['light bulb','light globe','replace the globe','change the light bulb','blown globe'],
 LB094:['fix the washing machine','fix the dishwasher','fix the fridge','repair the dryer','appliance repair','service the dishwasher'],
 LB095:['pool','clean the pool','pool chemicals','test the pool','pool water'],
 LB096:['check the locks','home security','check doors','security check'],
 LB097:['feed the dog','feed the cat','feed the fish','feed the pets','feed the chooks','feed the chickens'],
 LB098:['dog water','cat water','refill the water bowl','water bowl'],
 LB099:['walk the dog','dog walk','take the dog for a walk','take the dog out'],
 LB100:['litter tray','kitty litter','clean the litter','change the litter','litter box'],
 LB101:['groomer','dog groomer','dog wash','brush the dog','groom the dog','cat groomer','book the groomer'],
 LB102:['vet','vet appointment','book the vet','vet check','take the dog to the vet','take the cat to the vet'],
 LB103:['dog vaccination','cat vaccination','pet vaccination','c5','dog booster','annual vaccination dog'],
 LB104:['flea treatment','worming','worm the dog','worm the cat','flea and tick','nexgard','bravecto','simparica','heartworm','tick treatment'],
 LB105:['dog rego','pet registration','dog registration','cat registration','council pet registration'],
 LB106:['dog bed','wash the dog bed','pet bedding','dog blanket'],
 LB107:['kennel','kennels','pet sitter','book the kennel','cattery','dog sitter','pet boarding'],
 LB108:['dog poo','pick up the dog poo','poo patrol','scoop the poop'],
 LB109:['birthday present','birthday gift','present for','gift for','buy a present','party present'],
 LB110:['birthday card','card for','buy a card','send a card'],
 LB111:['birthday party','plan the party','organise the party','party invites','kids party','party planning'],
 LB112:['visit grandma','visit nan','visit mum','visit mum and dad','see the grandparents','family visit','visit the in laws'],
 LB113:['rsvp','reply to the invite','reply to invitation','respond to the invitation'],
 LB114:['anniversary','anniversary present','anniversary dinner','anniversary gift'],
 LB115:['christmas presents','christmas shopping','xmas presents','xmas shopping','secret santa','kris kringle'],
 LB116:['book flights','book accommodation','book the holiday','book a holiday','book the airbnb','book the hotel','book flights for'],
 LB117:['pack the suitcase','pack for the trip','pack for the holiday','packing','holiday packing','pack for camping','pack the car'],
 LB118:['passport','renew passport','passport renewal','passport photos'],
 LB119:['travel insurance','get travel insurance'],
 LB120:['family calendar','check the calendar','sync calendars','week ahead','plan the week'],
 LB121:['haircut','hair cut','get my hair cut','book a haircut','hairdresser','barber','get my hair done','book the hairdresser','kids haircuts'],
 LB122:['gym','workout','exercise','go for a run','go for a walk','pilates','yoga','swim laps','go to the gym'],
 LB123:['new clothes','buy clothes','clothes shopping','new jeans','work clothes'],
 LB124:['dry cleaning','dry cleaner','pick up the dry cleaning','drop off the dry cleaning'],
 LB125:['bedtime','bedtime routine','wind down','go to bed early'],
 LB126:['work bag','pack my work bag','pack the laptop bag'],
 LB127:['work lunch','pack my lunch','lunch for work'],
 LB128:['professional registration','ahpra','registration renewal','cpd points','membership renewal','renew membership','renew my registration','teacher registration'],
 LB129:['expense claim','submit expenses','expenses','reimbursement','claim expenses','travel claim'],
 LB130:['charge my phone','charge the laptop','charge the ipad','charge devices','charge the kids ipads'],
 LB131:['back up','backup','back up photos','back up the computer','icloud storage','google photos backup'],
 LB132:['password','change password','reset password','update passwords','password manager'],
 LB133:['post office','post a parcel','send a parcel','auspost','post the letter','mail the parcel','post the card'],
 LB134:['collect parcel','pick up the parcel','parcel locker','pick up a package','parcel pick up'],
 LB135:['return the shoes','return it','refund','take it back','return the parcel','return to the store'],
 LB136:['book a repair','get it fixed','book the repairer','repair'],
 LB137:['chase the quote','follow up the quote','quote','get a quote','get quotes'],
 LB138:['follow up the application','chase the application','application status'],
 LB139:['submit the form','fill in the form','fill out the form','send the paperwork','paperwork'],
 LB140:['renew licence','drivers licence','driver s licence','licence renewal','renew my licence','wwcc','working with children check','blue card'],
 LB141:['cancel the appointment','reschedule','move the appointment','cancel appointment','reschedule the appointment'],
 LB142:['change of address','update my address','update details','change my details'],
 LB143:['donations','drop off donations','op shop','vinnies','salvos','donate clothes','charity bin'],
 LB144:['sunday reset','weekly reset','reset for the week','get organised for the week','weekend prep'],
};
// Wordings no alias covers: every word in a set must be there (word stems). Kept to combinations that are unambiguous.
const KEYS:Record<string,string[][]>={
 LB001:[['grocer'],['supermarket'],['woolies'],['coles'],['aldi']],
 LB013:[['meal','plan'],['plan','dinner'],['plan','meal']],
 LB015:[['lunch','school'],['lunchbox']],
 LB025:[['wash','clothes'],['load','washing'],['hang','washing']],
 LB027:[['change','sheet'],['wash','sheet'],['linen']],
 LB031:[['clean','bathroom'],['clean','toilet'],['clean','shower']],
 LB033:[['bin','out'],['bin','night'],['bins']],
 LB038:[['permission'],['consent','form'],['excursion','form']],
 LB039:[['school','fee'],['school','invoice']],
 LB049:[['dentist'],['dental']],
 LB050:[['gp'],['doctor']],
 LB051:[['pick','prescription'],['collect','prescription'],['pick','script'],['collect','script'],['pick','medication'],['collect','medication']],
 LB052:[['renew','prescription'],['renew','script'],['repeat','script'],['new','script']],
 LB054:[['vaccin'],['immunis'],['flu','shot']],
 LB055:[['restock','medication'],['refill','medication'],['restock','meds'],['refill','meds'],['medication'],['meds'],['insulin'],['inhaler']],
 LB061:[['petrol'],['fuel'],['servo'],['fill','tank'],['diesel']],
 LB062:[['service','car'],['car','service'],['mechanic']],
 LB063:[['tyre','new'],['tyre','replace'],['tyres']],
 LB065:[['rego'],['registration','car']],
 LB081:[['tax','return'],['lodge','tax']],
 LB085:[['smoke','alarm'],['smoke','detector']],
 LB089:[['mow'],['lawn']],
 LB099:[['walk','dog']],
 LB102:[['vet']],
 LB104:[['flea'],['worm','dog'],['worm','cat'],['heartworm']],
 LB109:[['present'],['gift'],['birthday','present'],['birthday','gift'],['present','for'],['gift','for']],
 LB115:[['christmas','present'],['christmas','shopping'],['xmas']],
 LB117:[['pack','suitcase'],['pack','holiday'],['pack','trip'],['pack','camping']],
 LB121:[['haircut'],['hair','cut'],['hairdresser'],['barber']],
 LB133:[['post','parcel'],['post','office'],['auspost']],
 LB140:[['licence','renew'],['licence','expir']],
 LB105:[['dog','rego'],['cat','rego'],['pet','rego'],['dog','registration'],['cat','registration']],
 LB141:[['cancel','appointment'],['reschedule'],['cancel','booking']],
 LB042:[['buy','uniform'],['new','uniform'],['uniform','shop']],
};
// Phrases that look like the pattern but are something else.
const EXCLUDES:Record<string,string[]>={
 LB004:['water the','plant the','grow'],LB068:['swimming','swim','footy','soccer','netball','training','party','dance','practice','music','tutoring','basketball','cricket','gymnastics'],LB002:['milk teeth','milkshake','milk bottle'],LB026:['buy','new','order','uniform shop','purchase'],LB095:['pool party','pool noodle','pool day','pool toys'],LB079:['interest rate','interest rates','rates rise'],LB078:['rent a','rental car','rent the'],LB075:['internet down','internet is down','internet not working'],LB016:['breakfast with','breakfast out'],LB053:['wine glasses','champagne glasses'],LB003:['breadcrumbs'],LB017:['dinner party','dinner with','dinner out','book dinner','dinner reservation','anniversary dinner'],
 LB022:['dish up'],LB029:['vacuum the car'],LB025:['money laundering'],LB033:['bin it','bin the','in the bin'],
 LB050:['doctor who','vet'],LB054:['dog vaccination','cat vaccination','pet vaccination','c5'],LB049:[],
 LB061:['gas bill','fuel bill','electricity'],LB065:['dog s','cat s','dog rego','council rego','pet registration','dog registration','cat registration','professional registration','teacher registration','registration renewal','ahpra','school registration','enrolment'],
 LB074:['water the','water plants','water bowl'],LB081:['tax invoice'],LB088:['water bill','water rates'],LB093:[],
 LB109:['christmas','xmas','anniversary','presentation','present at','present to','present the','gift card','gift voucher'],LB117:['pack school bag','pack the school bag','pack lunch','pack lunches','work bag','excursion','lunchbox'],
 LB121:['dog groomer','groom the dog'],LB122:['work out how','work out what','workout plan for work'],
 LB135:['return the call','return call','returns home','return to work','tax return','return library'],LB136:['car service'],
 LB137:['quote for'],LB139:['permission','consent','tax return','expense'],LB141:[],LB143:[],
 LB056:[],LB063:['tyre pressure','bike tyre'],LB064:['bike'],
};
// Secondary recurrence types: a need can recur in more than one way (groceries run low AND there's a weekly shop).
const SECONDARY:Record<string,Trigger[]>={
 LB001:['temporal','contextual'],LB002:['contextual'],LB003:['contextual'],LB011:['temporal'],LB013:['temporal'],LB015:['temporal'],
 LB026:['temporal'],LB033:['event'],LB034:['event'],LB037:['preparatory'],LB040:['preparatory'],LB045:['temporal'],
 LB049:['temporal'],LB051:['contextual','sequential'],LB052:['depletion','sequential'],LB053:['temporal'],LB055:['temporal','contextual'],
 LB059:['contextual'],LB061:['contextual','preparatory'],LB062:['temporal'],LB065:['temporal'],LB066:['temporal'],LB072:['temporal'],
 LB073:['temporal'],LB074:['temporal'],LB075:['temporal'],LB076:['temporal'],LB077:['temporal'],LB078:['temporal'],LB079:['temporal'],
 LB081:['temporal'],LB083:['temporal'],LB085:['temporal'],LB087:['temporal'],LB088:['temporal'],LB089:['temporal'],LB102:['temporal'],
 LB103:['temporal'],LB104:['temporal'],LB105:['temporal'],LB109:['temporal'],LB110:['temporal'],LB114:['temporal'],LB115:['temporal'],
 LB121:['temporal'],LB128:['temporal'],LB130:['preparatory'],LB133:['contextual'],LB134:['contextual'],LB143:['contextual'],
};
// What a preparatory job gets ready for (the preparatory dependency library).
const PREP_FOR:Record<string,string>={
 LB013:'the week’s dinners',LB014:'the week’s dinners',LB015:'the school day',LB016:'the school morning',LB018:'tonight’s dinner',
 LB026:'the school week',LB037:'the school week',LB040:'the school term',LB041:'the school term',LB042:'the school term',LB045:'the school day',
 LB046:'the excursion',LB052:'medication continuity',LB055:'medication continuity',LB061:'the week’s driving',LB064:'safe driving',
 LB117:'the trip',LB118:'overseas travel',LB119:'the trip',LB120:'the week ahead',LB125:'tomorrow',LB126:'the working day',
 LB127:'the working day',LB130:'tomorrow',LB144:'the week ahead',LB107:'the trip',LB048:'the school holidays',LB019:'the weekly shop',
};
// Seasonal hints (Australian seasons). Only used to explain, never to schedule.
const SEASONS:Record<string,string[]>={
 LB040:['late January','term breaks'],LB041:['late January'],LB042:['late January'],LB060:['spring','summer'],LB087:['autumn'],
 LB088:['summer'],LB089:['spring','summer'],LB095:['summer'],LB054:['autumn'],LB081:['July','October'],LB115:['November','December'],
 LB048:['term breaks'],LB086:['spring','autumn'],LB085:['April'],
};
// The repeat Bear may offer at Drop Bear (always with "Just once", never set without a tap).
const ASK:Record<string,Repeat|null>={
 LB001:'week',LB052:'month',LB055:'month',LB062:'year',LB065:'year',LB066:'year',LB072:'year',LB083:'year',LB103:'year',LB105:'year',
 LB128:'year',LB078:'month',LB076:'month',LB075:'month',LB077:'month',LB121:'month',LB104:'month',LB089:'fortnight',LB084:'week',
 LB049:null,LB085:null,LB013:'week',LB144:'week',LB033:'week',LB034:'fortnight',LB027:'fortnight',LB080:'month',LB131:'month',
};
const SUB:[RegExp,string][]=[
 [/^LB00[1-7]$/,'food'],[/^LB0(0[89]|1[012])$/,'household'],[/^LB01[3-9]$|^LB02[0-4]$/,'kitchen'],[/^LB02[5-8]$|^LB036$/,'laundry'],[/^LB029|^LB03[0-5]$/,'house'],
 [/^LB03[7-9]$|^LB04[0-8]$/,'school'],[/^LB049|^LB05[0-4]$|^LB058$/,'appointments'],[/^LB05[5-7]$|^LB059|^LB060$/,'supplies and follow-up'],
 [/^LB06[1-9]$|^LB07[0-2]$/,'vehicles and travel'],[/^LB07[3-9]$/,'bills'],[/^LB08[0-4]$/,'money admin'],[/^LB08[5-9]$|^LB09[0-6]$/,'house and garden'],
 [/^LB09[7-9]$|^LB10[0-8]$/,'pet care'],[/^LB109|^LB11[0-5]$/,'occasions'],[/^LB11[6-9]$|^LB120$/,'travel and family'],
 [/^LB12[1-5]$/,'self'],[/^LB12[6-9]$|^LB13[0-2]$/,'work and digital'],[/^LB13[3-9]$|^LB14[0-4]$/,'errands and paperwork'],
];
// Leverage: what takes the job off her mind for good, highest first. Curated ideas, not verified providers.
const DOMAIN_LEVERAGE:Record<Domain12,Leverage>={
 'Shopping and replenishment':{infrastructure:['A recurring online order or click and collect on a set day','Subscribe-and-save for things that run out'],delegation:['Hand the weekly shop to someone in the household with Share Bear'],ownership:['A master list of your regulars that comes back with one tap']},
 'Food preparation':{infrastructure:['A rotation of go-to dinners','A meal kit delivery on busy weeks'],delegation:['A night or two a week someone else owns dinner'],ownership:['A family meal library']},
 'Cleaning and laundry':{infrastructure:['A regular cleaner','A robot vacuum','Two sets of linen per bed'],delegation:['Give each job an owner (bins, washing) with Share Bear'],ownership:['A household cleaning roster']},
 'School and children':{infrastructure:['Subscribe to the school calendar','Spare uniform pieces'],delegation:['Share school admin with the other parent or carer'],ownership:['School documents in one place','A back-to-school list that comes back each term']},
 'Health':{infrastructure:['Repeat prescriptions with the pharmacy','Standing recall appointments from the clinic'],delegation:['Share a family member’s health admin with a partner'],ownership:['Providers and health details kept in one place']},
 'Transport':{infrastructure:['Automatic renewal or direct debit for rego and insurance','Roadside assistance membership'],delegation:['One person owns the car jobs'],ownership:['A trusted mechanic saved for next time']},
 'Finances':{infrastructure:['Direct debit or scheduled payments','Bill smoothing'],delegation:['A partner owns a set of bills'],ownership:['Bills and accounts kept in one place']},
 'Home maintenance':{infrastructure:['An annual service with a trusted provider','A garden watering timer'],delegation:['Book it with someone who does it regularly'],ownership:['A list of trusted tradespeople']},
 'Pets':{infrastructure:['A pet food subscription','Reminders from the vet clinic'],delegation:['A child or partner owns feeding or walking'],ownership:['Pet records in one place']},
 'Social and travel':{infrastructure:['A birthday calendar','A small gift stash for kids’ parties'],delegation:['Share occasion planning with Share Bear'],ownership:['Packing lists that come back each trip','Gift ideas lists']},
 'Personal and work':{infrastructure:['A standing booking','A charging spot by the door'],delegation:['Someone else does it on busy weeks'],ownership:['A work bag list']},
 'Administration':{infrastructure:['Paperless statements to one inbox','A parcel locker'],delegation:['A partner owns a set of admin'],ownership:['A household documents collection']},
};
const LEVERAGE:Record<string,Partial<Leverage>>={
 LB061:{infrastructure:['Fill up as part of a trip you already make'],delegation:[],ownership:[]},
 LB033:{infrastructure:['Bin night as part of the evening reset'],delegation:['A child or partner owns the bins']},
 LB055:{infrastructure:['Repeat prescriptions with the pharmacy','Pharmacy medication reminders or packs']},
 LB117:{ownership:['A packing list kept as a master list']},
 LB040:{ownership:['Last year’s booklist kept as a master list']},
 LB013:{ownership:['A family meal library','Go-to dinners that repeat']},
};
const DOMAIN_RISK:Partial<Record<Domain12,Risk>>={'Health':'health','Finances':'money','School and children':'child'};
const RISK:Record<string,Risk>={LB085:'safety',LB096:'safety',LB064:'safety',LB063:'safety',LB104:'health',LB103:'health',LB102:'health',LB056:'money',LB129:'money',LB039:'money',LB078:'money',LB077:'money'};

// ---------- the library ----------
const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,' ').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const domainOf=(i:number):Domain12=>DOMAINS12[Math.floor(i/12)];
const daysToRepeat=(d:number|null):Repeat|null=>d===7?'week':d===14?'fortnight':d===30?'month':d===365?'year':null;

export const PATTERNS:Pattern[]=SEED.map(([id,label,aliases,trigger,days,context,routine],i)=>{
 const domain=domainOf(i);const primary=trigger==='condition'?'condition':trigger as Trigger;
 const all=[...new Set([label,...aliases.split(';'),...(EXTRA[id]||[])].map(norm).filter(Boolean))];
 const seedAsk=(primary==='temporal'||primary==='preparatory')&&days!==1?daysToRepeat(days):null;
 const lev=DOMAIN_LEVERAGE[domain];const o=LEVERAGE[id]||{};
 return {id,label,domain,subdomain:SUB.find(([re])=>re.test(id))?.[1]||'general',aliases:all,keys:KEYS[id]||[],excludes:(EXCLUDES[id]||[]).map(norm),
  primary,secondary:SECONDARY[id]||[],days,context,routine,prepFor:PREP_FOR[id]||null,compatible:[],seasons:SEASONS[id]||[],
  risk:RISK[id]||DOMAIN_RISK[domain]||'none',priority:primary==='event'||primary==='sequential'?2:1,
  ask:id in ASK?ASK[id]:seedAsk,
  leverage:{infrastructure:o.infrastructure??lev.infrastructure,delegation:o.delegation??lev.delegation,ownership:o.ownership??lev.ownership}};
});
// Compatible: other patterns in the same candidate routine and context (the things that tend to get done together).
for(const p of PATTERNS)p.compatible=PATTERNS.filter(q=>q.id!==p.id&&q.routine===p.routine&&q.context===p.context).map(q=>q.id);

const BY_ID=new Map(PATTERNS.map(p=>[p.id,p]));
export const patternById=(id:string)=>BY_ID.get(id)||null;
/** Places where a job can be done on a trip out (the contexts errands are made of). */
export const ERRAND_CONTEXTS=new Set(['shops','servo','pharmacy','library','vet','mechanic','salon']);
export const isErrand=(p:Pattern)=>ERRAND_CONTEXTS.has(p.context);
