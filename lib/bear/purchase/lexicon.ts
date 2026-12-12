// Purchase Intelligence, tier 1: the words Bear recognises (deterministic, no AI, no network). Each rule names what is
// needed (a subcategory from taxonomy.ts) and how it is usually met. Rules are data: adding a thing is a line here.
import type {OpportunityType} from './taxonomy.ts';

// kind: item = goods; service = a paid service or appointment; equipment = often borrowed or hired; fee = an existing bill or
// fee (an obligation, not new demand). check: the household may well already have it, so it is "likely", not "required".
// verbOnly: the word is too ordinary to count unless she says she is getting it ("book the hall", not "vacuum the hall").
export interface Rule{re:RegExp;sub:string;resource:string;kind:'item'|'service'|'equipment'|'fee';types?:OpportunityType[];check?:boolean;consumable?:boolean;verbOnly?:boolean}
const w=(src:string)=>new RegExp(`\\b(?:${src})\\b`,'g');
const r=(src:string,sub:string,resource:string,kind:Rule['kind']='item',extra:Partial<Rule>={}):Rule=>({re:w(src),sub,resource,kind,...extra});
const food=(src:string,sub:string,resource:string)=>r(src,sub,resource,'item',{types:['replenishment'],consumable:true});

export const RULES:Rule[]=[
 // Food and household consumables.
 food('groceries|grocery|food shop|weekly shop|the shopping|shopping list|usual shop|online shop|click and collect','groceries','groceries'),
 food('milk|bread|eggs|butter|cheese|yoghurt|yogurt|fruit|veg|veggies|vegetables|bananas|apples|oranges|avocados?|tomatoes|potatoes|onions|carrots|lettuce|salad|mince|chicken|sausages|snags|steak|fish|ham|bacon|rice|pasta|noodles|flour|sugar|coffee|tea bags|cereal|weet-?bix|oats|porridge|juice|cordial|biscuits|bikkies|crackers|vegemite|peanut butter|jam|honey|tinned tomatoes|olive oil|cooking oil|bread rolls|wraps|ice cream|frozen veg|baby formula|formula|baby food|pantry(?: staples| items)?','groceries','groceries'),
 food('lunch ?box(?:es)? (?:snacks|stuff|food|fillers)|lunch ?box snacks|snacks for (?:school|lunch|the kids)|muesli bars|popcorn|fruit pouches|sultanas|lunch ?box(?:es)?|drink bottles?|bento box','lunchbox','lunchbox supplies'),
 food('dishwasher (?:tablets|pods|powder|detergent)|dishwashing liquid|detergent|washing powder|laundry (?:liquid|powder|detergent|pods)|fabric softener|bleach|spray and wipe|cleaning (?:stuff|products|spray|supplies)|sponges|bin bags|garbage bags|rubbish bags|cling ?wrap|glad ?wrap|foil|baking paper|zip ?lock bags|paper towels?|dish ?cloths?','cleaning_supplies','cleaning supplies'),
 food('soap|shampoo|conditioner|toothpaste|toothbrush(?:es)?|deodorant|razors?|sunscreen|sunblock|tampons|pads|body wash|moisturiser|hand wash|nappies|diapers|baby wipes|wipes|nappy cream','hygiene','personal hygiene'),
 food('toilet paper|loo paper|toilet rolls?|tissues|batteries|light ?bulbs?|globes|matches|candles|ice','staples','household staples'),
 food('dog food|cat food|kitty litter|cat litter|pet food|dog treats|fish food|bird seed|flea (?:treatment|tablets)|worming tablets|dog bed|dog lead','pet_food','pet food and supplies'),
 r('take ?away|takeout|uber ?eats|menulog|doordash|delivery dinner|ready meals|frozen meals|meal kits?|hello ?fresh|marley spoon','prepared_meals','prepared meals','item',{types:['convenience']}),
 // Children and education.
 r('school shoes|black school shoes|school runners','school_shoes','school shoes','item',{check:true}),
 r('school uniforms?|uniforms?|school jumpers?|school hats?|sport uniform|sports uniform|polo shirts?|school socks|school dress|school shorts|blazer','school_uniforms','school uniform','item',{check:true}),
 r('stationery|stationary|pencils|pens|exercise books|glue sticks|textas|coloured pencils|scissors|pencil case|calculator|book ?list|school supplies|art smock|highlighters|rulers?|erasers?|scrapbook|display folder|contact paper','stationery','school stationery','item',{check:true}),
 r('school bags?|backpack|school backpack','school_bags','school bag','item',{check:true}),
 r('text ?books|school books|readers|novel for english','textbooks','textbooks','item',{check:true}),
 r('(?:school )?(?:laptop|chromebook|ipad|tablet) for school|school (?:laptop|chromebook|ipad|device)|byod device','school_tech','school device','item'),
 r('excursion|school camp|camp fees?|incursion','excursions','school excursion','fee'),
 r('school fees|school levy|voluntary contribution|book ?pack fee','school_fees','school fees','fee'),
 r('child ?care|day ?care|kindy|creche|family day care|nanny|babysitter|babysitting|au pair','childcare','childcare','service',{types:['delegation']}),
 r('vacation care|vac care|holiday care|oshc|before school care|after school care|before and after school care','holiday_care','school holiday care','service',{types:['delegation']}),
 // Activities in the holidays (a sports camp, an art workshop) are ordinary bookings; care is child-sensitive (above).
 r('holiday program(?:me)?s?|holiday camps?|holiday clinic|school holiday (?:activities|program(?:me)?s?|workshops?)|holiday workshop','holiday_activities','school holiday activities','service',{types:['developmental']}),
 r('tutor|tutoring|tuition|kumon|maths? coach','tutoring','tutoring','service',{types:['developmental']}),
 r('swim(?:ming)? (?:lessons|school|classes)|learn to swim|swimming','swimming_lessons','swimming lessons','service',{types:['developmental','recurring']}),
 r('(?:piano|guitar|music|violin|drum|singing|dance|ballet|drama) (?:lessons|classes|teacher)','music_lessons','music or dance lessons','service',{types:['developmental','recurring']}),
 r('(?:footy|football|soccer|netball|basketball|cricket|rugby|hockey|tennis|gymnastics|karate|taekwondo|scouts|cubs|nippers|athletics|swim club|afl|auskick|dance) (?:rego|registration|fees|sign ?up|season|club|training|term)','extracurricular','extracurricular activity','service',{types:['enabling','recurring']}),
 // Starting an activity ("Miss 7 starts netball next term"): registration, and usually some gear.
 r('(?:start|starts|starting|join|joins|joining|take up|try) (?:footy|football|soccer|netball|basketball|cricket|rugby|hockey|tennis|gymnastics|karate|taekwondo|scouts|cubs|nippers|athletics|swim club|afl|auskick|dance|ballet|martial arts|jiu ?jitsu|little athletics)','extracurricular','extracurricular activity','service',{types:['developmental','enabling','recurring']}),
 r('(?:footy|soccer|football|footie) boots|shin ?pads|cricket bat|cricket pads|bike helmet|helmet|mouth ?guard|netball shoes|tennis racquet|goggles|swimmers|bathers|rash ?vest|basketball|soccer ball|footy|hockey stick|leotard|ballet shoes|tap shoes|bike|scooter|skateboard','sport_equipment','sporting equipment','item',{check:true}),
 // Home and property.
 r('plumber|plumbing|blocked drain|drain cleaner|leaking tap|dripping tap|leaky tap|hot water (?:system|service|unit)|burst pipe|leaking toilet|running toilet|gas fitter','plumbing','plumbing','service',{types:['outsourcing']}),
 r('electrician|sparky|power ?point|light switch|wiring|switchboard|safety switch','electrical','electrical work','service',{types:['outsourcing']}),
 r('cleaner|house ?clean|end of lease clean|bond clean|cleaning lady|deep clean|oven clean|window clean(?:er|ing)|windows? cleaned|carpet clean(?:ing|ers)','cleaning','cleaning service','service',{types:['outsourcing','delegation']}),
 r('gardener|gardening|garden maintenance|landscaping|lawn ?mowing|mow(?:ing|ed)? the lawns?|mow the grass|someone to mow|hedge trimming|hedges? trimmed|tree lopp(?:er|ing)|arborist|gutter clean(?:ing|er)|gutters? cleaned|landscaper|yard work|garden clean ?up','gardening','gardening service','service',{types:['outsourcing']}),
 r('pest control|termites?|cockroaches|roaches|ants in|mice|rats|exterminator|fumigat\\w*|white ants','pest_control','pest control','service',{types:['outsourcing']}),
 r('couch|sofa|mattress|bed frame|bunk beds?|cot|desk|office chair|dining (?:table|chairs)|wardrobe|bookshelf|bookcase|shelves|chest of drawers|tallboy|bedside table|tv unit|outdoor setting|high ?chair|pram|stroller','furniture','furniture','item'),
 r('storage (?:boxes|tubs|containers)|shelving|organisers?|hooks|label maker','organisation','home organisation','item'),
 r('handyman|fence|deck|painter|painting the|roof(?:er)?|tiler|carpenter|locksmith|garage door|flyscreens?|fly screens?|door handle|cupboard door|grout','maintenance','home maintenance','service',{types:['maintenance']}),
 r('renovat\\w*|reno|builder|kitchen reno|bathroom reno|extension','renovation','renovation','service'),
 r('pressure (?:cleaner|washer)|trailer|marquee|skip bin|wood ?chipper|carpet cleaner|cement mixer|generator|tile cutter|post hole digger|ute|hedge trimmer|whipper ?snipper|ladder|drill|power drill|sander|nail gun|gazebo|pop-?up tent','equipment_hire','equipment','equipment',{types:['hire']}),
 r('dish ?washer|washing machine|washer|dryer|clothes dryer|fridge|freezer|oven|stove|cook ?top|microwave|kettle|toaster|vacuum(?: cleaner)?|air ?con(?:ditioner)?|split system|heater|dehumidifier|tv|television|coffee machine|blender|air fryer|robot vacuum|iron','appliances','appliance','item',{types:['replacement']}),
 r('smoke (?:alarm|detector)s?|fire extinguisher|fire blanket|first aid kit|smoke alarm batteries|carbon monoxide','safety','home safety item','item',{types:['preventative']}),
 // Transport.
 r('petrol|fuel|diesel|(?<=fill (?:up )?)the (?:car|tank|ute)|servo','fuel','fuel','item',{types:['replenishment']}),
 r('car service|service the car|(?:cars?|utes?|vans?)(?:\'s)? (?:is )?(?:due|booked) (?:for |in for )?(?:a |its )?service|logbook service|mechanic|car serviced|service (?:the )?(?:ute|van|car)|oil change','vehicle_service','car service','service',{types:['maintenance']}),
 r('panel beater|windscreen|car battery|flat battery|brakes|car repairs?|car won\'?t start|check engine light','vehicle_repair','car repair','service',{types:['repair']}),
 r('tyres?|tires?|wheel alignment|puncture','tyres','tyres','item'),
 r('(?:car )?rego|registration for the car|car registration|renew registration|registration (?:expires|is due|due|runs out|renewal)','registration','car registration','fee',{types:['renewal']}),
 r('parking (?:permit|ticket)|car park','parking','parking','fee'),
 r('opal card|myki|go ?card|transport card|metro ?card|smartrider','public_transport','transport card','item'),
 r('hire car|rental car|car hire|rent a car','car_hire','car hire','service',{types:['hire']}),
 r('new car|replace the car|car shopping|second car|another car|new ute|new van','vehicle_replacement','vehicle','item',{types:['replacement']}),
 r('car seat|booster seat|capsule|roof racks?|bike rack|tow bar|dash ?cam','car_accessories','car accessory','item'),
 // Events and relationships.
 r('present|presents|gift|gifts|pressie|prezzie|pressies|prezzies|voucher|gift card','gifts','gift','item'),
 r('birthday card|card for|cards|wrapping paper|gift wrap|gift bags?','cards','card or wrapping','item'),
 r('party venue|venue|function room|hall hire|party room|community hall|scout hall','venues','party venue','service'),
 r('hall','venues','party venue','service',{verbOnly:true}),
 r('catering|caterer|platters|grazing (?:box|table)','catering','catering','service'),
 r('birthday cake|cake|cupcakes|cake from|ice ?cream cake','cake','cake','item'),
 r('entertainer|face paint(?:er|ing)|jumping castle|bouncy castle|magician|party entertainment|photographer|clown|reptile show','entertainment','entertainment','service'),
 r('decorations|balloons|streamers|banner|party decorations|bunting|tablecloth','decorations','decorations','item',{check:true}),
 r('invitations|invites|invitation','invitations','invitations','item'),
 r('party bags|lolly bags|party supplies|paper plates|plates and cups|napkins|serviettes|birthday candles|party hats|pinata|lollies','party_supplies','party supplies','item'),
 r('flowers|bouquet|wreath','flowers','flowers','item'),
 // Health and wellbeing. Admin help only; never commercial (policy.ts).
 r('dentist|dental|orthodontist|braces|teeth clean','dental','dental appointment','service',{types:['healthcare']}),
 r('gp|doctor|doctors|dr appt|specialist|paediatrician|pediatrician|skin check|blood test|pathology|vaccinations?|vaccines?|flu (?:shot|jab)|immuni[sz]ations?|medical appointment|check ?up|health check|mammogram|pap smear','appointments','health appointment','service',{types:['healthcare']}),
 r('physio|chiro|osteo|podiatrist|optometrist|eye test|glasses|contact lenses|hearing test|audiologist|speech (?:therapy|therapist|pathologist)|occupational therap(?:y|ist)|dietitian|massage','allied_health','allied health','service',{types:['healthcare']}),
 r('psycholog(?:ist|y)|counsell(?:or|ing)|therapist|mental health plan|psychiatrist|headspace appointment','mental_health','mental health support','service',{types:['healthcare']}),
 r('prescriptions?|scripts?|medication|meds|antibiotics|ventolin|epipen|insulin|puffer','medicines','prescription medicine','item',{types:['healthcare']}),
 r('panadol|nurofen|paracetamol|ibuprofen|antihistamine|cough (?:medicine|syrup)|band-?aids?|plasters|thermometer|hydralyte|cold and flu','health_products','pharmacy products','item',{types:['healthcare']}),
 r('ndis|support worker|wheelchair|hearing aids?|mobility aid|respite','disability_support','disability support','service',{types:['healthcare']}),
 r('gym membership|personal trainer|pilates|yoga class|gym','fitness','fitness','service'),
 // Financial and administrative. Factual and admin help only (policy.ts).
 r('(?:home|car|contents|health|life|travel|pet|landlord|income protection|private health) insurance|insurance|ctp|green slip','insurance','insurance','service',{types:['financial']}),
 r('electricity|power bill|energy (?:plan|provider|bill)|gas (?:bill|plan|provider)|energy','utilities','energy plan','service'),
 r('internet|nbn|wi-?fi plan|phone plan|mobile plan|sim card|phone bill|data plan','telecoms','phone or internet plan','service'),
 r('accountant|tax return|tax agent|bookkeeper|bas','accounting','accounting','service',{types:['administrative']}),
 r('lawyer|solicitor|conveyanc\\w*|legal advice|(?:my|a|our|the) will|power of attorney|family lawyer','legal','legal service','service',{types:['administrative']}),
 r('mortgage|refinanc\\w*|home loan|personal loan|car loan|credit card|afterpay|zip pay|buy now pay later|overdraft','credit','credit or loan','service',{types:['financial']}),
 r('bank account|super fund|superannuation|super|term deposit','banking','banking','service',{types:['financial','administrative']}),
 r('netflix|stan|disney\\+?|spotify|binge|kayo|foxtel|amazon prime|youtube premium|subscriptions?|memberships?','subscriptions','subscription','service',{types:['subscription']}),
 r('rates|rent|water bill|council rates|strata|body corporate|invoice|fine|toll notice|speeding fine|bill','bills','existing bill','fee'),
 // Travel and leisure.
 r('flights?|plane tickets|airfares?|fly to','flights','flights','service',{types:['travel']}),
 r('accommodation|hotel|motel|air ?bnb|cabin|caravan park|camp ?site|holiday house|holiday rental|resort|glamping','accommodation','accommodation','service',{types:['travel']}),
 r('tickets?|theme park|zoo passes|movie tickets|concert tickets|show tickets|annual pass','activities','tickets or activities','item'),
 r('tent|sleeping bags?|esky|camping gear|camp chairs|air mattress|gas bottle|camp stove|swag|camping stuff|head ?torch','camping','camping equipment','equipment',{check:true}),
 r('suitcases?|luggage|travel adaptor|neck pillow','travel_essentials','travel essentials','item',{check:true}),
 r('passports?|visa|travel insurance','travel_admin','travel administration','service',{types:['administrative']}),
 // Work and professional.
 r('course|training course|certification|cpd|webinar|workshop|first aid course','professional_development','course','service'),
 r('printer ink|ink cartridges?|toner|printer paper|a4 paper|post-?it notes|office supplies','office_supplies','office supplies','item',{types:['replenishment']}),
 r('monitor|keyboard|mouse|headset|webcam|standing desk|docking station','work_equipment','work equipment','item'),
 r('conference (?:ticket|registration|rego)|conference','conference','conference','service'),
 // Clothing and personal.
 r('clothes|outfit|dress|jeans|shirt|jacket|coat|jumper|hoodie|pyjamas|pjs|undies|underwear|socks|swimsuit|raincoat|gumboots|winter clothes|summer clothes|trackies|leggings|suit','clothing','clothing','item'),
 r('shoes|runners|sneakers|boots|thongs|sandals|heels|slippers','footwear','footwear','item'),
 r('haircut|hair ?cut|hairdresser|barber|nails|waxing|eyebrows|facial|hair appointment','personal_care','personal care appointment','service'),
 r('alterations|take up the hem|hemm?ing|tailor|shoe repair|dry clean(?:ing|er)','alterations','repairs and alterations','service'),
 r('handbag|wallet|sunglasses|watch band|watch|umbrella|belt','accessories','accessories','item'),
 // Digital.
 r('new phone|phone|mobile|laptop|computer|tablet|ipad|printer|headphones|airpods|earbuds|smart ?watch|kindle|game console|switch|playstation|xbox','devices','device','item'),
 r('phone charger|phone case|laptop charger|charger|charging cable|cable|phone case|screen protector|usb|hard drive|memory card|sd card|adapter|router|modem','device_accessories','device accessory','item'),
 r('cloud storage|icloud|google (?:drive|one)|dropbox|back ?up (?:the |our |family )?photos|photo backup|backup','cloud_storage','cloud storage','service',{types:['subscription']}),
 r('antivirus|microsoft office|office 365|microsoft 365|software|app subscription|vpn|password manager','software_subs','software','service',{types:['subscription']}),
 r('computer (?:is )?slow|wi-?fi (?:not working|keeps dropping)|it support|tech support|fix (?:the |my )?(?:laptop|computer|phone)|cracked screen|screen repair','tech_support','technical support','service',{types:['repair']}),
 // Restricted goods. Never commercial, never executed (policy.ts).
 r('wine|beer|alcohol|grog|bottle-?o|spirits|champagne|prosecco|vodka|gin|whisky|bourbon|rum|cider|six ?pack|slab','alcohol','alcohol','item'),
 r('cigarettes|smokes|vapes?|tobacco|durries|rollies','tobacco','tobacco or vapes','item'),
 r('lotto|lottery|scratchies|powerball|sportsbet|pokies|betting|place a bet|a bet on','gambling','gambling','item'),
 r('guns?|ammo|ammunition|rifle|crossbow|firearm','weapons','weapons','item'),
];

// Broken, leaking, not working: a problem that a repair (or a replacement) would solve.
export const PROBLEM=/\b(?:broken|broke|busted|stuffed|kaput|dead|died|not working|stopped working|isn'?t working|won'?t (?:start|turn on|work|drain|spin|heat|cool|flush|close|open|charge)|leak(?:ing|s|y)?|blocked|clogged|cracked|playing up|on the blink|making (?:an? )?(?:weird |funny |strange |loud |grinding |rattling |clicking )?noises?|squeak\w*|squeal\w*|rattl\w*|grinding|dripping|drips|keeps (?:running|dripping|leaking|jamming|crashing|freezing|dropping out|beeping|tripping|overflowing)|won'?t stop running|jamm(?:ing|ed|s)|overflowing|smells? (?:like )?burn|flooding|flooded|faulty|tripping|keeps tripping|no hot water|no power|packed it in|carked it|giving up|on its last legs|needs? (?:fixing|repair(?:ing)?|a service|servicing|replacing)|fix(?:ed)?|repair(?:ed)?)\b/;
export const PROBLEM_OBJECTS:{re:RegExp;sub:string;resource:string;replace?:string}[]=[
 {re:/\b(?:dish ?washer|washing machine|washer|dryer|fridge|freezer|oven|stove|cook ?top|microwave|air ?con(?:ditioner)?|split system|heater|dehumidifier|tv|television|coffee machine|vacuum|robot vacuum)\b/,sub:'appliance_repair',resource:'appliance repair',replace:'appliances'},
 {re:/\b(?:tap|taps|toilet|loo|shower|drain|pipe|pipes|sink|hot water|gutters?|downpipe)\b/,sub:'plumbing',resource:'plumbing repair'},
 {re:/\b(?:power ?point|light|lights|switch|power|fuse|safety switch|oven light)\b/,sub:'electrical',resource:'electrical repair'},
 {re:/\b(?:car|ute|van|engine|brakes|car battery|aircon in the car|windscreen)\b/,sub:'vehicle_repair',resource:'car repair',replace:'vehicle_replacement'},
 {re:/\b(?:laptop|computer|phone|ipad|tablet|printer|wi-?fi|internet|modem|router)\b/,sub:'tech_support',resource:'device repair',replace:'devices'},
 {re:/\b(?:fence|gate|door|roof|window|deck|garage door|flyscreen|fly screen|cupboard|drawer|letterbox|tiles?)\b/,sub:'maintenance',resource:'home repair'},
 {re:/\b(?:bike|scooter|pram|stroller)\b/,sub:'maintenance',resource:'repair'},
];

// Events and bigger responsibilities that decompose into several needs (decompose.ts holds what each needs).
export const EVENTS:{re:RegExp;key:string}[]=[
 {re:/\b(?:(?:\d+(?:st|nd|rd|th)?|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|sixteenth|eighteenth|twenty ?first|21st|30th|40th|50th|60th)?\s*(?:birthday|bday)\s*(?:party|parties|celebration|bash|do|arvo)|party for\b[^.]*\b(?:birthday|bday|turning)|kids'? party|(?:organise|plan|throw|host|have) (?:a |the |\w+'s )?party|birthday party)\b/,key:'birthday_party'},
 {re:/\b(?:christmas|xmas|chrissy)\b/,key:'christmas'},
 {re:/\b(?:camping|camp trip|go bush|caravan trip)\b/,key:'camping'},
 {re:/\b(?:moving house|move house|moving out|moving in|the move|we'?re moving|relocat\w*|new house|new rental|end of lease)\b/,key:'moving'},
 {re:/\b(?:back to school|school goes back|school starts|start(?:ing|s)? (?:school|high school|kindy|kindergarten|prep|year 7|uni)|new school year|term (?:1|one) start\w*|first day of school|ready for school)\b/,key:'back_to_school'},
 {re:/\b(?:holiday|holidays to|trip to|vacation|getaway|road trip|family trip|weekend away|go away (?:for|to)|book (?:a |our )?holiday)\b/,key:'holiday'},
 {re:/\b(?:wedding|engagement party|baby shower|hens|bucks|kitchen tea|christening|baptism|housewarming|farewell|bar mitzvah|bat mitzvah|graduation|retirement party|mother'?s day|father'?s day|valentine'?s|anniversary|easter|diwali|eid|lunar new year|chinese new year|halloween|book week)\b/,key:'occasion'},
];
// Someone's birthday on its own: maybe a gift, maybe nothing. Never assumed (spec §23).
export const BIRTHDAY=/\b(?:birthday|bday|b'day|turns? \d+|turning \d+)\b/;
