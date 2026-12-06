// Several things said at once become several to-dos (typed, spoken without punctuation, or as separate sentences), and what's
// clearly about her job goes to Work, not Home.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {unload} from '../lib/bear/board/service.ts';
import {segment,classify} from '../lib/bear/services/sorter.ts';
import {domainOf} from '../lib/bear/adaptive/attributes.ts';
import {ruleSuggestion,listsForStyle} from '../lib/bear/adaptive/lists.ts';

const NOW=new Date('2026-12-06T10:00:00+11:00');
async function titles(text){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});
 await unload(s,null,{text,via:'text'},NOW);return (await s.list('tasks')).filter(t=>t.status==='open').map(t=>t.title);}

test('several things at once are several to-dos', async()=>{
 const cases=[
  ['Dentist appointment Tuesday, call the plumber, swim fees due Friday',3],
  ['reply to john about the proposal book a haircut renew car rego',3],
  ['call mum text dad about Sunday lunch pick up the dry cleaning',3],
  ['Team meeting prep tomorrow. Car service on Thursday. Kids school photos form',3],
  ['Email the board papers, finalise the budget and catch up with Tom about the project',3],
  ['I need to send the invoice to the client and also prepare slides for the team meeting on Monday and pick up dry cleaning',3],
 ];
 for(const [text,n] of cases)assert.equal((await titles(text)).length,n,text);
 assert.deepEqual(await titles('reply to john about the proposal book a haircut renew car rego'),['Reply to john about the proposal','Book a haircut','Renew car rego']);
});

test('one thing stays one thing', ()=>{
 for(const t of ['Email the client to book a meeting about the proposal','Book the car service for next week','Hear back from the plumber about the quote by Friday',
  'Can you handle paying school fees, excursion levies, and fundraising contributions before Friday 09:00?','Pick up the book a friend lent me from the library'])
  assert.equal(segment(t).length,1,t);
});

test('clearly about her job: Work, in both of Bear’s readings and in the area-of-life lists', ()=>{
 const lists=listsForStyle('areas');
 for(const t of ['Send the invoice to the client','Prepare slides for the team meeting','Email Sarah about the budget for the project','Catch up with Tom about the project',
  'Organise the work Christmas party','Update my CV','Submit timesheet','Clean up the spreadsheet for the board meeting']){
  assert.equal(classify(t).domain,'work',t);
  const d=domainOf(t,'general').domain;assert.match(d,/^work_/,t);
  assert.equal(ruleSuggestion({domain:d,contextTags:[],readiness:'ready',pattern:'general',requiresBusinessHours:false,locationRequirements:[],humanMinutes:10,interruptibility:'medium',cognitiveEffort:'low',agentPreparationAvailable:false,delegationEligible:false},lists,.5,'areas'),'work',t);
 }
 for(const [t,area] of [['Drop the parcel at the post office','me'],['Kids school report','family'],['Clean the deck','home'],['Pay the electricity bill','money'],['Go for a workout','me']])
  assert.equal(classify(t).domain,area,t);
 assert.equal(domainOf('Pick up milk','general').domain,'replenishment','milk isn’t childcare');
 assert.equal(domainOf('Pick up the kids from school','general').domain,'school_admin');
});
