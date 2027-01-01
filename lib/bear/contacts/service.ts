// Contacts in Bear Brain: the household's own numbers (the plumber, the swim school, the neighbour with the spare key),
// kept against the kinds of contact in the directory (lib/bear/contacts/directory.ts), plus any of her own.
// Saved on her profile, private to her. Bear never calls, texts or shares anything from here: a number only opens her
// phone's dialler when she taps it. Nothing is looked up, guessed or filled in for her.
import {z} from 'zod';
import type {BearStore} from '../store/store.ts';
import type {Profile} from '../domain/types.ts';
import {ensureProfile} from '../services/profile.ts';
import {CATEGORIES,directoryById,type DirectoryEntry} from './directory.ts';
import type {SavedContact} from './find.ts';
export {dialOf,findContacts,type SavedContact} from './find.ts';

export const MAX_CONTACTS=300;

const phoneText=z.string().trim().max(30).refine(p=>!p||(/^[\d\s+()\-.]+$/.test(p)&&(p.match(/\d/g)||[]).length>=3&&(p.match(/\d/g)||[]).length<=20),'That doesn’t look like a phone number.');

export const contactInput=z.discriminatedUnion('action',[
 z.object({action:z.literal('save'),id:z.string().uuid().nullable().default(null),ref:z.string().regex(/^C\d{3}$/).nullable().default(null),
  category:z.enum(CATEGORIES).nullable().default(null),label:z.string().trim().max(60).nullable().default(null),
  name:z.string().trim().max(80).default(''),phone:phoneText.nullable().default(null),note:z.string().trim().max(200).nullable().default(null)}).strict(),
 z.object({action:z.literal('remove'),id:z.string().uuid()}).strict(),
]);

export const savedOf=(p:Pick<Profile,'contacts'>)=>(p.contacts||[]) as SavedContact[];

export async function listContacts(store:BearStore){return savedOf(await ensureProfile(store));}

export async function changeContact(store:BearStore,input:z.infer<typeof contactInput>,now=new Date()):Promise<{saved:SavedContact[];contact:SavedContact|null}>{
 const profile=await ensureProfile(store);const list=savedOf(profile);
 if(input.action==='remove'){const saved=list.filter(c=>c.id!==input.id);if(saved.length!==list.length)await store.update('profiles',profile.id,{contacts:saved});return {saved,contact:null};}
 const was=input.id?list.find(c=>c.id===input.id)||null:null;
 if(input.id&&!was)throw Object.assign(new Error('That contact isn’t there any more.'),{status:404});
 const from:DirectoryEntry|null=input.ref?directoryById.get(input.ref)||null:was?.ref?directoryById.get(was.ref)||null:null;
 if(input.ref&&!from)throw Object.assign(new Error('That kind of contact isn’t in the list.'),{status:400});
 const name=input.name.trim();const phone=input.phone?.trim()||null;const note=input.note?.trim()||null;
 if(!name&&!phone)throw Object.assign(new Error('Add a name or a number.'),{status:400});
 // One of her own needs a kind and a category; one from the list takes them from the list.
 const label=from?from.label:(input.label?.trim()||was?.label||'');const category=from?from.category:(input.category||was?.category||null);
 if(!label||!category)throw Object.assign(new Error('Say what kind of contact it is.'),{status:400});
 if(!was&&list.length>=MAX_CONTACTS)throw Object.assign(new Error(`Bear keeps up to ${MAX_CONTACTS} contacts. Remove one to add another.`),{status:400});
 const contact:SavedContact={id:was?.id||crypto.randomUUID(),ref:from?.id||null,category,label,name,phone,note,updatedAt:now.toISOString()};
 const saved=was?list.map(c=>c.id===was.id?contact:c):[...list,contact];
 await store.update('profiles',profile.id,{contacts:saved});
 return {saved,contact};
}

