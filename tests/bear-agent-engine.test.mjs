// The agent runtime's deterministic parts: registry, route adapters, goal DAG, critic, mandate guard and watchers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {WORKFLOW_CONTRACTS,WORKFLOW_KEYS,hydrate,DEFAULT_RISK} from '../lib/bear/agent/workflowRegistry.ts';
import {ROUTES} from '../lib/bear/agent/routes.ts';
import {prepareRoute,icsFor} from '../lib/bear/agent/routeAdapters.ts';
import {node,validate,schedule,actionable,addEvidence,invalidate,supersede,setCondition,goalVerified,move,nextEscalation} from '../lib/bear/agent/goals.ts';
import {kitGoal,rescheduleGoal,venueChangeGoal,conditionalGoal,exchangeGoal} from '../lib/bear/agent/goalDecomposer.ts';
import {canTransition,mayVerify,critique,conflictsFor,duplicateOf} from '../lib/bear/agent/deterministicCritic.ts';
import {guard,authorise,fromUserOnly} from '../lib/bear/agent/mandateGuard.ts';
import {newWatch,backoff,dueWatches} from '../lib/bear/agent/backgroundWatcher.ts';
import taskMap from './fixtures/agent/task-map.json' with {type:'json'};
import memberMap from './fixtures/agent/member-map.json' with {type:'json'};

const NOW=new Date('2026-11-24T09:00:00Z');const at=NOW.toISOString();

test('registry: the 20 canonical contracts; every task and member row hydrates from its key, storing only overrides',()=>{
 assert.equal(WORKFLOW_KEYS.length,20);assert.deepEqual(Object.keys(WORKFLOW_CONTRACTS).sort(),[...WORKFLOW_KEYS].sort());
 assert.equal(WORKFLOW_CONTRACTS.S.name,'Source or buy');assert.match(WORKFLOW_CONTRACTS.Y.successEvidence,/Settlement evidence/);
 assert.equal(taskMap.length,1060);assert.equal(memberMap.length,2129);
 for(const r of [...taskMap,...memberMap]){assert.ok(WORKFLOW_CONTRACTS[r.workflowKey],r.id);assert.ok(ROUTES[r.routeKey],r.id+' '+r.routeKey);assert.ok(!('successEvidence' in r),'no copied contract fields');}
 const h=hydrate({workflowKey:'B',routeKey:'C',riskTier:'Moderate',sourceQuote:'reschedule with Gavin'});assert.equal(h.contract.name,'Book or change an arrangement');assert.equal(h.routeKey,'C','workflow and route are separate');
 assert.equal(DEFAULT_RISK.Y,'Heightened');
});

test('route adapters: each button opens a prefilled target; CAL edits one occurrence only; TEL only dials a verified number',()=>{
 for(const k of Object.keys(ROUTES))assert.ok(prepareRoute(k,{title:'x',searchFor:'x',items:['a'],place:'p',date:'2026-12-16',scope:'x',phone:'0400 000 000',phoneSource:'contacts',subject:'s',body:'b',payee:'p',amount:'$1'}),k);
 const c=prepareRoute('C',{to:'',subject:'Rescheduling',body:'Hi Gavin',taskId:'t1'});assert.equal(c.href,'mailto:?subject=Rescheduling&body=Hi%20Gavin');assert.match(c.note,/To is left open/);assert.equal(c.inApp,'/bear/brain/t1?open=compose');
 const cal=prepareRoute('CAL',{title:'Swim pickup at the gym',date:'2026-11-24',time:'16:15',location:'Gym',key:'k'});assert.match(cal.ics,/DTSTART:20261124T161500/);assert.doesNotMatch(cal.ics,/RRULE/,'never a series rule');
 const series=prepareRoute('CAL',{title:'Swim',date:'2026-11-24',series:true});assert.equal(series.href,null);assert.match(series.missing[0],/whole series/);
 assert.equal(prepareRoute('CAL',{title:'Swim',date:null}).missing[0],'a verified date');
 assert.equal(prepareRoute('TEL',{phone:'0400 000 000',phoneSource:'said'}).href,null,'an unverified number is never dialled');assert.equal(prepareRoute('TEL',{phone:'02 9999 0000',phoneSource:'official'}).href,'tel:0299990000');
 assert.match(prepareRoute('MAP',{place:'Harbour Gym'}).href,/destination=Harbour%20Gym/);
 const s=prepareRoute('S',{searchFor:'red scrunchie'});assert.equal(s.verified,false);assert.match(s.href,/tbm=shop/);
 assert.equal(prepareRoute('S',{url:'https://www.kmart.com.au/p/1',urlSource:'research'}).verified,true);
 const y=prepareRoute('Y',{payee:'Energy Co',amount:'$120',reference:'1234'});assert.equal(y.href,null,'Bear never links to a bank');assert.equal(y.fields.reference,'1234');
 const d=prepareRoute('D',{taskId:'t',scope:'Collect the scrunchie from Kmart',checklist:['Order 88'],fallbackDeadline:'2026-11-26T15:00',portalUrl:'https://kmart.com.au/orders'});
 assert.equal(d.delegationPackage.scope,'Collect the scrunchie from Kmart');assert.equal(d.delegationPackage.portalUrl,'https://kmart.com.au/orders');assert.match(d.delegationPackage.acceptanceMeans,/take this part on/);
 assert.equal(icsFor({title:'A',date:'2026-12-16',key:'same'}),icsFor({title:'A',date:'2026-12-16',key:'same'}),'stable UID: a retry is the same event');
});

test('goal DAG: cycles caught; backward scheduling from the cut-off; unknown lead time stays unknown',()=>{
 const bad={id:'g',title:'',endpoint:'',endpoints:['a'],riskTier:'Lower',conditions:{},version:1,log:[],nodes:[node({id:'a',title:'a',workflowKey:'O',routeKey:'O',requires:{kinds:['internal_record'],subject:''},deps:[{on:'b',type:'hard'}]}),node({id:'b',title:'b',workflowKey:'O',routeKey:'O',requires:{kinds:['internal_record'],subject:''},deps:[{on:'a',type:'hard'}]})]};
 assert.equal(validate(bad).ok,false);
 const kit=kitGoal({id:'k',title:'Kit',items:['red scrunchie'],destination:"her dad's",dueAt:'2026-11-26T19:00:00.000Z',deliveryLeadMinutes:null,transitMinutes:30},NOW);
 assert.equal(validate(kit).ok,true);const there=kit.nodes.find(n=>n.id==='red-scrunchie-there');
 assert.equal(there.latestSafeEscalation,'2026-11-26T18:30:00.000Z','due − transit');
 assert.equal(kit.nodes.find(n=>n.id==='red-scrunchie-buy').latestSafeEscalation,null,'delivery time unknown: not guessed');
 const known=kitGoal({id:'k',title:'Kit',items:['ribbon'],destination:'Dad',dueAt:'2026-11-26T19:00:00.000Z',deliveryLeadMinutes:24*60},NOW);
 assert.ok(known.nodes.find(n=>n.id==='ribbon-buy').latestSafeEscalation<'2026-11-26T18:30:00.000Z');
 assert.equal(nextEscalation(kit),'2026-11-26T18:30:00.000Z');
});

test('goal DAG: alternative paths, strict evidence, conditional holds, cascading replan keeps verified work',()=>{
 let kit=kitGoal({id:'k',title:'Kit',items:['black shoes'],destination:"her dad's",dueAt:'2026-11-26T19:00:00.000Z'},NOW);
 // Already there (her report of where they are) satisfies the "have it" alternative; arrival still needs evidence.
 kit=addEvidence(kit,'black-shoes-locate',{kind:'user_report',subject:"at:her dad's",source:'said',at});
 assert.ok(actionable(kit).some(n=>n.id==='black-shoes-there'));
 kit=addEvidence(kit,'black-shoes-there',{kind:'link_opened',subject:"at:her dad's",source:'x',at});assert.notEqual(kit.nodes.find(n=>n.id==='black-shoes-there').state,'verified','opening a link proves nothing');
 kit=addEvidence(kit,'black-shoes-there',{kind:'observer_confirmation',subject:'at:home',source:'dad',at});assert.notEqual(kit.nodes.find(n=>n.id==='black-shoes-there').state,'verified','delivered to the wrong house');
 kit=addEvidence(kit,'black-shoes-there',{kind:'observer_confirmation',subject:"at:her dad's",source:'dad',at});assert.equal(kit.nodes.find(n=>n.id==='black-shoes-there').state,'verified');assert.equal(goalVerified(kit),true);
 assert.throws(()=>move(kit,'black-shoes-buy','verified',at),/verify_needs_evidence/);
 // Conditional: a provisional shift holds both dependants; withdrawn means skipped, never acted on.
 let shift=conditionalGoal({id:'s',title:'If my shift moves',condition:'shift_confirmed',dependants:[{id:'pickup',title:'Tuesday pickup cover',workflowKey:'D',routeKey:'D'},{id:'tyres',title:'Rebook tyres',workflowKey:'B',routeKey:'B'}]},NOW);
 assert.deepEqual(actionable(shift).map(n=>n.id),['trigger']);
 const withdrawn=setCondition(shift,'shift_confirmed','withdrawn',at);assert.deepEqual(withdrawn.nodes.filter(n=>n.state==='skipped').map(n=>n.id).sort(),['pickup','tyres']);
 shift=addEvidence(setCondition(shift,'shift_confirmed','confirmed',at),'trigger',{kind:'provider_confirmation',subject:'roster',source:'roster',at});
 assert.deepEqual(actionable(shift).map(n=>n.id).sort(),['pickup','tyres']);
 // Cascade: the courier fails; only steps after it reopen, the verified shortlist is kept.
 let k2=kitGoal({id:'k',title:'Kit',items:['red scrunchie'],destination:"her dad's",dueAt:'2026-11-26T19:00:00.000Z'},NOW);
 k2=addEvidence(k2,'red-scrunchie-options',{kind:'internal_record',subject:'shortlist:red scrunchie',source:'r',at});
 const {goal:after,reopened}=invalidate(k2,'red-scrunchie-buy',at,'dispatch delayed');
 assert.equal(after.nodes.find(n=>n.id==='red-scrunchie-options').state,'verified');assert.ok(reopened.includes('red-scrunchie-receive'));assert.equal(after.nodes.find(n=>n.id==='red-scrunchie-buy').state,'failed');
 // Correction: blue ribbon replaces red. The bought red item can never close the new requirement.
 k2=addEvidence(k2,'red-scrunchie-buy',{kind:'receipt',subject:'ordered:red scrunchie',source:'shop',at});
 const blue=supersede(k2,'red-scrunchie-there',node({id:'blue-ribbon-there',title:"blue ribbon at her dad's",workflowKey:'K',routeKey:'K',requires:{kinds:['observer_confirmation'],subject:"at:her dad's"}}),at,'school changed it to blue ribbon');
 assert.equal(blue.nodes.find(n=>n.id==='red-scrunchie-buy').state,'verified','the valid receipt is kept');assert.equal(blue.endpoints.includes('blue-ribbon-there'),true);assert.equal(goalVerified(blue),false);
});

test('decomposer: reschedule closes on the calendar, not on the email; EX opt-out branch only when chosen',()=>{
 let r=rescheduleGoal({id:'r',title:'Reschedule',who:'Gavin',boundary:'2026-12-21T00:00:00.000Z'},NOW);
 r=addEvidence(r,'send',{kind:'provider_confirmation',subject:'sent',source:'graph',at});assert.equal(goalVerified(r),false,'email drafting or sending alone does not complete rescheduling');
 r=addEvidence(r,'reply',{kind:'user_report',subject:'slot',source:'her',at});r=addEvidence(r,'record',{kind:'calendar_readback',subject:'slot',source:'graph',at});assert.equal(goalVerified(r),true);
 let ex=exchangeGoal({id:'e',title:'Opt-out notice',teacher:'Ms Lee',cutoff:'2026-11-17T00:00:00.000Z'},NOW);
 ex=addEvidence(ex,'interpret',{kind:'internal_record',subject:'interpretation',source:'bear',at});assert.equal(goalVerified(ex),true,'EX01: an accurate no-action reading closes it');
 assert.ok(!actionable(ex).some(n=>n.id==='draft'),'no invented opt-out');
 const sw=venueChangeGoal({id:'s',title:'Swim',venue:'gym',pickupAt:'2026-11-24T05:15:00.000Z'},NOW);assert.ok(!actionable(sw).some(n=>n.id==='calendar'),'SW02: no edit before the date is verified');
});

test('critic: duplicates within ±48h and by key; overlaps and <20 min transit become conflict flags',()=>{
 const existing=[{id:'e1',title:'Swim pickup',dueAt:'2026-11-24',dueTime:'16:00',minutes:30,location:'Pool'},{id:'e2',title:'Dentist for Leo',dueAt:'2026-11-25',dueTime:'09:00',minutes:30,location:'Smile Dental'}];
 assert.equal(duplicateOf({ref:'s',title:'Swim pickup',dueAt:'2026-11-25'},existing).id,'e1','within 48h');
 assert.equal(duplicateOf({ref:'s',title:'Swim pickup',dueAt:'2026-11-30'},existing),null,'a week later is a new one');
 assert.equal(duplicateOf({ref:'s',title:'Totally different',dueAt:null,key:'K1'},[{id:'x',title:'y',dueAt:null,key:'K1'}]).id,'x');
 const tight=conflictsFor({ref:'n',title:'Library return',dueAt:'2026-11-24',dueTime:'16:40',minutes:15,location:'Library'},existing);assert.equal(tight[0].kind,'tight_transit');assert.equal(tight[0].minutes,10);
 const overlap=conflictsFor({ref:'n',title:'Call with school',dueAt:'2026-11-25',dueTime:'09:15',minutes:20,location:null},existing);assert.equal(overlap[0].kind,'overlap');
 const same=conflictsFor({ref:'n',title:'Pick up',dueAt:'2026-11-24',dueTime:'16:35',minutes:10,location:'Pool'},existing);assert.equal(same.length,0,'same place: no transit needed');
 const r=critique([{ref:'a',title:'Swim pickup',dueAt:'2026-11-24'},{ref:'b',title:'Buy goggles',dueAt:'2026-11-24'},{ref:'c',title:'Buy goggles',dueAt:'2026-11-24'}],existing);
 assert.deepEqual(r.map(x=>x.write),[false,true,false],'a retry inside the same batch is not written twice');
});

test('critic: the state machine never jumps to Verified; evidence must match the commissioned subject',()=>{
 assert.equal(canTransition('captured','verified'),false);assert.equal(canTransition('running','awaiting_evidence'),true);assert.equal(canTransition('verified','captured'),false);
 assert.equal(mayVerify({kinds:['receipt'],subject:'ordered:x'},{kind:'checkout_launched',subject:'ordered:x'}),false);
 assert.equal(mayVerify({kinds:['receipt'],subject:'ordered:x'},{kind:'receipt',subject:'ordered:x'}),true);
 assert.equal(mayVerify({kinds:['observer_confirmation'],subject:"at:Dad's"},{kind:'observer_confirmation',subject:'at:Mum’s'}),false);
});

test('mandate guard: four tiers outside the model; Tier 2 bounds; third-party text grants nothing',()=>{
 const base={workflowKey:'S',routeKey:'S',riskTier:'Moderate',audience:'external',provenance:'bear'};
 assert.equal(guard({workflowKey:'Q',routeKey:'Q',effect:'share',riskTier:'Heightened',audience:'household',privateMaterial:true,provenance:'bear'},[],NOW).decision,'block','Tier 0: GP questions never reach a shared feed by themselves');
 assert.equal(guard({workflowKey:'Q',routeKey:'Q',effect:'share',riskTier:'Heightened',audience:'household',privateMaterial:true,promotedByUser:true,provenance:'user'},[],NOW).tier,3);
 assert.equal(guard({...base,effect:'prepare'},[],NOW).tier,1);assert.equal(guard({...base,effect:'prepare'},[],NOW).decision,'allow');
 const m={id:'m1',source:'user',workflowKey:'S',merchants:['Woolworths'],ceilingCents:4000,address:'1 Home St',substitutions:['brand swap'],expiresAt:'2027-01-01T00:00:00Z'};
 const ok={...base,effect:'external_write',merchant:'Woolworths',amountCents:3800,quotedCents:3600,address:'1 Home St'};
 assert.equal(guard(ok,[m],NOW).tier,2);assert.equal(guard(ok,[m],NOW).decision,'allow');
 for(const [bad,why] of [[{merchant:'Coles'},'merchant'],[{amountCents:4100},'limit'],[{address:'2 Other Rd'},'address'],[{substitution:'different size'},'substitution'],[{amountCents:3990,quotedCents:3500},'10%']]){
  const d=guard({...ok,...bad},[m],NOW);assert.equal(d.tier,3,why);assert.match(d.reasons.join(' '),new RegExp(why==='10%'?'10%':why));}
 assert.equal(guard(ok,[{...m,expiresAt:'2026-01-01T00:00:00Z'}],NOW).tier,3,'expired');assert.equal(guard(ok,[{...m,revokedAt:at}],NOW).tier,3,'revoked');
 assert.equal(guard(ok,[{...m,source:'third_party_text'}],NOW).tier,3,'a school PDF is never a grant');assert.equal(fromUserOnly([{...m,source:'third_party_text'}]).length,0);
 assert.equal(guard({workflowKey:'C',routeKey:'C',effect:'external_message',riskTier:'Moderate',audience:'external',recipient:{name:'Gavin',household:false},provenance:'user'},[m],NOW).tier,3);
 assert.equal(guard({workflowKey:'Y',routeKey:'Y',effect:'payment',riskTier:'Heightened',audience:'external',provenance:'user'},[],NOW).tier,3);
 assert.equal(guard({workflowKey:'X',routeKey:'X',effect:'irreversible',riskTier:'Heightened',audience:'external',provenance:'user'},[],NOW).tier,3);
 assert.equal(authorise(guard({workflowKey:'Y',routeKey:'Y',effect:'payment',riskTier:'Heightened',audience:'external',provenance:'user'},[],NOW),false).ok,false);
});

test('watchers: due ones only; follow-ups back off and always land before the latest safe escalation',()=>{
 const w=newWatch({kind:'await_reply',nodeId:'reply',nextCheckAt:at,latestSafeEscalation:'2026-11-26T09:00:00Z',retryBudget:3,timezone:'Australia/Sydney',watcher:'bear',dataAccess:false});
 assert.equal(dueWatches([w],NOW).length,1);assert.equal(dueWatches([w],new Date(NOW.getTime()-1000)).length,0);
 const b1=backoff(w,NOW);assert.equal(b1.nextCheckAt,'2026-11-25T09:00:00.000Z');
 const b2=backoff(b1,new Date(b1.nextCheckAt));assert.ok(b2.nextCheckAt<='2026-11-26T07:00:00.000Z','before the fallback expires');
 assert.equal(backoff(backoff(b2,NOW),NOW).status,'expired','bounded');
});
