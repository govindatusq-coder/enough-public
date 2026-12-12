// The "What keeps coming round?" chips (onboarding). Plain data, safe for the browser; lib/bear/understand/routines.ts
// starts them and fills them in later.
import type {Repeat} from '../services/when.ts';

export interface RoutineChip{key:string;label:string;title:string;repeat:Repeat;match:RegExp}
export const ROUTINE_CHIPS:readonly RoutineChip[]=[
 {key:'bins',label:'Bins',title:'Bins out',repeat:'week',match:/\b(?:bins?|rubbish|recycling|green waste)\b/i},
 {key:'lunches',label:'School lunches',title:'School lunches',repeat:'weekday',match:/\blunch(?:es|box(?:es)?)\b/i},
 {key:'meals',label:'Meal planning',title:'Plan the week’s meals',repeat:'week',match:/\b(?:meal|meals|menu|dinners?)\b.*\bplan|\bplan\b.*\b(?:meal|meals|menu|dinners?)\b|\bmeal ?plan/i},
 {key:'laundry',label:'Laundry',title:'Laundry',repeat:'week',match:/\b(?:laundry|washing|sheets|towels)\b/i},
 {key:'sport',label:'Kids’ sport',title:'Kids’ sport',repeat:'week',match:/\b(?:sport|training|netball|footy|football|soccer|swimming|swim|cricket|basketball|dance|ballet|gymnastics|tennis|rugby|hockey|athletics|little athletics|karate|taekwondo)\b/i},
 {key:'bills',label:'Bills',title:'Pay the bills',repeat:'month',match:/\bbills?\b/i},
 {key:'restock',label:'Groceries',title:'Grocery shopping',repeat:'week',match:/\b(?:restock|groceries|grocery|food shop|big shop|weekly shop|top ?up shop|grocery shopping)\b/i},
 {key:'cleaning',label:'Cleaning',title:'Clean the house',repeat:'week',match:/\bclean(?:ing)? (?:the )?(?:house|home|bathrooms?|kitchen|toilets?)\b|\b(?:vacuum(?:ing)?|mop(?:ping)?|housework|tidy up)\b/i},
];
