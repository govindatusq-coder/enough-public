'use client';
import {useState} from 'react';
import {Button} from './ui';
type Arm={arm:string;people:number;planned:number;helped:number;annoyed:number;helpRate:number|null;annoyRate:number|null};
interface Summary{period:{from:string;to:string};
 people:{total:number;proactiveOn:number;notify:Record<string,number>;engagement:Record<string,number>;learnedTime:number;outlookReading:number;outlookOff:number};
 funnel:{planned:number;opened:number;accepted:number;kept:number;done:number;later:number;irrelevant:number;more:number;less:number;openRate:number|null;helpRate:number|null;annoyRate:number|null};
 bySystem:{system:string;name:string;planned:number;helped:number;annoyed:number;helpRate:number|null;annoyRate:number|null}[];
 experiment:{name:string;arms:Arm[];readout:string};
 gifts:{asked:number;searched:number;found:number;failed:number;tokens:{input:number;output:number}};
 changes:Record<string,number>;
 reports?:{wrong:number;dismissed:number;byReason:Record<string,number>;byKind:Record<string,number>};
 capacity?:Cap;
 purchase?:Pie}
type Share={k:number;n:number;rate:number|null;ci95:number[]|null};
type Pie={note:string;people:number;entries:number;withPurchasingNeed:Share;explicitOnly:Share;inferredOnly:Share;multiple:Share;ruledOut:Share;existingBillsOrSales:Share;highConfidence:Share;
 commerciallyEligible:Share;collectivelyEligible:Share;wouldOffer:Share;surfaced:number;byDomain:Record<string,number>;byPrivacy:Record<string,number>;interventionReasons:Record<string,number>;signals:Record<string,number>;corrections:Record<string,number>;invalid:number};
type Desc={n:number;mean:number|null;sd:number|null;median:number|null;ci95:number[]|null};
type Fun={people:number;shown:number;complete:number;incomplete:number;skipped:number;dismissed:number;completionRate:number|null;dismissalRate:number|null;denominator:number;medianSeconds:number|null};
type Cap={note:string;people:number;funnel:Record<string,Fun>;missingItems:Record<string,number>;cci3:Desc&{bins:Record<string,number>;floor:number;ceiling:number};cci1:Desc&{bins:Record<string,number>;floor:number;ceiling:number};
 withinPersonSdCci1:Desc&{people:number};cci1VsCci3SameDay:{n:number;r:number|null};pairedChange:Desc&{negative:number;zero:number;unavailable:Record<string,number>;byFeature:Record<string,Desc>;multiFeatureBundles:number};wpi1:Record<string,number>;ati1:Record<string,number>;notCalculated:string[]}
const f1=(x:number|null|undefined)=>x==null?'–':x.toFixed(1);
const desc=(d:Desc)=>`n ${d.n} · mean ${f1(d.mean)}${d.ci95?` (95% CI ${f1(d.ci95[0])}–${f1(d.ci95[1])})`:''} · median ${f1(d.median)} · SD ${f1(d.sd)}`;
const pct=(x:number|null)=>x===null?'–':`${Math.round(x*100)}%`;
const sh=(x:{k:number;n:number;rate:number|null;ci95:number[]|null})=>`${x.k}/${x.n} (${x.rate===null?'–':`${Math.round(x.rate*100)}%`}${x.ci95?`, 95% CI ${Math.round(x.ci95[0]*100)}–${Math.round(x.ci95[1]*100)}%`:''})`;
const list=(o:Record<string,number>)=>Object.entries(o).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k} ${v}`).join(' · ')||'–';
// Asks for the owner key, then shows the numbers. The key is sent only to this app's own summary address and is not stored.
export function OwnerSummary(){
 const [key,setKey]=useState('');const [days,setDays]=useState(30);const [s,setS]=useState<Summary|null>(null);const [err,setErr]=useState<string|null>(null);const [busy,setBusy]=useState(false);
 async function load(e?:React.FormEvent){e?.preventDefault();setBusy(true);setErr(null);
  try{const r=await fetch(`/api/bear/proactive/summary?days=${days}`,{headers:{Authorization:`Bearer ${key}`},cache:'no-store'});const j=await r.json();
   if(!r.ok)throw new Error(j.error||'That didn’t work.');setS(j as Summary);}catch(x){setErr((x as Error).message);setS(null);}finally{setBusy(false);}}
 const row=(label:string,value:React.ReactNode)=><tr><th scope="row" style={{textAlign:'left',fontWeight:500,paddingRight:12}}>{label}</th><td>{value}</td></tr>;
 return <>
  <form onSubmit={load} className="card" style={{marginTop:12,display:'grid',gap:10}}>
   <label className="ce-field">Owner key (the same one the health check uses)<input type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)}/></label>
   <label className="small">Last <select value={days} onChange={e=>setDays(+e.target.value)}>{[7,30,90,180].map(d=><option key={d} value={d}>{d} days</option>)}</select></label>
   <div className="btn-row"><Button type="submit" className="sm" disabled={busy||!key}>{busy?'Loading…':'Show the numbers'}</Button></div>
   {err&&<p className="note coral" role="alert">{err}</p>}
  </form>
  {s&&<div style={{display:'grid',gap:16,marginTop:16}}>
   <p className="small muted">Counts only, from {new Date(s.period.from).toLocaleDateString('en-AU')} to {new Date(s.period.to).toLocaleDateString('en-AU')}. Nothing here identifies anyone.</p>
   <section className="card"><h2>People</h2><table className="small"><tbody>
    {row('Accounts',s.people.total)}{row('Proactive Help on',s.people.proactiveOn)}{row('How often',list(s.people.notify))}{row('Where they are',list(s.people.engagement))}
    {row('Best time learned',s.people.learnedTime)}{row('Outlook being read',`${s.people.outlookReading} (turned off: ${s.people.outlookOff})`)}</tbody></table></section>
   <section className="card"><h2>What Bear lined up</h2><table className="small"><tbody>
    {row('Notifications lined up',s.funnel.planned)}{row('Opened',`${s.funnel.opened} (${pct(s.funnel.openRate)})`)}
    {row('Helped (yes, kept, already sorted)',`${s.funnel.accepted+s.funnel.kept+s.funnel.done} (${pct(s.funnel.helpRate)})`)}
    {row('Not wanted (not relevant, less like this)',`${s.funnel.irrelevant+s.funnel.less} (${pct(s.funnel.annoyRate)})`)}{row('Not today',s.funnel.later)}{row('More like this',s.funnel.more)}</tbody></table></section>
   <section className="card"><h2>By kind of help</h2>{s.bySystem.length?<table className="small" style={{width:'100%'}}><thead><tr><th style={{textAlign:'left'}}>Kind</th><th>Lined up</th><th>Helped</th><th>Not wanted</th></tr></thead>
    <tbody>{s.bySystem.map(b=><tr key={b.system}><td>{b.name}</td><td style={{textAlign:'center'}}>{b.planned}</td><td style={{textAlign:'center'}}>{pct(b.helpRate)}</td><td style={{textAlign:'center'}}>{pct(b.annoyRate)}</td></tr>)}</tbody></table>:<p className="small muted">Nothing yet.</p>}</section>
   <section className="card"><h2>Timing test</h2><p className="small" style={{marginTop:6}}>{s.experiment.readout}</p>
    <table className="small" style={{width:'100%',marginTop:8}}><thead><tr><th style={{textAlign:'left'}}>Group</th><th>People</th><th>Lined up</th><th>Helped</th><th>Not wanted</th></tr></thead>
    <tbody>{s.experiment.arms.map(a=><tr key={a.arm}><td>{a.arm==='later'?'An hour later':'Usual time'}</td><td style={{textAlign:'center'}}>{a.people}</td><td style={{textAlign:'center'}}>{a.planned}</td><td style={{textAlign:'center'}}>{pct(a.helpRate)}</td><td style={{textAlign:'center'}}>{pct(a.annoyRate)}</td></tr>)}</tbody></table></section>
   <section className="card"><h2>Gift ideas</h2><table className="small"><tbody>
    {row('Asked for',s.gifts.asked)}{row('Searched on the web',`${s.gifts.searched} (found ${s.gifts.found}, failed ${s.gifts.failed})`)}{row('Tokens (measured)',`${s.gifts.tokens.input.toLocaleString()} in · ${s.gifts.tokens.output.toLocaleString()} out`)}</tbody></table></section>
   <section className="card"><h2>Changes people made</h2><table className="small"><tbody>
    {row('Turned on / off',`${s.changes.turnedOn} / ${s.changes.turnedOff}`)}{row('Changed how often',s.changes.notifyChanged)}{row('Stopped calendar reading',s.changes.calendarOff)}
    {row('Corrected / forgot a fact',`${s.changes.factsCorrected} / ${s.changes.factsForgotten}`)}{row('Brought help back',s.changes.helpResumed)}</tbody></table></section>
   {s.reports&&<section className="card"><h2>When Bear got it wrong</h2><p className="small muted">From “Something’s wrong” and “Dismiss” under what Bear prepared. Reasons only, never anyone’s words.</p><table className="small"><tbody>
    {row('Something’s wrong',s.reports.wrong)}{row('Dismissed',s.reports.dismissed)}{row('Why',list(s.reports.byReason))}{row('On what',list(s.reports.byKind))}</tbody></table></section>}
   {s.purchase&&<section className="card"><h2>Buying needs (silent)</h2><p className="small muted">{s.purchase.note} People: {s.purchase.people}. Entries: {s.purchase.entries}.</p><table className="small"><tbody>
    {row('Entries with a buying need',sh(s.purchase.withPurchasingNeed))}{row('Said outright / only implied',`${sh(s.purchase.explicitOnly)} / ${sh(s.purchase.inferredOnly)}`)}{row('More than one need',sh(s.purchase.multiple))}
    {row('Ruled out by her words',sh(s.purchase.ruledOut))}{row('Existing bills or selling',sh(s.purchase.existingBillsOrSales))}{row('High confidence',sh(s.purchase.highConfidence))}
    {row('Commercially eligible / pooling eligible',`${sh(s.purchase.commerciallyEligible)} / ${sh(s.purchase.collectivelyEligible)}`)}{row('Would have offered help (cards off)',`${sh(s.purchase.wouldOffer)} · shown ${s.purchase.surfaced}`)}
    {row('By area',list(s.purchase.byDomain))}{row('Privacy class',list(s.purchase.byPrivacy))}{row('Why no offer',list(s.purchase.interventionReasons))}{row('Signals',list(s.purchase.signals))}
    {row('Her corrections',list(s.purchase.corrections))}{row('Invalid readings',s.purchase.invalid)}</tbody></table></section>}
   {s.capacity&&<section className="card"><h2>Headspace questions</h2><p className="small muted">{s.capacity.note} People: {s.capacity.people}.</p><table className="small"><tbody>
    {Object.entries(s.capacity.funnel).map(([k,f])=>row(k.toUpperCase(),`${f.complete}/${f.denominator} complete (${pct(f.completionRate)}) · dismissed ${pct(f.dismissalRate)} · skipped ${f.skipped} · median ${f.medianSeconds??'–'}s · ${f.people} people`))}
    {row('CCI-3 missing items',list(s.capacity.missingItems))}{row('CCI-3',desc(s.capacity.cci3))}{row('CCI-3 spread',list(s.capacity.cci3.bins))}{row('CCI-1',desc(s.capacity.cci1))}
    {row('Within-person SD (CCI-1)',`${s.capacity.withinPersonSdCci1.people} people · ${desc(s.capacity.withinPersonSdCci1)}`)}{row('CCI-1 ~ CCI-3 same day',`n ${s.capacity.cci1VsCci3SameDay.n} · r ${f1(s.capacity.cci1VsCci3SameDay.r)}`)}
    {row('Paired change (after − before)',`${desc(s.capacity.pairedChange)} · negative ${s.capacity.pairedChange.negative}`)}{row('Unpaired',list(s.capacity.pairedChange.unavailable))}
    {row('By single feature',Object.entries(s.capacity.pairedChange.byFeature).map(([k,d])=>`${k}: n ${d.n}, mean ${f1(d.mean)}`).join(' · ')||'–')}{row('Bundles (several features)',s.capacity.pairedChange.multiFeatureBundles)}
    {row('WPI-1',list(s.capacity.wpi1))}{row('ATI-1',list(s.capacity.ati1))}</tbody></table>
    {s.capacity.notCalculated.map(t=><p key={t} className="small muted">{t}</p>)}</section>}
  </div>}
 </>;
}
