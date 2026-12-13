import {todayISO} from '../domain/dates.ts';
import {z} from 'zod';
import {areaKeys,dayModes,emptyMomentOptions,leadTimeOptions,nudgeToleranceOptions,personRoles,planningDetailOptions,proactiveOptions,rhythmKinds,toneOptions,weekdays,type Area,type DayMode,type Person,type Profile} from '../domain/types.ts';
import {areaLabels} from '../domain/labels.ts';
import {AU_TIMEZONE} from '../domain/dates.ts';
import {stamp,type BearStore} from '../store/store.ts';
import {recordBehaviour} from './behaviour.ts';
import {loadMapSchema} from '../load/loadmap.ts';
import {valuesMapSchema} from '../priority/schema.ts';
import {AI_NOTICE_VERSION} from '../ai/consent.ts';

export {areaLabels,rhythmPresets} from '../domain/labels.ts';
export function defaultProfile(userId:string):Profile{
 return stamp<Profile>(userId,{name:'',onboardingComplete:false,onboardingStep:0,areas:[],people:[],
  pins:{preferences:{reminderLeadTime:'few_days',nudgeTolerance:'gentle',planningDetail:'a_few_steps',proactiveSuggestions:'sometimes',tone:'warm'},interests:[],needs:[],strengths:[]},
  lifeRhythm:{timezone:AU_TIMEZONE,blocks:[]},emptyMoments:[],notification:{pushEnabled:false,quietStartMinute:21*60+30,quietEndMinute:7*60,permission:'unknown'},
  dayMode:null,dayModeSetAt:null,demoOffered:false,revision:1});
}
export async function loadProfile(store:BearStore){const rows=await store.list('profiles',{limit:1});return rows[0]||null;}
export async function ensureProfile(store:BearStore){const existing=await loadProfile(store);if(existing)return existing;return store.insert('profiles',defaultProfile(store.userId));}

const block=z.object({id:z.string().min(1).max(60),kind:z.enum(rhythmKinds),label:z.string().trim().min(1).max(40),days:z.array(z.enum(weekdays)).max(7),startMinute:z.number().int().min(0).max(1439),endMinute:z.number().int().min(0).max(1439),capacity:z.enum(['none','low','some','good'])}).strict();
export const profilePatchSchema=z.object({
 name:z.string().trim().max(40).optional(),
 family:z.array(z.object({name:z.string().trim().min(1).max(40),relation:z.enum(['child','partner','other']),age:z.number().int().min(0).max(120).nullable(),yearLevel:z.string().trim().max(40).nullable(),school:z.string().trim().max(80).nullable(),allergies:z.string().trim().max(160).nullable(),notes:z.string().trim().max(200).nullable()}).strict()).max(12).optional(),
 onboardingComplete:z.boolean().optional(),onboardingStep:z.number().int().min(0).max(20).optional(),
 areas:z.array(z.enum(areaKeys)).max(6).optional(),
 people:z.array(z.object({role:z.enum(personRoles),name:z.string().trim().max(40)}).strict()).max(20).optional(),
 pins:z.object({preferences:z.object({reminderLeadTime:z.enum(leadTimeOptions),nudgeTolerance:z.enum(nudgeToleranceOptions),planningDetail:z.enum(planningDetailOptions),autoSetup:z.boolean().optional(),proactiveSuggestions:z.enum(proactiveOptions),tone:z.enum(toneOptions)}).strict(),interests:z.array(z.string().max(60)).max(20),needs:z.array(z.string().max(60)).max(20),strengths:z.array(z.string().max(60)).max(20)}).strict().optional(),
 lifeRhythm:z.object({timezone:z.string().max(60),blocks:z.array(block).max(40)}).strict().optional(),
 emptyMoments:z.array(z.enum(emptyMomentOptions)).max(7).optional(),
 notification:z.object({pushEnabled:z.boolean(),quietStartMinute:z.number().int().min(0).max(1439),quietEndMinute:z.number().int().min(0).max(1439),permission:z.enum(['unknown','granted','denied'])}).strict().optional(),
 demoOffered:z.boolean().optional(),
 loadMap:loadMapSchema.optional(),
 valuesMap:valuesMapSchema.optional(),
 // When the person finished or skipped the "How Bear works" tour (shown once).
 tourSeenAt:z.string().datetime().nullable().optional(),
 // A first-visit spotlight walk-through finished or skipped (Drop Bear, Lighten Load, Bear Brain…): kept per account.
 spotSeen:z.string().regex(/^[a-z0-9-]{1,40}$/).optional(),
 // Her answer to "Can Bear use AI to read what you give it?" (onboarding, the one-time card, or Settings).
 aiConsent:z.object({on:z.boolean(),at:z.string().datetime()}).strict().optional(),
 // What the person said about offers for a group: only these four groups, only yes or no. Sensitive groups are not storable.
 formFacts:z.object({parentName:z.string().trim().max(80).optional(),phone:z.string().trim().max(40).optional(),email:z.string().trim().max(120).optional(),address:z.string().trim().max(200).optional()}).strict().optional(),
 formFactsAt:z.string().datetime().nullable().optional(),
 eliminationHeld:z.array(z.object({key:z.string().max(200),at:z.string().datetime()}).strict()).max(20).optional(),
 eliminationOff:z.array(z.object({key:z.string().max(200),title:z.string().max(200),at:z.string().datetime()}).strict()).max(50).optional(),
 offerGroups:z.object({staff:z.enum(['yes','no']).optional(),student:z.enum(['yes','no']).optional(),senior:z.enum(['yes','no']).optional(),parent:z.enum(['yes','no']).optional()}).strict().optional(),
 // The weekly note (day 0 = Sunday, minute of the day) and the "today" note on busy days; reminders on by default.
 brief:z.object({on:z.boolean(),weekday:z.number().int().min(0).max(6),minute:z.number().int().min(0).max(1439),today:z.boolean(),todayMinute:z.number().int().min(0).max(1439)}).partial().strict().optional(),
 remindDefault:z.boolean().optional(),
}).strict();
export type ProfilePatch=z.infer<typeof profilePatchSchema>;

export async function saveProfile(store:BearStore,patch:ProfilePatch){
 const profile=await ensureProfile(store);
 const changedRhythm=patch.lifeRhythm&&JSON.stringify(patch.lifeRhythm)!==JSON.stringify(profile.lifeRhythm);
 // Her AI answer is timed by the server, not her device, and every change is kept so it can be shown later what she agreed to.
 let history:Pick<Profile,'aiConsentHistory'>={};
 if(patch.aiConsent){const at=new Date().toISOString();const on=patch.aiConsent.on;patch={...patch,aiConsent:{on,at}};
  if(profile.aiConsent?.on!==on||!profile.aiConsentHistory?.length)history={aiConsentHistory:[...(profile.aiConsentHistory||[]),{on,at,notice:AI_NOTICE_VERSION}].slice(-20)};}
 const {spotSeen,...rest}=patch;const spots=spotSeen?{spotsSeen:{...(profile.spotsSeen||{}),[spotSeen]:new Date().toISOString()}}:{};
 const next=await store.update('profiles',profile.id,{...rest,...history,...spots,revision:profile.revision+1});
 if(patch.areas)await syncAreas(store,patch.areas);
 if(patch.people)await syncPeople(store,patch.people);
 if(changedRhythm)await recordBehaviour(store,'rhythm_changed',{blocks:patch.lifeRhythm!.blocks.length});
 return next;
}
async function syncAreas(store:BearStore,keys:Profile['areas']){
 const existing=await store.list('areas');
 for(const key of keys){const row=existing.find(a=>a.key===key);if(!row)await store.insert('areas',stamp<Area>(store.userId,{key,label:areaLabels[key],archived:false}));else if(row.archived)await store.update('areas',row.id,{archived:false});}
 for(const row of existing)if(!keys.includes(row.key)&&!row.archived&&row.key!=='money')await store.update('areas',row.id,{archived:true});
}
async function syncPeople(store:BearStore,people:Profile['people']){
 const existing=await store.list('people');
 for(const p of people){const row=existing.find(e=>e.role===p.role&&e.name===p.name);if(!row)await store.insert('people',stamp<Person>(store.userId,{role:p.role,name:p.name,archived:false}));else if(row.archived)await store.update('people',row.id,{archived:false});}
 for(const row of existing)if(!people.some(p=>p.role===row.role&&p.name===row.name)&&!row.archived)await store.update('people',row.id,{archived:true});
}
export async function setDayMode(store:BearStore,mode:DayMode|null,now=new Date()){
 const profile=await ensureProfile(store);
 const next=await store.update('profiles',profile.id,{dayMode:mode,dayModeSetAt:mode?now.toISOString():null});
 await recordBehaviour(store,'day_mode_set',{mode},now);return next;
}
export const dayModeSchema=z.object({mode:z.enum(dayModes).nullable()}).strict();
// Day mode is only trusted for the day it was set on.
export function activeDayMode(profile:Profile,todayIso:string):DayMode|null{if(!profile.dayMode||!profile.dayModeSetAt)return null;// Compare in the person's own time zone: a rating made at 9am in Sydney is still 'yesterday' in UTC.
 return todayISO(profile.lifeRhythm.timezone||'Australia/Sydney',new Date(profile.dayModeSetAt))===todayIso?profile.dayMode:null;}
