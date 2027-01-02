'use client';
// Bear Brain → Contacts: the numbers a household needs, in one place. Public services (Triple Zero, Energex, SES…) with
// where each number came from; slots for her own (the plumber, the swim school, the neighbour with the spare key); and
// any of her own. What she adds is private to her. Tapping a number opens her phone's dialler; Bear never calls anyone.
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {apiGet,apiSend} from '@/lib/bear/client';
import {formatAU} from '@/lib/bear/domain/dates';
import {CATEGORIES,DIRECTORY,type DirectoryEntry} from '@/lib/bear/contacts/directory';
import {dialOf,findContacts,type SavedContact} from '@/lib/bear/contacts/find';
import {ErrorCard,Skeleton} from '@/components/bear/ui';
import {Icon} from '@/components/bear/v2';

const hostOf=(u:string)=>{try{return new URL(u).hostname.replace(/^www\./,'');}catch{return u;}};
const byCat=new Map<string,DirectoryEntry[]>(CATEGORIES.map(c=>[c,DIRECTORY.filter(e=>e.category===c)]));
type CirclePerson=import('@/lib/bear/people/circle').CirclePerson;
const GROUPS:[CirclePerson['group'],string][]=[['family','Family'],['friends','Friends'],['work','Work'],['other','Others']];
const REL:Record<string,string>={child:'Your child',partner:'Your partner',parent:'Your parent',family:'Family'};
const relOf=(p:CirclePerson)=>{const r=p.relation;if(!r||r.toLowerCase()===p.name.toLowerCase()||p.name.toLowerCase()===`my ${r}`)return null;return REL[r]||r.charAt(0).toUpperCase()+r.slice(1);};

// People in her life: worked out from what she has told Bear, each with the jobs about them. Tap a person for their jobs.
function People({people,onHide}:{people:CirclePerson[];onHide:(p:CirclePerson)=>void}){
 const [open,setOpen]=useState<string|null>(null);
 if(!people.length)return null;
 return <section className="v2-card ppl-card" aria-labelledby="ppl-h"><h2 id="ppl-h" className="v2-h2">People in your life</h2>
  <p className="faint small ppl-note">From what you’ve told Bear. Only you can see this.</p>
  {GROUPS.map(([g,label])=>{const ps=people.filter(p=>p.group===g);if(!ps.length)return null;
   return <div key={g} className="ppl-group"><h3 className="ppl-gh">{label}</h3><ul className="v2-plist">{ps.map(p=>{const isOpen=open===p.key;const rel=relOf(p);
    return <li key={p.key} className="ppl-row">
     <button type="button" className="ppl-head" aria-expanded={isOpen} onClick={()=>setOpen(isOpen?null:p.key)}>
      <span className="v2-prow-main"><strong>{p.name}</strong>{rel&&<span>{rel}</span>}</span>
      <span className="ppl-count">{p.jobs.length?`${p.jobs.length} ${p.jobs.length===1?'job':'jobs'}`:'No jobs'}</span>
      <span className={`v2-chev${isOpen?' down':''}`} aria-hidden="true">{Icon.chevron()}</span>
     </button>
     {isOpen&&<div className="ppl-jobs">
      {p.jobs.length?<ul>{p.jobs.map(j=><li key={j.id}><Link href={`/bear/brain/${j.id}`}>{j.title}</Link></li>)}</ul>:<p className="faint small">Nothing on your list for {p.name} right now.</p>}
      {p.doneCount>0&&<p className="faint small">{p.doneCount} done lately.</p>}
      <button type="button" className="link-btn small" onClick={()=>onHide(p)}>Not a person? Remove</button>
     </div>}
    </li>;})}</ul></div>;})}
 </section>;
}

function Call({phone,label}:{phone:string|null;label:string}){const d=dialOf(phone);if(!d)return null;
 return <a className="lp-btn ct-call" href={`tel:${d}`} aria-label={`Call ${label}, ${phone}`}>{Icon.phone(16)}<span>{phone}</span></a>;}

function ContactForm({entry,contact,category,onSaved,onCancel}:{entry?:DirectoryEntry|null;contact?:SavedContact|null;category?:string|null;onSaved:(c:SavedContact[],said:string)=>void;onCancel:()=>void}){
 const own=!entry&&!contact?.ref;
 const [label,setLabel]=useState(contact?.label||'');const [name,setName]=useState(contact?.name||'');const [phone,setPhone]=useState(contact?.phone||'');const [note,setNote]=useState(contact?.note||'');
 const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);const first=useRef<HTMLInputElement>(null);
 useEffect(()=>{first.current?.focus();},[]);
 const save=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setErr(null);
  try{const r=await apiSend<{saved:SavedContact[]}>('/api/bear/contacts',{action:'save',id:contact?.id||null,ref:entry?.id||contact?.ref||null,category:own?(contact?.category||category||null):null,label:own?label:null,name,phone:phone||null,note:note||null});
   onSaved(r.saved,contact?'Saved.':`Added to ${own?label||'your contacts':entry?.label||'your contacts'}.`);}
  catch(x){setErr((x as Error).message);}finally{setBusy(false);}};
 return <form className="ct-form" onSubmit={save}>
  {own&&<div className="field"><label htmlFor="ct-label">What kind of contact</label><input id="ct-label" ref={first} value={label} maxLength={60} onChange={e=>setLabel(e.target.value)} placeholder="Dog groomer, Lily’s coach…" required/></div>}
  <div className="field"><label htmlFor="ct-name">Name</label><input id="ct-name" ref={own?undefined:first} value={name} maxLength={80} onChange={e=>setName(e.target.value)} placeholder={entry?`Your ${entry.label.toLowerCase()}`:'Who it is'} autoComplete="off"/></div>
  <div className="field"><label htmlFor="ct-phone">Phone</label><input id="ct-phone" type="tel" inputMode="tel" value={phone} maxLength={30} onChange={e=>setPhone(e.target.value)} placeholder="0412 345 678" autoComplete="off"/></div>
  <div className="field"><label htmlFor="ct-note">Note (optional)</label><input id="ct-note" value={note} maxLength={200} onChange={e=>setNote(e.target.value)} placeholder="Ask for Sam · after 3 pm"/></div>
  {err&&<p className="small" role="alert" style={{color:'var(--coral)',margin:'8px 2px 0'}}>{err}</p>}
  <div className="ct-form-actions"><button type="submit" className="lp-btn" disabled={busy||(!name.trim()&&!phone.trim())||(own&&!label.trim())}>{busy?'Saving…':'Save'}</button><button type="button" className="lp-btn ghost" onClick={onCancel}>Cancel</button></div>
 </form>;
}

export default function Contacts(){
 const router=useRouter();
 const [saved,setSaved]=useState<SavedContact[]|null>(null);const [err,setErr]=useState<string|null>(null);
 const [q,setQ]=useState('');const [open,setOpen]=useState<Record<string,boolean>>({[CATEGORIES[0]]:true});
 const [editing,setEditing]=useState<string|null>(null);const [toast,setToast]=useState<{text:string;key:number}|null>(null);
 const [people,setPeople]=useState<CirclePerson[]>([]);
 useEffect(()=>{apiGet<{people:CirclePerson[]}>('/api/bear/people').then(r=>setPeople(r.people)).catch(()=>{/* the list shows without it */});},[]);
 const load=useCallback(()=>apiGet<{saved:SavedContact[]}>('/api/bear/contacts').then(r=>{setSaved(r.saved);setErr(null);})
  .catch(e=>{const x=e as {status?:number;message:string};if(x.status===401)router.replace('/bear/signin');else setErr(x.message);}),[router]);
 useEffect(()=>{load();},[load]);
 const say=(text:string)=>{setToast({text,key:Date.now()});setTimeout(()=>setToast(t=>t&&Date.now()-t.key>=3000?null:t),3200);};
 const done=(list:SavedContact[],text:string)=>{setSaved(list);setEditing(null);say(text);};
 const hide=async(p:CirclePerson)=>{try{const r=await apiSend<{people:CirclePerson[]}>('/api/bear/people',{hide:p.key});setPeople(r.people);say(`Removed ${p.name}.`);}catch(e){say((e as Error).message);}};
 const remove=async(c:SavedContact)=>{try{const r=await apiSend<{saved:SavedContact[]}>('/api/bear/contacts',{action:'remove',id:c.id});done(r.saved,`Removed ${c.name||c.label}.`);}catch(e){say((e as Error).message);}};
 const mine=useMemo(()=>{const m=new Map<string,SavedContact[]>();for(const c of saved||[]){const k=c.ref||`own:${c.category}`;m.set(k,[...(m.get(k)||[]),c]);}return m;},[saved]);
 const found=useMemo(()=>q.trim()?findContacts(q,saved||[]):null,[q,saved]);
 if(err&&!saved)return <main id="main" className="bear-screen"><ErrorCard message={err} retry={load}/></main>;
 if(!saved)return <main id="main" className="bear-screen"><Skeleton/></main>;

 const savedRow=(c:SavedContact)=><li key={c.id} className="ct-saved">
  {editing===c.id?<ContactForm contact={c} entry={null} onSaved={done} onCancel={()=>setEditing(null)}/>:<div className="ct-row">
   <span className="v2-prow-main"><strong>{c.name||c.label}</strong><span>{[c.name?c.label:null,c.note].filter(Boolean).join(' · ')}</span></span>
   <Call phone={c.phone} label={c.name||c.label}/>
   <button type="button" className="routine-edit" aria-label={`Change ${c.name||c.label}`} onClick={()=>setEditing(c.id)}>✎</button>
  </div>}
  {editing===c.id&&<button type="button" className="link-btn small ct-remove" onClick={()=>remove(c)}>Remove this contact</button>}
 </li>;
 const entryRow=(e:DirectoryEntry)=>{const have=mine.get(e.id)||[];const adding=editing===`add:${e.id}`;
  return <li key={e.id} className="ct-entry">
   <div className="ct-row">
    <span className="v2-prow-main"><strong>{e.label}</strong><span>{e.phrase}</span>
     {e.kind!=='template'&&<span className="ct-source">{[e.scope&&e.scope!=='AU'?e.scope:null,e.url?<a key="s" href={e.url} target="_blank" rel="noopener noreferrer">{e.kind==='link'?`Open ${hostOf(e.url)}`:hostOf(e.url)}</a>:null,e.checked&&e.kind==='phone'?`checked ${formatAU(e.checked,'short')}`:null].filter(Boolean).flatMap((x,i)=>i?[' · ',x]:[x])}</span>}
    </span>
    {e.kind==='phone'&&<Call phone={e.phone} label={e.provider||e.label}/>}
    {e.kind==='template'&&!adding&&<button type="button" className="lp-btn ghost ct-add" aria-label={`Add ${e.label}`} onClick={()=>setEditing(`add:${e.id}`)}>{have.length?'Add another':'Add'}</button>}
   </div>
   {have.length>0&&<ul className="v2-plist ct-mine">{have.map(savedRow)}</ul>}
   {adding&&<ContactForm entry={e} onSaved={done} onCancel={()=>setEditing(null)}/>}
  </li>;};
 const ownOf=(c:string)=>mine.get(`own:${c}`)||[];
 const count=(c:string)=>(byCat.get(c)||[]).reduce((n,e)=>n+(mine.get(e.id)?.length||0),0)+ownOf(c).length;

 return <main id="main" className="bear-screen v2-screen brain-screen contacts-screen">
  <p style={{margin:'2px 0 0'}}><Link href="/bear/brain" className="link-btn small">‹ Bear Brain</Link></p>
  <header className="v2-brain-head">
   <span className="v2-brain-icon ct-icon" aria-hidden="true">{Icon.phone(26)}</span>
   <div className="v2-brain-titles"><h1>Contacts</h1><p>The people in your life, and the numbers your household needs. What you add is private to you.</p></div>
  </header>
  <div className="field ct-search"><label htmlFor="ct-q" className="sr-only">Search contacts</label>
   <input id="ct-q" type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder="Search: fridge, power out, swimming…" autoComplete="off" enterKeyHint="search"/></div>
  <p className="ct-urgent small">In danger or a life is at risk? <a href="tel:000"><b>Call 000</b></a>.</p>
  {found?<section className="v2-card" aria-label="Search results">
   {found.own.length+found.entries.length?<ul className="v2-plist">{found.own.map(savedRow)}{found.entries.slice(0,40).map(entryRow)}</ul>
    :<p className="faint" style={{padding:'4px 4px 10px'}}>Nothing matches “{q.trim()}”. Try another word, or add it as your own under a category.</p>}
  </section>:<>
   <People people={people} onHide={hide}/>
   {saved.length>0&&<section className="v2-card" aria-labelledby="ct-saved-h"><h2 id="ct-saved-h" className="v2-h2">Your contacts ({saved.length})</h2>
    <ul className="v2-plist">{[...saved].sort((a,b)=>(a.name||a.label).localeCompare(b.name||b.label)).map(savedRow)}</ul></section>}
   <h2 className="v2-h2 v2-h2-out">By kind</h2>
   {CATEGORIES.map(c=>{const isOpen=!!open[c];const n=count(c);return <section key={c} className="v2-cat ct-cat" style={{['--cat' as string]:c===CATEGORIES[0]?'#FFE9DE':'rgba(255,255,255,.7)'}}>
    <button type="button" className="v2-cat-head" aria-expanded={isOpen} onClick={()=>setOpen(o=>({...o,[c]:!o[c]}))}>
     <span className="v2-cat-title">{c}</span>{n>0&&<span className="v2-cat-count" aria-label={`${n} saved`}>{n}</span>}<span className={`v2-chev${isOpen?' down':''}`} aria-hidden="true">{Icon.chevron()}</span>
    </button>
    {isOpen&&<ul className="v2-plist ct-list">{(byCat.get(c)||[]).map(entryRow)}
     {ownOf(c).map(savedRow)}
     <li className="ct-entry">{editing===`own:${c}`?<ContactForm category={c} onSaved={done} onCancel={()=>setEditing(null)}/>
      :<button type="button" className="link-btn small ct-own" onClick={()=>setEditing(`own:${c}`)}>+ Add your own</button>}</li>
    </ul>}
   </section>;})}
   <p className="faint small" style={{margin:'16px 6px 8px'}}>Public numbers show where they came from and when they were checked. Bear never calls, texts or shares anyone from here: tapping a number opens your phone.</p>
  </>}
  {toast&&<div key={toast.key} className="undo-toast glass-strong" role="status"><span>{toast.text}</span></div>}
 </main>;
}
