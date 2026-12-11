// The five kinds of mental load, and which one each thing she drops is. The kind decides what Bear does with it:
//  reactive      "something needs doing"            → capture it and get it done (Give it to Bear prepares it)
//  recurring     "I have to keep doing this"         → learn the routine (her every day / week / month)
//  anticipatory  "something will need doing soon"    → get it ready ahead of time
//  informational "I need to remember this"           → keep it and answer when she asks (facts.ts), never a to-do
//  coordinative  "I need someone else to do this"    → hand it over and follow up (Share Bear)
// Worked out from what Bear already knows about a job, so it holds for jobs added before this existed too.
import type {Task} from '../domain/types.ts';
import {addDays} from '../domain/dates.ts';

export type LoadType='reactive'|'recurring'|'anticipatory'|'informational'|'coordinative';
export const LOAD_TYPES:LoadType[]=['reactive','recurring','anticipatory','informational','coordinative'];

const REPEATS=/\b(?:every|each)\s+(?:day|morning|night|evening|week|weekend|fortnight|month|term|year|mon|tue|wed|thu|fri|sat|sun)\w*|\b(?:daily|nightly|weekly|fortnightly|monthly|quarterly|yearly|annually)\b/i;
const RECURRING_LABELS=['D20','D21','D22','K19'];   // fixed, flexible or irregular recurrence; implied routine
const HANDED_LABELS=['B04','E02','E07','E08','E15','C17'];  // delegation, partner-owned, proposed or requested hand-over, delegation

type LoadInput=Pick<Task,'title'|'dueAt'>&Partial<Pick<Task,'repeat'|'understood'|'sorted'|'delegation'|'sharedOut'>>;

/** Which kind of load a job is, as of `today` (YYYY-MM-DD). Anticipatory means dated more than three days out. */
export function loadOf(t:LoadInput,today:string):LoadType{
 const labels=t.understood?.labels||[];const words=`${t.title} ${t.sorted?.originalInput||''}`;
 const owner=t.understood?.owner;
 if(t.delegation||t.sharedOut||owner&&owner.kind!=='child'||labels.some(l=>HANDED_LABELS.includes(l)))return 'coordinative';
 if(t.repeat||labels.some(l=>RECURRING_LABELS.includes(l))||REPEATS.test(words))return 'recurring';
 if(t.dueAt&&t.dueAt.slice(0,10)>addDays(today,3))return 'anticipatory';
 return 'reactive';
}
