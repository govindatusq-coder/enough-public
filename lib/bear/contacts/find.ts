// Contacts, the parts the page uses as well as the server: what a saved contact is, the number a dialler needs, and search.
// Pure: no store, no network.
import {DIRECTORY,type DirectoryEntry} from './directory.ts';

export interface SavedContact{id:string;ref:string|null;category:string;label:string;name:string;phone:string|null;note:string|null;updatedAt:string}
// A number is kept as she typed it; only what a dialler needs is used to call it.
export const dialOf=(phone:string|null|undefined)=>{if(!phone)return null;const d=phone.trim().replace(/[^\d+]/g,'').replace(/(?!^)\+/g,'');return /\d{3,}/.test(d)?d:null;};
// Search across the directory and what she saved: "fridge", "power out", "swim", a name she saved, a word in a note.
const words=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/[’']/g,'').replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(w=>w.length>1);
const stem=(w:string)=>w.replace(/(?:ing|ers|er|es|s)$/,'')||w;
export function findContacts(query:string,saved:SavedContact[]):{entries:DirectoryEntry[];own:SavedContact[]}{
 const want=words(query).map(stem);if(!want.length)return {entries:[],own:[]};
 const has=(text:string)=>{const have=words(text).map(stem);return want.every(w=>have.some(h=>h.startsWith(w)));};
 const mine=new Map<string,SavedContact[]>();for(const c of saved)if(c.ref)mine.set(c.ref,[...(mine.get(c.ref)||[]),c]);
 const score=(e:DirectoryEntry)=>{const kept=(mine.get(e.id)||[]).map(c=>`${c.name} ${c.note||''}`).join(' ');
  // What she saved comes first: her "Aqua Kids" before the directory's "Aquarium maintenance".
  return kept&&has(kept)?4:has(e.label)?3:has(`${e.label} ${e.provider||''} ${kept}`)?2:has(`${e.label} ${e.phrase} ${e.provider||''} ${kept}`)?1:has(`${e.category} ${e.label} ${e.phrase} ${kept}`)?0.5:0;};
 const entries=DIRECTORY.map(e=>({e,s:score(e)})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s).map(x=>x.e);
 const own=saved.filter(c=>!c.ref&&has(`${c.label} ${c.name} ${c.note||''} ${c.category}`));
 return {entries,own};
}
