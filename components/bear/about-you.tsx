'use client';
// Onboarding's "about you" screens: her work, and who she looks after (partner, children, older family, someone with support
// needs, pets) with their names. Every question says why Bear asks, everything is optional, and it saves to the same places
// Settings uses (the Load Map, her people, Family details), so nothing is asked twice.
import {workFields} from '@/lib/bear/domain/area-learning';
import {useEffect,useState} from 'react';
import {apiGet,apiSend} from '@/lib/bear/client';

const WORK=[{key:'full_time',label:'Full-time'},{key:'part_time',label:'Part-time'},{key:'shift',label:'Shifts or irregular hours'},{key:'study',label:'Studying'},{key:'not_working',label:'Not working right now'},{key:'other',label:'Something else'}] as const;
type Group='partner'|'children'|'older_family'|'support_needs'|'pets';
const GROUPS:{key:Group;label:string;name:string;placeholder:string;many:boolean}[]=[
 {key:'partner',label:'A partner',name:'Their name',placeholder:'e.g. Sam',many:false},
 {key:'children',label:'Children',name:'Child’s name',placeholder:'e.g. Ava',many:true},
 {key:'older_family',label:'Older family',name:'Their name',placeholder:'e.g. Mum',many:true},
 {key:'support_needs',label:'Someone with support needs',name:'Their name',placeholder:'e.g. Leo',many:true},
 {key:'pets',label:'Pets',name:'Pet’s name',placeholder:'e.g. Biscuit (dog)',many:true},
];
const ROLE:Record<Group,'partner'|'child'|'parent'|'family'|'pet'>={partner:'partner',children:'child',older_family:'parent',support_needs:'family',pets:'pet'};
type Person={role:string;name:string};type Family={name:string;relation:'child'|'partner'|'other';age:number|null;yearLevel:string|null;school:string|null;allergies:string|null;notes:string|null};
type Profile={name:string;people?:Person[];family?:Family[];loadMap?:Record<string,unknown>&{workPattern?:{type?:string;field?:string};caringResponsibilities?:string[];household?:Record<string,unknown>}};
type Entry={name:string;age:string};
const band=(age:number)=>age<=4?'0-4':age<=11?'5-11':age<=17?'12-17':'18+';

export function AboutYou({step,onNext}:{step:'work'|'people';onNext:()=>void}){
 const [p,setP]=useState<Profile|null>(null);const [work,setWork]=useState<string|null>(null);const [field,setField]=useState<string|null>(null);const [care,setCare]=useState<Group[]>([]);
 const [names,setNames]=useState<Record<Group,Entry[]>>({partner:[{name:'',age:''}],children:[{name:'',age:''}],older_family:[{name:'',age:''}],support_needs:[{name:'',age:''}],pets:[{name:'',age:''}]});
 const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);
 // Whatever she already told Bear (here before, or in Settings) is filled in, so going back and forth never loses anything.
 useEffect(()=>{apiGet<{profile:Profile}>('/api/bear/profile').then(({profile})=>{setP(profile);setWork(profile.loadMap?.workPattern?.type||null);setField(profile.loadMap?.workPattern?.field||null);
  const people=(profile.people||[]).filter(x=>x.role!=='me'&&x.name);const fam=profile.family||[];
  const by=(g:Group)=>{const rows=people.filter(x=>x.role===ROLE[g]).map(x=>({name:x.name,age:String(fam.find(f=>f.name===x.name)?.age??'')}));return rows.length?rows:[{name:'',age:''}];};
  setNames({partner:by('partner'),children:by('children'),older_family:by('older_family'),support_needs:by('support_needs'),pets:by('pets')});
  const had=(profile.loadMap?.caringResponsibilities||[]).filter((k):k is Group=>['children','older_family','support_needs','pets'].includes(k));
  setCare([...new Set([...had,...GROUPS.filter(g=>people.some(x=>x.role===ROLE[g.key])).map(g=>g.key)])]);}).catch(()=>setP({name:''}));},[]);
 if(!p)return null;
 const toggle=(g:Group)=>{const turningOn=!care.includes(g);setCare(c=>c.includes(g)?c.filter(x=>x!==g):[...c,g]);
  if(turningOn)setTimeout(()=>document.querySelector<HTMLInputElement>(`.ob-group[data-group="${g}"] input`)?.focus(),60);};
 const setEntry=(g:Group,i:number,patch:Partial<Entry>)=>setNames(n=>({...n,[g]:n[g].map((e,k)=>k===i?{...e,...patch}:e)}));
 async function save(next:()=>void){setBusy(true);setErr(null);
  try{
   const lm=p!.loadMap||{domains:{}};
   if(step==='work'){await apiSend('/api/bear/profile',{loadMap:{domains:{},...lm,workPattern:{...(lm.workPattern||{}),...(work?{type:work}:{}),...(field&&work!=='not_working'?{field}:{})}}},'PUT');next();return;}
   const chosen=(g:Group)=>care.includes(g)?names[g].map(e=>({...e,name:e.name.trim().slice(0,40)})).filter(e=>e.name):[];
   const people:Person[]=[{role:'me',name:p!.name||''},...GROUPS.flatMap(g=>chosen(g.key).map(e=>({role:ROLE[g.key],name:e.name})))].filter(x=>x.role==='me'||x.name);
   const kids=chosen('children');const partner=chosen('partner')[0];
   // Family details keep anything she added in Settings (school, allergies) for the same name.
   const old=p!.family||[];const keep=(name:string,relation:Family['relation'],age:number|null):Family=>{const f=old.find(x=>x.name===name);return {name,relation,age:age??f?.age??null,yearLevel:f?.yearLevel??null,school:f?.school??null,allergies:f?.allergies??null,notes:f?.notes??null};};
   const ageOf=(e:Entry)=>{const n=parseInt(e.age,10);return Number.isFinite(n)&&n>=0&&n<=120?n:null;};
   const family=[...(partner?[keep(partner.name,'partner',null)]:[]),...kids.map(k=>keep(k.name,'child',ageOf(k))),...old.filter(f=>f.relation==='other')];
   const shape=[...(care.includes('partner')?['partner']:[]),...(care.includes('children')?['children']:[]),...(care.includes('older_family')||care.includes('support_needs')?['dependants']:[]),...(care.length?[]:['just_me'])];
   const caring=care.filter(g=>g!=='partner');
   await apiSend('/api/bear/profile',{people,family,loadMap:{domains:{},...lm,caringResponsibilities:caring.length?caring:['none'],
    household:{...(lm.household||{}),shape,pets:care.includes('pets'),...(kids.length?{children:kids.map(ageOf).filter((a):a is number=>a!==null).map(a=>({ageBand:band(a)}))}:{})}}},'PUT');
   next();
  }catch(e){setErr((e as Error).message||'That didn’t save. Try again.');}finally{setBusy(false);}}

 if(step==='work')return <section className="ob-q about-you" aria-live="polite">
  <h1 className="ob-h">What does your work look like?</h1>
  <p className="ob-why"><strong>Why Bear asks:</strong> so it plans around when you’re working, and doesn’t suggest things at times you can’t do them.</p>
  <ul className="ob-options" role="radiogroup" aria-label="Your work">{WORK.map(w=><li key={w.key}><button type="button" role="radio" aria-checked={work===w.key} className={`ob-opt${work===w.key?' on':''}`} onClick={()=>setWork(work===w.key?null:w.key)}><span className="ob-tick" aria-hidden="true"/>{w.label}</button></li>)}</ul>
  {/* Optional: the kind of work, so a teacher's "mark year 9 essays" or a tradie's "quote for the Smith reno" goes to Work. */}
  {work!=='not_working'&&<>
   <h2 className="ob-h2">What kind of work? <span className="faint">(optional)</span></h2>
   <p className="ob-why"><strong>Why Bear asks:</strong> so your work things go in Work, not Home.</p>
   <ul className="ob-options" role="radiogroup" aria-label="Kind of work">{workFields.map(w=><li key={w.key}><button type="button" role="radio" aria-checked={field===w.key} className={`ob-opt${field===w.key?' on':''}`} onClick={()=>setField(field===w.key?null:w.key)}><span className="ob-tick" aria-hidden="true"/>{w.label}</button></li>)}</ul>
  </>}
  <button type="button" className="btn coral wide ob-go" disabled={busy} onClick={()=>save(onNext)}>{busy?'One moment…':'Next'}</button>
  {err&&<p className="note coral" role="alert">{err}</p>}
 </section>;

 return <section className="ob-q about-you" aria-live="polite">
  <h1 className="ob-h">Who do you look after?</h1>
  <p className="ob-why"><strong>Why Bear asks:</strong> so it knows whose things are whose. A note about the excursion goes with your child, the vet goes with your dog, and Bear can tell what applies to who.</p>
  <p className="ob-why"><strong>Add their names, if you like:</strong> tick who you look after and type their names in the boxes that open. When you mention someone, Bear knows who you mean. Names stay in your Load Bear and aren’t shared with anyone.</p>
  <ul className="ob-options" role="group" aria-label="Who you look after">{GROUPS.map(g=>{const on=care.includes(g.key);return <li key={g.key}>
   <button type="button" role="checkbox" aria-checked={on} className={`ob-opt${on?' on':''}`} onClick={()=>toggle(g.key)}><span className="ob-tick" aria-hidden="true"/>{g.label}</button>
   {/* Ticking a group opens its name boxes right under it, with the cursor in the first one. */}
   {on&&<fieldset className="ob-group" data-group={g.key}><legend className="sr-only">{g.label}: names</legend>
    {names[g.key].map((e,i)=><div key={i} className="ob-name-row">
     <label className="ob-field">{i===0?g.name:`${g.name.replace('’s name','')} ${i+1}`.replace(/^Their name \d+$/,`Name ${i+1}`)}
      <input aria-label={`${g.name} ${i+1}`} value={e.name} placeholder={g.placeholder} maxLength={40} autoComplete="off" onChange={x=>setEntry(g.key,i,{name:x.target.value})}/></label>
     {g.key==='children'&&<label className="ob-field ob-age">Age<input aria-label={`Age ${i+1}`} inputMode="numeric" value={e.age} placeholder="e.g. 8" maxLength={3} onChange={x=>setEntry(g.key,i,{age:x.target.value.replace(/\D/g,'')})}/></label>}
    </div>)}
    {g.many&&<button type="button" className="ob-add" onClick={()=>setNames(n=>({...n,[g.key]:[...n[g.key],{name:'',age:''}]}))}>+ Add another {g.key==='children'?'child':g.key==='pets'?'pet':'person'}</button>}
    {g.key==='children'&&<p className="tiny muted" style={{margin:'6px 2px 0'}}>Ages help Bear read school notes (which year level is whose).</p>}
   </fieldset>}
  </li>;})}</ul>
  <button type="button" className="btn coral wide ob-go" disabled={busy} onClick={()=>save(onNext)}>{busy?'One moment…':'Next'}</button>
  {err&&<p className="note coral" role="alert">{err}</p>}
 </section>;
}
