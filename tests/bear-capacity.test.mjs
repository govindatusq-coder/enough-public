// Cognitive Capacity Engine: scoring, scheduling, pairing, money arithmetic, employer guard, flags, storage and privacy.
import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreCCI3,scoreCCI1,wpiFraction,cleanAnswers,score,shown,INSTRUMENTS} from '../lib/bear/capacity/instruments.ts';
import {decide,DEFAULT_POLICY} from '../lib/bear/capacity/policy.ts';
import {pairUp,interventionFrom} from '../lib/bear/capacity/recovery.ts';
import {hourlyCost,productivityCost,productivityChange,timeValue,combine,programMetrics,EconError} from '../lib/bear/capacity/economics.ts';
import {aggregateReport,EmployerReportingOff} from '../lib/bear/capacity/employer.ts';
import {calibratedModel,MODEL_REGISTRY} from '../lib/bear/capacity/registry.ts';
import {capacityAnalytics,describe} from '../lib/bear/capacity/analytics.ts';
import {flags} from '../lib/bear/flags.ts';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {recordBehaviour} from '../lib/bear/services/behaviour.ts';
import {capacityStatus,recordAssessment,markPrompt,setPrefs,capacityHistory,deleteAnswers,outcomeFeedback} from '../lib/bear/capacity/service.ts';
import {leaveStudy} from '../lib/bear/study/service.ts';

const D=864e5,at=(base,ms)=>new Date(new Date(base).getTime()+ms).toISOString();

test('CCI-3: every one of the 125 answer combinations scores ((4-o)+(4-i)+r)/12×100, unrounded',()=>{
 for(let o=0;o<=4;o++)for(let i=0;i<=4;i++)for(let r=0;r<=4;r++){const s=scoreCCI3({occupancy:o,interference:i,reserve:r});
  assert.equal(s.status,'complete');assert.equal(s.score,((4-o)+(4-i)+r)/12*100);}
 assert.equal(scoreCCI3({occupancy:4,interference:4,reserve:0}).score,0);     // least room
 assert.equal(scoreCCI3({occupancy:0,interference:0,reserve:4}).score,100);   // most room
 // Reverse scoring: more on her mind = less room.
 assert.ok(scoreCCI3({occupancy:3,interference:1,reserve:2}).score<scoreCCI3({occupancy:1,interference:1,reserve:2}).score);
 assert.equal(scoreCCI3({occupancy:1,interference:2,reserve:2}).score,(3+2+2)/12*100); // 58.333…, not rounded
 assert.equal(shown(58.3333),58);
});
test('CCI-3: a missing or invalid item means incomplete with no score; nothing is imputed',()=>{
 for(const a of [{occupancy:1,interference:2},{interference:2,reserve:2},{occupancy:1,reserve:3},{},{occupancy:1,interference:2,reserve:5},{occupancy:1.5,interference:2,reserve:2},{occupancy:'1',interference:2,reserve:2}])
  assert.deepEqual(scoreCCI3(a),{status:'incomplete',score:null});
 assert.deepEqual(cleanAnswers('cci3',{occupancy:2,interference:9,extra:1}),{occupancy:2});
});
test('CCI-1 = answer × 25; WPI-1 fraction = answer ÷ 10 with reasons kept',()=>{
 for(let r=0;r<=4;r++)assert.equal(scoreCCI1({reserve:r}).score,r*25);
 assert.equal(scoreCCI1({}).status,'incomplete');
 assert.deepEqual(wpiFraction({interference:3}),{fraction:.3,missing:null});
 assert.deepEqual(wpiFraction({interference:'not_working'}),{fraction:null,missing:'not_working'});
 assert.deepEqual(wpiFraction({interference:'prefer_not'}),{fraction:null,missing:'prefer_not'});
 assert.equal(score('ati1',{hours:'3_5'}).status,'complete');assert.equal(score('ati1',{hours:'3_5'}).score,null); // a band, never a number
 for(const def of Object.values(INSTRUMENTS)){assert.equal(def.validation,'candidate_unvalidated');assert.ok(def.version&&def.scoringVersion);}
});

const base='2027-01-04T09:00:00Z';
const P=(o={})=>({now:new Date(base),surface:'lighten_load',enabled:true,marks:[],startedAt:at(base,-30*D),...o});
test('policy: onboarding asks CCI-3 once; turned off, busy and quiet hours ask nothing',()=>{
 assert.equal(decide(P({surface:'onboarding'})).offer,'cci3');
 assert.equal(decide(P({surface:'onboarding',marks:[{instrument:'cci3',at:base,kind:'skipped'}]})).offer,null);
 assert.equal(decide(P({enabled:false})).reason,'turned_off');
 assert.equal(decide(P({busy:true})).reason,'busy');
 assert.equal(decide(P({quiet:{start:21*60,end:7*60,minuteNow:22*60}})).reason,'quiet_hours');
 assert.equal(decide(P({quiet:{start:21*60,end:7*60,minuteNow:12*60}})).offer,'cci1');
 assert.equal(decide(P({surface:'settings'})).offer,null);
});
test('policy: CCI-1 at most daily, one prompt a day, CCI-3 a week after the first then monthly',()=>{
 assert.equal(decide(P({marks:[{instrument:'cci1',at:at(base,-3*36e5),kind:'answered'}]})).offer,null);
 assert.equal(decide(P({marks:[{instrument:'cci1',at:at(base,-21*36e5),kind:'answered'}]})).offer,'cci1');
 assert.equal(decide(P({marks:[{instrument:'cci1',at:at(base,-2*36e5),kind:'shown'}]})).reason,'daily_cap');
 assert.equal(decide(P({marks:[{instrument:'cci3',at:at(base,-1*36e5),kind:'answered'}]})).reason,'daily_cap');   // just did onboarding's
 assert.equal(decide(P({marks:[{instrument:'cci3',at:at(base,-8*D),kind:'answered'}]})).reason,'week_follow_up');
 assert.notEqual(decide(P({marks:[{instrument:'cci3',at:at(base,-5*D),kind:'answered'}]})).offer,'cci3');
 const two=[{instrument:'cci3',at:at(base,-20*D),kind:'answered'},{instrument:'cci3',at:at(base,-12*D),kind:'answered'}];
 assert.notEqual(decide(P({marks:two})).offer,'cci3');           // second done: wait a month
 assert.equal(decide(P({marks:[{...two[0],at:at(base,-45*D)},{...two[1],at:at(base,-31*D)}]})).reason,'monthly');
});
test('policy: three "not now"s in a row rest for a month; an answer resets it',()=>{
 const no=[1,2,3].map(k=>({instrument:'cci1',at:at(base,-k*D),kind:'dismissed'}));
 assert.equal(decide(P({marks:no})).reason,'resting_after_dismissals');
 assert.equal(decide(P({marks:no.map(m=>({...m,at:at(m.at,-31*D)}))})).offer,'cci1');
 assert.equal(decide(P({marks:[...no,{instrument:'cci1',at:at(base,-30*36e5),kind:'answered'}].map((m,i)=>({...m,at:at(base,-(4-i)*D)}))})).offer,'cci1');
});
test('policy: paired checks at most weekly; WPI-1 only with the flag, paid work, after week one',()=>{
 assert.equal(decide(P()).pair,'pre');
 const pairedRecently=[{instrument:'cci1',at:at(base,-2*D),kind:'answered',pair:'post'}];
 assert.equal(decide(P({marks:pairedRecently})).pair,null);
 assert.equal(decide(P({surface:'after_help',openPre:true,marks:pairedRecently})).reason,'pair_cap');
 assert.deepEqual(decide(P({surface:'after_help',openPre:true})),{offer:'cci1',pair:'post',reason:'close_pair'});
 assert.equal(decide(P({surface:'after_help',openPre:false})).offer,null);
 assert.equal(decide(P({weeklyItems:true,paidWork:true})).offer,'wpi1');
 assert.equal(decide(P({weeklyItems:true,paidWork:null})).offer,'ati1');   // never assumed to work
 assert.equal(decide(P({weeklyItems:false,paidWork:true})).offer,'cci1');
 assert.equal(decide(P({weeklyItems:true,paidWork:true,startedAt:at(base,-2*D)})).offer,'cci1');
 assert.equal(DEFAULT_POLICY.pairsPerWeek,1);
});

const A=(id,score,minutes,o={})=>({id,instrument:'cci1',version:'1.0.0',score,status:'complete',at:at(base,minutes*6e4),source:'prompted',pair:null,...o});
const I=(id,minutes,feature='lighten_load',stage='completed')=>({id,at:at(base,minutes*6e4),feature,mechanism:'x',stage,verification:'user_confirmed',taskId:null});
test('CCRI: after − before, negatives kept, help in between recorded as a bundle',()=>{
 const up=pairUp([A('a',25,0,{pair:'pre'}),A('b',75,6,{pair:'post'})],[I('i1',2)]);
 assert.equal(up.pairs[0].change,50);assert.equal(up.pairs[0].elapsedSeconds,360);assert.deepEqual(up.pairs[0].bundle.features,['lighten_load']);
 const down=pairUp([A('a',75,0,{pair:'pre'}),A('b',50,4,{pair:'post'})],[I('i1',1),I('i2',2,'share_bear','transferred_accepted')]);
 assert.equal(down.pairs[0].change,-25);assert.ok(down.pairs[0].flags.includes('multiple_features'));assert.equal(down.pairs[0].bundle.features.length,2);
});
test('CCRI: unusable pairs are reported as unavailable, never filled in',()=>{
 const why=(as,iv)=>pairUp(as,iv).unavailable[0]?.reason;
 assert.equal(why([A('b',50,5,{pair:'post'})],[I('i',2)]),'no_before');
 assert.equal(why([A('a',50,0,{pair:'pre',version:'0.9.0'}),A('b',50,5,{pair:'post'})],[I('i',2)]),'version_mismatch');
 assert.equal(why([A('a',null,0,{pair:'pre',status:'incomplete'}),A('b',50,5,{pair:'post'})],[I('i',2)]),'incomplete');
 assert.equal(why([A('a',50,0,{pair:'pre'}),A('b',50,5,{pair:'post'})],[]),'no_help_between');
 assert.equal(why([A('a',50,0,{pair:'pre'}),A('b',50,30,{pair:'post'})],[I('i',2)]),'outside_window');
 // CCI-1 is never paired with CCI-3.
 assert.equal(why([A('a',50,0,{pair:'pre',instrument:'cci3'}),A('b',50,5,{pair:'post'})],[I('i',2)]),'no_before');
 // Duplicates (same ids twice) count once.
 const dup=pairUp([A('a',25,0,{pair:'pre'}),A('a',25,0,{pair:'pre'}),A('b',50,5,{pair:'post'}),A('b',50,5,{pair:'post'})],[I('i',2),I('i',2)]);
 assert.equal(dup.pairs.length,1);assert.deepEqual(dup.pairs[0].bundle.interventionIds,['i']);
});
test('attribution: a suggested hand-over is not a transfer; preparing is not finishing',()=>{
 assert.equal(interventionFrom({id:'x',at:base,detail:{event:'ownership_accepted',verified:'unverified'}}),null);
 assert.equal(interventionFrom({id:'x',at:base,detail:{event:'ownership_accepted',verified:'recipient_confirmed'}}).stage,'transferred_accepted');
 assert.equal(interventionFrom({id:'x',at:base,detail:{event:'information_prepared',verified:'system_record'}}).stage,'prepared');
 assert.equal(interventionFrom({id:'x',at:base,detail:{event:'responsibility_captured'}}).feature,'drop_bear');
 assert.equal(interventionFrom({id:'x',at:base,detail:{event:'something_else'}}),null);
});

test('economics: the three quantities, negatives kept, bad inputs refused, calibrated mode refuses',()=>{
 const pay=hourlyCost({annualSalary:96000,hoursPerWeek:40,weeksPerYear:48,currency:'AUD'});assert.equal(pay.hourly,50);
 assert.equal(hourlyCost({hourlyRate:40,onCostPercent:25,currency:'AUD'}).hourly,50);
 assert.equal(productivityCost({mode:'self_report',hoursWorked:38,labour:pay,fraction:.3}).value,38*50*.3);
 assert.equal(productivityCost({mode:'scenario',hoursWorked:0,labour:pay,fraction:.3}).value,0);   // zero hours
 const worse=productivityChange({mode:'self_report',hoursWorked:38,labour:pay,baseline:{fraction:.2,recallDays:7},followUp:{fraction:.4,recallDays:7}});
 assert.ok(Math.abs(worse.value-(-380))<1e-9);
 assert.throws(()=>productivityChange({mode:'self_report',hoursWorked:38,labour:pay,baseline:{fraction:.2,recallDays:7},followUp:{fraction:.1,recallDays:30}}),EconError);
 assert.throws(()=>productivityCost({mode:'calibrated',hoursWorked:38,labour:pay,fraction:.3}),EconError);
 for(const bad of [{hourlyRate:-5,currency:'AUD'},{hourlyRate:40,currency:'dollars'},{annualSalary:90000,currency:'AUD'},{currency:'AUD'}])assert.throws(()=>hourlyCost(bad),EconError);
 assert.throws(()=>productivityCost({mode:'scenario',hoursWorked:200,labour:pay,fraction:.3}),EconError);
 assert.throws(()=>productivityCost({mode:'scenario',hoursWorked:10,labour:pay,fraction:1.5}),EconError);
});
test('economics: no double counting, one currency, ratio and ROI kept apart',()=>{
 const pay={hourly:50,currency:'AUD',basis:'hourly_rate'};
 const prod=productivityCost({mode:'self_report',hoursWorked:10,labour:pay,fraction:.1});
 const atWork=timeValue({mode:'self_report',hoursSavedConfirmed:2,valuation:'personal_time_value',hourlyValue:30,currency:'AUD',duringPaidWork:true});
 const atHome=timeValue({mode:'self_report',hoursSavedConfirmed:2,valuation:'personal_time_value',hourlyValue:30,currency:'AUD',duringPaidWork:false});
 const c=combine([prod,atWork,atHome]);assert.equal(c.total,50+60);assert.deepEqual(c.excluded,[{kind:'time_value',why:'overlaps_productivity'}]);
 assert.throws(()=>combine([prod,{...atHome,currency:'USD'}]),EconError);
 const m=programMetrics(3000,1000);assert.equal(m.benefitToCost,3);assert.equal(m.netROIPercent,200);
 assert.throws(()=>programMetrics(100,0),EconError);
});
test('employer reporting: off by default; groups under 20 suppressed even if asked for less; no subtraction',()=>{
 const people=(n,group,o={})=>Array.from({length:n},()=>({consented:true,group,cciChange:5,wpiChange:-1,assessed:true,...o}));
 assert.throws(()=>aggregateReport(false,people(50,'a')),EmployerReportingOff);
 assert.equal(flags.employerReporting({}),false);
 const r=aggregateReport(true,[...people(25,'a'),...people(25,'b'),...people(5,'c'),...people(30,'z',{consented:false})],{minGroup:5});
 assert.equal(r.total.n,55);assert.deepEqual(r.groups.map(g=>g.group).sort(),['a','b']);assert.equal(r.suppressed,1);
 assert.ok(!JSON.stringify(r).includes('consented'));
 assert.equal(aggregateReport(true,people(19,'a')).total,null);
 assert.equal(aggregateReport(true,people(30,'a'),{previousTotals:[35]}).total,null);   // 35 − 30 would expose 5 people
 // A group whose complement is small is suppressed too.
 assert.deepEqual(aggregateReport(true,[...people(40,'a'),...people(5,'b')]).groups,[]);
});
test('flags and the model registry: later phases are off; no model exists to predict from',()=>{
 assert.equal(flags.capacity({}),true);assert.equal(flags.capacity({BEAR_CAPACITY:'off'}),false);
 for(const f of ['capacityWeeklyItems','capacityEconomics','capacityResearch','capacityCalibrated'])assert.equal(flags[f]({}),false,f);
 assert.equal(flags.capacityWeeklyItems({BEAR_CAPACITY:'off',BEAR_CAPACITY_WEEKLY:'on'}),false);
 assert.equal(MODEL_REGISTRY.length,0);assert.equal(calibratedModel(true).available,false);
 const good={version:'m1',intendedUse:'x',outcome:'y',predictors:[],trainingPopulation:'t',validationPopulation:null,externalValidation:false,metrics:{r2:.99},uncertainty:'',limitations:[],structure:{multilevel:true,withinBetweenSplit:true,lagged:false,nonlinear:false,predictionIntervals:true},approval:'approved',approvedBy:'x',driftCheckedAt:null};
 assert.equal(calibratedModel(true,[good]).available,false);   // great training fit, no external validation: refused
 assert.equal(calibratedModel(true,[{...good,externalValidation:true,validationPopulation:'v'}]).available,true);
});

const newStore=async()=>{const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sam',onboardingComplete:true});return s;};
test('service: onboarding answer is stored with versions and raw items; skipped onboarding is not asked again',async()=>{
 const s=await newStore();const now=new Date('2027-01-04T01:00:00Z');
 assert.equal((await capacityStatus(s,'onboarding',{now})).offer.id,'cci3');
 const r=await recordAssessment(s,{instrument:'cci3',version:'1.0.0',answers:{occupancy:3,interference:2,reserve:1},context:'onboarding',source:'prompted',seconds:9},now);
 assert.equal(r.status,'complete');assert.equal(r.score,(1+2+1)/12*100);
 const ev=(await s.list('behaviour_events')).find(e=>e.type==='capacity');
 assert.equal(ev.detail.version,'1.0.0');assert.equal(ev.detail.scoringVersion,'cci3-score-1');assert.deepEqual(ev.detail.raw,{occupancy:3,interference:2,reserve:1});
 assert.equal(ev.detail.consentScope,'operational');assert.equal(ev.detail.timezone,'Australia/Sydney');
 assert.equal((await capacityStatus(s,'onboarding',{now})).offer,null);
 const s2=await newStore();await markPrompt(s2,{instrument:'cci3',mark:'skipped',context:'onboarding'},now);
 assert.equal((await capacityStatus(s2,'onboarding',{now})).offer,null);
 assert.equal((await recordAssessment(s2,{instrument:'cci3',version:'1.0.0',answers:{occupancy:3},context:'onboarding',source:'prompted'},now)).score,null);
 await assert.rejects(recordAssessment(s2,{instrument:'cci3',version:'0.1.0',answers:{},context:'onboarding',source:'prompted'},now));
});
test('service: turning questions off stops them; hidden numbers stay hidden; delete removes only these answers',async()=>{
 const s=await newStore();const now=new Date('2027-01-04T01:00:00Z');
 await recordAssessment(s,{instrument:'cci1',version:'1.0.0',answers:{reserve:2},context:'settings',source:'self'},new Date(now.getTime()-2*D));
 assert.equal((await capacityStatus(s,'lighten_load',{now})).offer.id,'cci1');
 await setPrefs(s,{enabled:false});assert.equal((await capacityStatus(s,'lighten_load',{now})).offer,null);
 await setPrefs(s,{hideScores:true});const h=await capacityHistory(s,now);assert.equal(h.answers[0].score,null);
 await recordBehaviour(s,'relief',{event:'responsibility_captured',taskId:null,source:'text',verified:'system_record',visible:false});
 assert.equal((await deleteAnswers(s)).deleted,1);
 assert.equal((await s.list('behaviour_events')).filter(e=>e.type==='capacity').length,0);
 assert.equal((await s.list('behaviour_events')).filter(e=>e.type==='relief').length,1);
});
test('service: a before/after around real help pairs up; feedback only says what happened',async()=>{
 const s=await newStore();const t0=new Date('2027-01-04T01:00:00Z');
 assert.deepEqual(await outcomeFeedback(s,t0),[]);
 await recordAssessment(s,{instrument:'cci1',version:'1.0.0',answers:{reserve:1},context:'lighten_load',source:'prompted',pair:'pre'},t0);
 await recordBehaviour(s,'relief',{event:'information_prepared',taskId:'t1',source:'bear',verified:'system_record',visible:true},new Date(t0.getTime()+6e4));
 await recordBehaviour(s,'relief',{event:'responsibility_completed',taskId:'t1',source:'user',verified:'user_confirmed',visible:true},new Date(t0.getTime()+2*6e4));
 const t1=new Date(t0.getTime()+3*6e4);
 assert.deepEqual((await capacityStatus(s,'after_help',{now:t1})).offer?.pair,'post');
 await recordAssessment(s,{instrument:'cci1',version:'1.0.0',answers:{reserve:3},context:'after_help',source:'prompted',pair:'post'},t1);
 const h=await capacityHistory(s,t1);assert.equal(h.pairs.length,1);assert.equal(h.pairs[0].change,50);
 assert.deepEqual(h.feedback,['You’ve made a little more room this week.','Bear helped prepare one thing and finish one responsibility this week.']);
 assert.ok(!h.feedback.join(' ').match(/hour|\$|minute|saved/));
});
test('research: withdrawing removes research-scoped answers and keeps her ordinary ones',async()=>{
 const s=await newStore();const now=new Date();
 await recordAssessment(s,{instrument:'cci1',version:'1.0.0',answers:{reserve:2},context:'settings',source:'self'},now);
 await recordBehaviour(s,'capacity',{kind:'assessment',assessmentId:'r1',instrument:'cci1',version:'1.0.0',scoringVersion:'cci1-score-1',raw:{reserve:1},score:25,status:'complete',consentScope:'research'});
 await leaveStudy(s,true);
 const left=(await s.list('behaviour_events')).filter(e=>e.type==='capacity');
 assert.equal(left.length,1);assert.equal(left[0].detail.consentScope,'operational');
 const p=await ensureProfile(s);assert.equal(p.research.consent,false);
});
test('analytics: aggregate only, test accounts left out, small samples give no interval',()=>{
 const row=(u,score,day,o={})=>({userId:u,at:`2027-01-0${day}T01:00:00Z`,detail:{kind:'assessment',assessmentId:`${u}${day}${o.instrument||'cci1'}`,instrument:'cci1',version:'1.0.0',status:'complete',score,seconds:6,raw:{reserve:score/25},...o}});
 const rows=[row('u1',50,1),row('u2',75,1),row('dev',0,1),{userId:'u1',at:'2027-01-02T01:00:00Z',detail:{kind:'mark',instrument:'cci1',mark:'dismissed'}}];
 const a=capacityAnalytics(rows,[],new Set(['dev']));
 assert.equal(a.people,2);assert.equal(a.cci1.n,2);assert.equal(a.cci1.ci95,null);assert.equal(a.funnel.cci1.dismissed,1);assert.equal(a.funnel.cci1.denominator,3);
 assert.ok(!JSON.stringify(a).includes('u1'));
 assert.ok(describe([1,2,3,4,5]).ci95);
});
