import type {Profile} from '../domain/types.ts';
import type {BearStore} from '../store/store.ts';
// Bear sends what she gives it to the AI service (Anthropic, in the United States) only after she said yes. Not asked yet
// counts as no: Bear then works on its own rules, and nothing she typed, said, photographed or shared leaves for the AI service.
// The version of the wording she agreed to (the AI consent card and the privacy policy of this date).
export const AI_NOTICE_VERSION='ai-2026-12-12';
export const aiConsented=(p:Pick<Profile,'aiConsent'>|null|undefined)=>p?.aiConsent?.on===true;
export async function aiAllowed(store:BearStore){try{const rows=await store.list('profiles',{limit:1});return aiConsented(rows[0] as Profile|undefined);}catch{return false;}}
