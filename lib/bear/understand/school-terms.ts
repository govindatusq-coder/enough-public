// School terms: so a school-day routine (school lunches) skips the holidays. Plain data, safe for the browser.
// Only official dates are held here, copied from each state education department's own page (students' first to last day,
// inclusive), with the page and the day it was read. Nothing is guessed: a state or year not listed has no terms here, and
// the routine falls back to every weekday until the person adds their school's dates themselves.
// Catholic schools usually follow their state's terms, but can differ by a day or two: the label says to check.
// Independent schools set their own dates, so they are entered by the person. Single pupil-free days inside a term are not
// listed here: the school's own calendar has those.

import {addDays} from '../domain/dates.ts';

export type AuState='QLD'|'NSW'|'VIC'|'WA'|'TAS'|'SA'|'ACT'|'NT';
export const AU_STATES:readonly AuState[]=['QLD','NSW','VIC','WA','TAS','SA','ACT','NT'];
export interface Term{start:string;end:string}
export interface StateTerms{state:AuState;source:string;read:string;note?:string;terms:Term[]}

const READ='2026-12-12';
export const STATE_TERMS:Partial<Record<AuState,StateTerms>>={
 QLD:{state:'QLD',read:READ,source:'https://education.qld.gov.au/about-us/calendar/term-dates',terms:[
  {start:'2026-01-27',end:'2026-04-02'},{start:'2026-04-20',end:'2026-06-26'},{start:'2026-07-13',end:'2026-09-18'},{start:'2026-10-06',end:'2026-12-11'},
  // 2027: https://education.qld.gov.au/about-us/calendar/future-dates
  {start:'2027-01-27',end:'2027-03-25'},{start:'2027-04-12',end:'2027-06-25'},{start:'2027-07-12',end:'2027-09-17'},{start:'2027-10-05',end:'2027-12-10'}]},
 NSW:{state:'NSW',read:READ,source:'https://education.nsw.gov.au/schooling/calendars/future-and-past-nsw-term-and-vacation-dates',
  note:'Eastern division, students’ days (school development days left out). Western division schools start term 1 a week later.',terms:[
  // 2026: https://education.nsw.gov.au/schooling/calendars/2026
  {start:'2026-02-02',end:'2026-04-02'},{start:'2026-04-22',end:'2026-07-03'},{start:'2026-07-21',end:'2026-09-25'},{start:'2026-10-13',end:'2026-12-17'},
  {start:'2027-02-03',end:'2027-04-09'},{start:'2027-04-29',end:'2027-07-02'},{start:'2027-07-20',end:'2027-09-24'},{start:'2027-10-11',end:'2027-12-17'}]},
 VIC:{state:'VIC',read:READ,source:'https://www.vic.gov.au/school-term-dates-and-holidays-victoria',note:'Term 1 from the day students start in government schools.',terms:[
  {start:'2026-01-28',end:'2026-04-02'},{start:'2026-04-20',end:'2026-06-26'},{start:'2026-07-13',end:'2026-09-18'},{start:'2026-10-05',end:'2026-12-18'},
  {start:'2027-01-28',end:'2027-03-25'},{start:'2027-04-12',end:'2027-06-25'},{start:'2027-07-12',end:'2027-09-17'},{start:'2027-10-04',end:'2027-12-17'}]},
 WA:{state:'WA',read:READ,source:'https://www.education.wa.edu.au/future-term-dates',terms:[
  {start:'2026-02-02',end:'2026-04-02'},{start:'2026-04-20',end:'2026-07-03'},{start:'2026-07-20',end:'2026-09-25'},{start:'2026-10-12',end:'2026-12-17'},
  {start:'2027-02-01',end:'2027-04-09'},{start:'2027-04-27',end:'2027-07-02'},{start:'2027-07-19',end:'2027-09-24'},{start:'2027-10-11',end:'2027-12-16'}]},
 TAS:{state:'TAS',read:READ,source:'https://www.decyp.tas.gov.au/learning/term-dates/',note:'Colleges set their own finishing dates.',terms:[
  {start:'2026-02-05',end:'2026-04-17'},{start:'2026-05-04',end:'2026-07-10'},{start:'2026-07-27',end:'2026-10-02'},{start:'2026-10-19',end:'2026-12-18'},
  {start:'2027-02-04',end:'2027-04-09'},{start:'2027-04-26',end:'2027-07-02'},{start:'2027-07-19',end:'2027-09-24'},{start:'2027-10-11',end:'2027-12-16'}]},
};

// The state from the saved time zone, where the zone names one state. Australia/Sydney is also used in the ACT, so it is
// only a first guess, shown to the person to change.
const TZ_STATE:Record<string,AuState>={'Australia/Brisbane':'QLD','Australia/Lindeman':'QLD','Australia/Sydney':'NSW','Australia/Melbourne':'VIC',
 'Australia/Perth':'WA','Australia/Hobart':'TAS','Australia/Adelaide':'SA','Australia/Broken_Hill':'NSW','Australia/Darwin':'NT','Australia/Canberra':'ACT','Australia/ACT':'ACT'};
export const stateFromTimezone=(tz:string|null|undefined):AuState|null=>tz?TZ_STATE[tz]||null:null;

// A school's name sometimes says what kind it is ("St Mary's" is usually Catholic, "… State School" is a state school).
// Only a suggestion, shown first; the person chooses.
export type SchoolSystem='state'|'catholic'|'independent'|'every';
export function systemFromName(name:string|null|undefined):SchoolSystem|null{
 if(!name)return null;
 if(/\b(?:catholic|st\.?|saint|our lady|sacred heart|holy (?:family|spirit|cross|name|trinity)|marist|mercy|christian brothers|good shepherd|mary mackillop|ss\.? peter)\b/i.test(name))return 'catholic';
 if(/\b(?:state (?:school|high|primary)|public school|government school|state college|state high school|primary school|high school|secondary college)\b/i.test(name)&&!/\b(?:grammar|anglican|lutheran|college of|ladies|boys|girls|steiner|montessori|adventist|baptist|uniting|islamic|jewish)\b/i.test(name))return 'state';
 if(/\b(?:grammar|anglican|lutheran|steiner|montessori|adventist|baptist|uniting|islamic|jewish|independent)\b/i.test(name))return 'independent';
 return null;
}

export const termsOf=(state:AuState|null|undefined):Term[]=>state?STATE_TERMS[state]?.terms||[]:[];
// Whether the dates held reach this day at all: the whole school years they cover, plus the summer holidays just before the
// first term (someone adding next year's dates in December). After the last listed term, Bear can't tell holidays from term.
export const covered=(terms:readonly Term[],date:string)=>{
 if(!terms.length)return false;const first=terms[0].start,last=terms[terms.length-1].end;
 const from=[first.slice(0,4)+'-01-01',addDays(first,-70)].sort()[0];
 return date>=from&&date<=last.slice(0,4)+'-12-31';
};
export const inTerm=(terms:readonly Term[],date:string)=>terms.some(t=>date>=t.start&&date<=t.end);
