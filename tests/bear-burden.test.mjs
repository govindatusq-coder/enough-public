// The burden model in the relief policy has twelve dimensions: the nine it had, plus emotional load, what's at stake if it
// slips, and chasing people for an answer. Preparing takes some of the emotional weight (the words are drafted); doing the
// last step ends the chasing. What's at stake isn't removed by any intervention: it's what makes a job matter.
import test from 'node:test';
import assert from 'node:assert/strict';
import {BURDENS,burdenOf,interventionsFor} from '../lib/bear/adaptive/relief-policy.ts';

const plan=(o={})=>({kind:'general',pathways:[{id:'p',steps:[{id:'s',text:'Do it',who:'you',kind:'act'}]}],selected:'p',stepIndex:0,deadlines:{},dependencies:[],chosenBy:'bear',dismissed:[],...o});
const item=(o={},f={})=>({c:{taskId:'t',plan:plan(o)},f:{minutes:10,risk:'none',ready:false,fit:false,aspiration:false,...f},needsBear:true});
const attrs=(o={})=>({humanMinutes:10,emotionalEffort:'unknown',labour:{monitoring:'you'},missingInformation:[],agentPreparationAvailable:true,resumable:false,interruptibility:'high',delegationEligible:false,confidence:{domain:.5,pattern:.5},...o});
const ctx={window:15,profile:null,learning:null,delegationAccess:0,openBusiness:true,capacity:'normal',canPrepare:()=>true};

test('twelve dimensions, each read from the job',()=>{
 assert.equal(BURDENS.length,12);
 const b=burdenOf(item({kind:'followup',dependencies:[{id:'d',what:'a reply from the school',kind:'reply',expectedBy:null,status:'open'}]},{risk:'high'}),attrs({emotionalEffort:'high'}));
 for(const k of BURDENS)assert.equal(typeof b[k],'number',k);
 assert.equal(b.emotionalLoad,.7);assert.equal(b.consequence,1);assert.equal(b.followUp,.5);
 const light=burdenOf(item(),attrs());assert.equal(light.emotionalLoad,0);assert.equal(light.consequence,0);assert.equal(light.followUp,0);
});

test('preparing takes some of the emotional weight; doing the last step ends the chasing; nothing removes what’s at stake',()=>{
 const x=item({kind:'followup'},{risk:'medium'});const a=attrs({emotionalEffort:'high'});const b=burdenOf(x,a);
 const opts=interventionsFor(x,a,b,ctx);
 const prep=opts.find(o=>o.intervention==='prepare');const doIt=opts.find(o=>o.intervention==='do');
 assert.ok(prep.removed.emotionalLoad>0&&prep.removed.emotionalLoad<b.emotionalLoad);
 assert.equal(doIt.removed.followUp,b.followUp);
 assert.ok(opts.every(o=>o.removed.consequence===0));
});
