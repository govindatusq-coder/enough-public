// "Something's wrong" and "Dismiss" under what Bear prepared, and the sign-up greeting that used her search phrase as a name.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {addOne} from '../lib/bear/board/service.ts';
import {giveToBear,reportPrepared,reportPreparedSchema} from '../lib/bear/rre/service.ts';
import {clubName,enquiryFor,isSignUpMiss,SIGNUP_TITLE} from '../lib/bear/rre/signup.ts';

const NOW=new Date('2026-12-12T10:00:00+11:00');
async function prepared(title){
 const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sam',onboardingComplete:true});
 const t=await addOne(s,{title},NOW);const d=await giveToBear(s,null,t.id,NOW);return {s,id:t.id,d};
}

test('the enquiry greets a club only by its real name, never by what she searched for',()=>{
 assert.equal(clubName('Ipswich swim club for an 11-year-old'),null);
 assert.equal(clubName('a local netball club'),null);
 assert.equal(clubName('CYMS Ipswich Swim Club'),'CYMS Ipswich Swim Club');
 assert.equal(clubName('Kenmore Swim Club near Brisbane'),'Kenmore Swim Club');
 const h={activity:'swimming',age:11,gender:null};
 assert.match(enquiryFor(h,'Ipswich swim club for an 11-year-old','','Sam').body,/^Hi there,\n/);
 assert.match(enquiryFor(h,'CYMS Ipswich Swim Club','','Sam').body,/^Hi CYMS Ipswich Swim Club,\n/);
 assert.equal(enquiryFor(h,'Ipswich swim club for an 11-year-old','','Sam').subject,'Joining swimming');
});

test('Something’s wrong sets it aside, keeps her words on the job, and counts only the reason',async()=>{
 const {s,id,d}=await prepared('Follow up with the school about the excursion');
 assert.ok(d.prepared,'Bear prepared something to report on');
 const next=await reportPrepared(s,id,reportPreparedSchema.parse({action:'wrong',reason:'wrong_details',note:'It’s about the zoo trip, not the museum'}),NOW);
 assert.equal(next.prepared,null,'set aside straight away');
 assert.match((await s.get('tasks',id)).notes,/Not right last time: details were wrong: It’s about the zoo trip, not the museum/);
 const ev=(await s.list('behaviour_events')).find(e=>e.detail?.action==='prepared_wrong');
 assert.equal(ev.detail.reason,'wrong_details');
 assert.ok(!JSON.stringify(ev.detail).includes('zoo'),'her words are never in the report');
 await assert.rejects(reportPrepared(s,id,{action:'dismiss'},NOW),/already_done/,'nothing left to report on');
});

test('Dismiss just sets it aside',async()=>{
 const {s,id}=await prepared('Follow up with the school about the excursion');const before=(await s.get('tasks',id)).notes??null;
 const next=await reportPrepared(s,id,{action:'dismiss'},NOW);
 assert.equal(next.prepared,null);assert.equal((await s.get('tasks',id)).notes??null,before);
 assert.ok((await s.list('behaviour_events')).some(e=>e.detail?.action==='prepared_dismissed'));
});

test('a sign-up Bear got wrong goes back to asking which club or suburb, so Look again works',async()=>{
 const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);
 const t=await addOne(s,{title:'Sign Mia up for swimming'},NOW);await giveToBear(s,null,t.id,NOW).catch(()=>null);
 const cur=await s.get('tasks',t.id);
 const found={kind:'form',title:SIGNUP_TITLE,lines:['Ipswich Swim Club takes registrations online.'],links:[{label:'Open: Sporting Club',url:'https://example.com/join'}],note:'',at:NOW.toISOString()};
 await s.update('tasks',t.id,{rre:{...cur.rre,execution:{...cur.rre.execution,prepared:found}}});
 const next=await reportPrepared(s,t.id,{action:'wrong',reason:'wrong_place',note:'Woodend, not Ipswich'},NOW);
 assert.ok(isSignUpMiss(next.prepared),'back to “Which club, or your suburb?”');
 assert.match(next.prepared.lines[0],/Tell Bear which club, or your suburb/);
 assert.ok(!/Not right last time/.test((await s.get('tasks',t.id)).notes||''),'the club box stays clean for what she types next');
});
