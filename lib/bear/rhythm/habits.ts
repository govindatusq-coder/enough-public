// Daily habits: things she means to do every day or night ("Go to bed on time for 2027", "Drink more water", "Take my
// vitamins"). They're routines, not one-off jobs, so Bear offers "Every night" / "Every day" with one tap. Rules only.
// Daily chores (dishes, feeding the cat) are deliberately not here: asking about those every time would be nagging.
import type {Repeat} from '../services/when.ts';

export interface Habit{id:string;suggest:Repeat;when:'morning'|'evening'|null}
const HABITS:{id:string;re:RegExp;when:'morning'|'evening'|null}[]=[
 {id:'bedtime',when:'evening',re:/\b(?:go(?:ing)? to bed|get(?:ting)? to bed|bed ?time|in bed by|lights out|sleep (?:earlier|more|on time|by)|get (?:more|enough|better) sleep|early nights?|wind(?:ing)? down|screens? off|phone (?:away|off|down) (?:by|at|before))\b/i},
 {id:'water',when:null,re:/\b(?:drink (?:more |enough |\d+ ?(?:l|litres?|liters?|glasses) (?:of )?)?water|stay hydrated|hydrat(?:e|ion))\b/i},
 {id:'vitamins',when:'morning',re:/\btake (?:my |the )?(?:vitamins|supplements|tablets|pills|meds|medication|iron|fish oil|magnesium)(?: (?:every|each) (?:day|morning|night)| daily)?$/i},
 {id:'move',when:null,re:/\b(?:exercise (?:more|daily|every day)|move more|daily walk|walk (?:every day|daily|10,?000 steps)|10,?000 steps|stretch(?:ing)? (?:every|each|daily)|do my stretches|daily stretch)\b/i},
 {id:'mind',when:null,re:/\b(?:meditat(?:e|ion)|journal(?:ling|ing)?|gratitude|mindfulness|breathing exercises?)\b/i},
 {id:'read',when:'evening',re:/\bread (?:before bed|every (?:day|night)|more|each night|nightly)\b/i},
 {id:'care',when:'evening',re:/\b(?:floss(?:ing)?|skin ?care|night(?:time)? routine|morning routine)\b/i},
];
// A one-off said about a habit ("go to bed early tonight", "for the flight") isn't a habit.
const ONE_NIGHT=/\b(?:tonight|tomorrow|this (?:week|weekend)|on (?:mon|tues|wednes|thurs|fri|satur|sun)day|before the (?:trip|flight|exam|race)|for the (?:trip|flight|exam|race))\b/i;

/** The daily habit a job is, or null. */
export function habitOf(text:string):Habit|null{
 if(ONE_NIGHT.test(text))return null;
 for(const h of HABITS)if(h.re.test(text))return {id:h.id,suggest:'day',when:h.when};
 return null;
}
