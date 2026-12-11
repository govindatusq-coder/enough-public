// Related jobs become a list of their own ("buy uniform for netball; sign up for netball; ask Tess's mother…" is Netball), and
// that list keeps track for her: what's done, what's left, the one thing to do next and why, and what usually comes next.
// The rules always answer; Bear's AI (the app's own test double here, no network) can look a list over, and its answer is used
// only while the list still looks the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {unload} from '../lib/bear/board/service.ts';
import {brainView,coachView,coachLists} from '../lib/bear/rre/service.ts';
import {completeTask} from '../lib/bear/services/completion.ts';
import {planCapture,isJob} from '../lib/bear/lists/router.ts';
import {stageOf,nextOf,gaps,listProgress,tracks,basisOf} from '../lib/bear/lists/progress.ts';
import {kindOf} from '../lib/bear/rre/model.ts';
import {FakeProvider} from '../lib/bear/ai/fake.ts';
import {ProviderError} from '../lib/bear/ai/provider.ts';

const NOW=new Date('2026-12-11T10:00:00+11:00');const TODAY='2026-12-11';
const later=(min)=>new Date(NOW.getTime()+min*60000);
const routed=(text,lists=[])=>{const d=planCapture(text,lists,null,TODAY,NOW);return d.kind==='none'?null:d;};
const titles=g=>g.members.map(m=>m.title);
const item=(id,title,extra={})=>({id,title,rank:Number(id.replace(/\D/g,'')||0),...extra});
const done=(id,title,at=NOW.toISOString())=>({id,title,at});

// ---------- related jobs make a list of their own ----------
test('two or more related jobs become their own list, named for what they share',()=>{
 const cases=[
  ['buy uniform for netball; and sign up for netball and ask tess\'s mother if she is in the netball team','Netball',['Buy uniform for netball','Sign up for netball','Ask tess\'s mother if she is in the netball team']],
  ['Book swimming lessons for Max and buy swimming goggles','Swimming',['Book swimming lessons for Max','Buy swimming goggles']],
  ['Find out about little athletics, register Ruby for little athletics and buy spikes for little athletics','Little athletics',null],
  ['Email the school about the camp, pay for the camp and pack for camp','Camp',null],
  ['Renew the car rego and book the car in for a service','Car',null],
  ['Ask Jo about the party, order the party cake and send party invites','Party',null],
  ['Sign Ava up for piano lessons, find a piano teacher and buy a piano book','Piano',null],
  ['Get quotes for the fence, call the fence guy and pick a fence colour','Fence',null],
 ];
 for(const [text,title,members] of cases){const d=routed(text);assert.ok(d,text);const g=d.groups[0];
  assert.equal(g.action,'create',text);assert.equal(g.title,title,text);if(members)assert.deepEqual(titles(g),members,text);}
 // Something unrelated said in the same breath stays a thing of its own.
 const mixed=routed('Pay netball fees, buy netball shoes and call the dentist');
 assert.deepEqual(titles(mixed.groups[0]),['Pay netball fees','Buy netball shoes']);assert.deepEqual(mixed.loose.map(l=>l.text),['call the dentist']);
});
test('jobs that only look alike stay separate: no list from people, days, kinds of job or the same job over and over',()=>{
 for(const text of ['Buy milk and call mum','Call mum and text mum','Ask Tess about Saturday and buy Tess a present','Pay the electricity bill and pay the water bill',
  'Clean the bathroom, mow the lawn and wash the car','Pick up Ava at 3 and take Ava to netball','Buy a present for Max and wrap it',
  'Book the dentist on Monday and the doctor on Monday','Ask the school about Monday and email work on Monday','Ring plumber number 1 and ring plumber number 2']){
  const d=routed(text);assert.ok(!d||!d.groups.some(g=>g.action==='create'&&g.title!=='Groceries'),text);}
});
test('more jobs about something she already has a list for join that list',()=>{
 const d=routed('Buy netball socks and ask the coach about netball training',[{id:'n',title:'Netball',members:['Buy uniform for netball'],preference:false}]);
 assert.equal(d.groups[0].action,'append');assert.equal(d.groups[0].listId,'n');assert.deepEqual(titles(d.groups[0]),['Buy netball socks','Ask the coach about netball training']);
});
test('a sign-up inside the list is still a sign-up (Bear finds the sign-up page), and the gear is still shopping',()=>{
 assert.equal(kindOf('Sign up for netball','',null),'form');assert.equal(kindOf('Buy uniform for netball','',null),'acquire');
 assert.ok(isJob('Ask tess\'s mother if she is in the netball team'));assert.ok(!isJob('Milk'));
});

// ---------- what to do next, and why ----------
test('the stage of a job: finding out, deciding, signing up, paying, getting, getting ready',()=>{
 const want={'Ask Tess’s mum if she’s in the team':'learn','Get quotes for the fence':'learn','Find a piano teacher':'learn','Pick a fence colour':'decide',
  'Sign Ava up for netball':'commit','Sign up for netball':'commit','Register Ruby for little athletics':'commit','Book the car in for a service':'commit','Send party invites':'commit',
  'Pay for the camp':'pay','Buy uniform for netball':'get','Order the party cake':'get','Pack for camp':'ready','Wrap the present':'ready'};
 for(const [t,s] of Object.entries(want))assert.equal(stageOf(t),s,t);
});
test('next: what the rest depends on comes first, with the reason; a date that is close beats everything; waiting jobs are set aside',()=>{
 const open=[item('t1','Buy uniform for netball'),item('t2','Sign up for netball'),item('t3','Ask Tess’s mother if she is in the netball team')];
 const n=nextOf(open,TODAY);assert.equal(n.taskId,'t3');assert.match(n.why,/someone else’s answer/);assert.match(n.why,/change the rest of the list/);
 const signFirst=nextOf(open.filter(x=>x.id!=='t3'),TODAY);assert.equal(signFirst.taskId,'t2');assert.match(signFirst.why,/before buying anything/);
 assert.equal(nextOf([item('t1','Buy uniform for netball')],TODAY).why,'The last thing on this list.');
 const due=nextOf([...open,item('t4','Pay netball fees',{dueAt:TODAY})],TODAY);assert.equal(due.taskId,'t4');assert.equal(due.why,'It’s due today, so it comes first.');
 assert.equal(nextOf([...open,item('t5','Pay netball fees',{dueAt:'2026-12-01'})],TODAY).why,'It’s overdue, so it comes first.');
 const w=nextOf([item('t3','Ask Tess’s mother if she is in the netball team',{waiting:true}),item('t1','Buy uniform for netball')],TODAY);assert.equal(w.taskId,'t1');
 assert.equal(nextOf([item('t3','Ask Tess’s mother',{waiting:true})],TODAY),null);
 // Her own order settles a tie.
 assert.equal(nextOf([item('t2','Buy netball socks'),item('t1','Buy netball shoes')],TODAY).taskId,'t1');
});
test('only lists of jobs are tracked: not a shopping list, not a view like Night Time, not a single job',()=>{
 assert.ok(tracks([item('a','Buy uniform for netball'),item('b','Sign up for netball')],[],false));
 assert.ok(!tracks([item('a','Milk'),item('b','Eggs'),item('c','Bread')],[],false),'groceries');
 assert.ok(!tracks([item('a','Call the dentist'),item('b','Ring Mum')],[],true),'Phone Calls is a view');
 assert.ok(!tracks([item('a','Sign up for netball')],[],false),'one job');
 assert.ok(tracks([item('a','Buy uniform for netball')],[done('b','Sign up for netball')],false),'done jobs count');
});
test('what usually comes next, once something is done: the calendar, the gear, the quotes, who’s coming; never twice, never once dismissed',()=>{
 const signed=gaps('Netball',[],[done('d1','Sign up for netball')]);
 assert.deepEqual(signed.map(s=>s.title),['Put the netball days and times in the calendar','Check what netball needs: uniform, gear or equipment']);
 assert.match(signed[0].why,/won’t have to keep them in your head/);
 assert.deepEqual(gaps('Netball',[item('o','Buy uniform for netball')],[done('d1','Sign up for netball')]).map(s=>s.title),['Put the netball days and times in the calendar'],'the gear is on the list already');
 assert.deepEqual(gaps('Netball',[],[done('d1','Sign up for netball'),done('d2','Add training times to the calendar')]).map(s=>s.title),['Check what netball needs: uniform, gear or equipment']);
 assert.deepEqual(gaps('Netball',[],[done('d1','Sign up for netball')],['Put the netball days and times in the calendar']).map(s=>s.title),['Check what netball needs: uniform, gear or equipment'],'she said not needed');
 assert.deepEqual(gaps('Car',[],[done('d1','Book the car in for a service')]).map(s=>s.title),['Put the car booking in the calendar']);
 assert.deepEqual(gaps('Fence',[],[done('d1','Get quotes for the fence')]).map(s=>s.title),['Compare the quotes and pick one']);
 assert.deepEqual(gaps('Party',[],[done('d1','Send party invites')]).map(s=>s.title),['Keep track of who’s coming']);
 // Nothing done yet: nothing suggested (Bear doesn't nag about steps she hasn't reached).
 assert.deepEqual(gaps('Netball',[item('o','Sign up for netball'),item('p','Buy uniform for netball')],[]),[]);
 assert.deepEqual(gaps('Groceries',[],[done('d','Buy milk')]),[]);
});
test('advice from Bear’s AI is used only for the list as it was when asked, never over a close date, and only for a job on the list',()=>{
 const open=[item('t1','Buy uniform for netball'),item('t2','Sign up for netball')];const dn=[done('d1','Ask Tess’s mother if she is in the netball team')];
 const advice={for:basisOf('Netball',open,dn),next:{title:'Buy uniform for netball',why:'The uniform shop closes for summer next week.'},suggest:[{title:'Ask the coach about trial dates',why:'Trials are usually early.'}],at:NOW.toISOString(),model:'claude-haiku-5-5'};
 const p=listProgress({title:'Netball',open,done:dn,today:TODAY,advice});
 assert.equal(p.by,'ai');assert.equal(p.fresh,true);assert.equal(p.next.taskId,'t1');assert.equal(p.next.why,'The uniform shop closes for summer next week.');
 assert.deepEqual(p.suggest.map(s=>s.title),['Ask the coach about trial dates']);assert.equal(p.total,3);assert.equal(p.left,2);
 // The list changed since: back to the rules.
 const moved=listProgress({title:'Netball',open:[...open,item('t3','Pay netball fees')],done:dn,today:TODAY,advice});assert.equal(moved.by,'bear');assert.equal(moved.fresh,false);assert.equal(moved.next.taskId,'t2');
 // A job that isn't on the list is ignored.
 assert.equal(listProgress({title:'Netball',open,done:dn,today:TODAY,advice:{...advice,next:{title:'Buy a car',why:'x'}}}).next.taskId,'t2');
 // Something due tomorrow still comes first.
 const urgent=[item('t1','Buy uniform for netball'),item('t2','Sign up for netball',{dueAt:'2026-12-12'})];
 assert.equal(listProgress({title:'Netball',open:urgent,done:dn,today:TODAY,advice:{...advice,for:basisOf('Netball',urgent,dn)}}).next.taskId,'t2');
 // Everything done.
 const all=listProgress({title:'Netball',open:[],done:[...dn,done('d2','Sign up for netball'),done('d3','Buy uniform for netball')],today:TODAY});
 assert.equal(all.allDone,true);assert.equal(all.next,null);assert.equal(all.total,3);
});

// ---------- through Bear Brain, on the in-memory store ----------
async function user(){const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});return s;}
const netballOf=async(s,n=NOW)=>(await brainView(s,n)).categories.find(c=>c.title==='Netball');
const tick=async(s,cat,start,at)=>{const it=cat.items.find(i=>i.title.startsWith(start));assert.ok(it,start);await completeTask(s,{taskId:it.id,method:null},at);};
const coachSays=(answer)=>new FakeProvider(()=>answer);

test('flow: her netball jobs become Netball, Bear says what to do first, and keeps track as she ticks them off',async()=>{
 const s=await user();
 await unload(s,null,{text:'buy uniform for netball; and sign up for netball and ask tess\'s mother if she is in the netball team',via:'text'},NOW);
 let c=await netballOf(s);assert.ok(c,'Netball list');assert.equal(c.items.length,3);
 assert.equal(c.progress.tracks,true);assert.equal(c.progress.total,3);assert.equal(c.progress.left,3);
 assert.match(c.progress.next.title,/^Ask tess's mother/);assert.deepEqual(c.progress.suggest,[]);
 // The other lists (Night Time, Phone Calls…) aren't tracked.
 assert.ok((await brainView(s,NOW)).categories.filter(x=>x.progress).every(x=>x.title==='Netball'));
 await tick(s,c,'Ask tess',later(1));await tick(s,c,'Sign up',later(2));
 c=await netballOf(s,later(3));
 assert.equal(c.progress.left,1);assert.deepEqual(c.progress.done.map(d=>d.title).sort(),['Ask tess\'s mother if she is in the netball team','Sign up for netball']);
 assert.equal(c.progress.next.title,'Buy uniform for netball');assert.deepEqual(c.progress.suggest.map(x=>x.title),['Put the netball days and times in the calendar']);
 await tick(s,c,'Buy uniform',later(4));c=await netballOf(s,later(5));
 assert.equal(c.progress.allDone,true);assert.equal(c.progress.done.length,3);assert.equal(c.progress.next,null);
});
test('flow: Bear’s AI looks the list over once (Haiku, medium effort), its answer shows, and a change asks again',async()=>{
 const s=await user();
 await unload(s,null,{text:'Get quotes for the fence, call the fence guy and pick a fence colour',via:'text'},NOW);
 const list=(await brainView(s,NOW)).categories.find(c=>c.title==='Fence');assert.ok(list.progress);assert.equal(list.progress.fresh,false);
 const ai=coachSays({next:'Pick a fence colour',why:'The colour changes which quotes are worth getting.',suggest:[{title:'Check the council rules for fence height',why:'Some councils need approval above 1.8 m.'},{title:'Pick a fence colour',why:'dup'}]});
 const p=await coachView(s,ai,{listId:list.id},NOW);
 assert.equal(ai.calls.length,1);assert.equal(ai.calls[0].model,'claude-haiku-5-5');assert.equal(ai.calls[0].effort,'medium');
 assert.match(ai.calls[0].text,/List: Fence/);assert.match(ai.calls[0].text,/Still to do:\n- Get quotes for the fence/);
 assert.equal(p.by,'ai');assert.equal(p.next.title,'Pick a fence colour');assert.equal(p.next.why,'The colour changes which quotes are worth getting.');
 assert.deepEqual(p.suggest.map(x=>x.title),['Check the council rules for fence height'],'never something already on the list');
 // Asked once for the list as it stands: Bear Brain shows the answer, and asking again sends nothing.
 assert.equal((await brainView(s,NOW)).categories.find(c=>c.id===list.id).progress.by,'ai');
 await coachView(s,ai,{listId:list.id},NOW);assert.equal(ai.calls.length,1);
 const log=(await s.list('ai_inferences')).filter(x=>x.service==='ListCoach');assert.equal(log.length,1);assert.equal(log[0].ok,true);
 // "Not needed": not suggested again for this list.
 const after=await coachView(s,ai,{listId:list.id,dismiss:'Check the council rules for fence height'},NOW);assert.deepEqual(after.suggest,[]);assert.equal(ai.calls.length,1);
 // She ticks one off: the list changed, so the AI is asked again.
 await tick(s,list,'Get quotes',later(1));await coachView(s,ai,{listId:list.id},later(2));assert.equal(ai.calls.length,2);
 assert.match(ai.calls[1].text,/Done:\n- Get quotes for the fence/);
});
test('flow: with no AI, a failed AI, or the AI switched off, the rules still keep track and suggest',async()=>{
 const s=await user();
 await unload(s,null,{text:'buy uniform for netball; and sign up for netball and ask tess\'s mother if she is in the netball team',via:'text'},NOW);
 const id=(await netballOf(s)).id;
 const none=await coachView(s,null,{listId:id},NOW);assert.equal(none.by,'bear');assert.match(none.next.title,/^Ask tess/);
 const broken=new FakeProvider(()=>new ProviderError('timeout','slow'));
 const failed=await coachView(s,broken,{listId:id},NOW);assert.equal(failed.by,'bear');assert.match(failed.next.title,/^Ask tess/);
 const log=(await s.list('ai_inferences')).filter(x=>x.service==='ListCoach');assert.equal(log.length,1);assert.equal(log[0].ok,false);
 const nonsense=await coachView(s,coachSays({next:'Buy a boat',why:'Because.',suggest:'no'}),{listId:id},NOW);assert.equal(nonsense.by,'bear');
 process.env.BEAR_LIST_COACH_AI='off';
 try{const off=coachSays({next:'Buy uniform for netball',why:'x',suggest:[]});await coachView(s,off,{listId:id},NOW);assert.equal(off.calls.length,0);}
 finally{delete process.env.BEAR_LIST_COACH_AI;}
 assert.equal(await coachView(s,null,{listId:'no-such-list'},NOW),null);
});
test('in the background, only lists that changed since Bear last looked are looked over, a few at a time',async()=>{
 const s=await user();
 await unload(s,null,{text:'buy uniform for netball; and sign up for netball and ask tess\'s mother if she is in the netball team',via:'text'},NOW);
 await unload(s,null,{text:'Get quotes for the fence, call the fence guy and pick a fence colour',via:'text'},later(1));
 await unload(s,null,{text:'Milk, eggs, bread.',via:'text'},later(2));
 const ai=coachSays({next:null,why:null,suggest:[]});
 assert.equal(await coachLists(s,ai,later(3)),2,'Netball and Fence; never Groceries');assert.equal(ai.calls.length,2);
 assert.equal(await coachLists(s,ai,later(4)),0,'nothing changed');assert.equal(ai.calls.length,2);
 assert.equal(await coachLists(s,null,later(4)),0);
});

// ---------- finished lists put themselves away ----------
import {readyToArchive,restoreList} from '../lib/bear/lists/archive.ts';
import {archiveFinished} from '../lib/bear/lists/progress-service.ts';
import {boardView} from '../lib/bear/board/service.ts';
import {reopenTask} from '../lib/bear/services/task-edit.ts';
const daysLater=(d)=>new Date(NOW.getTime()+d*86400000);
const listNamed=async(s,title)=>(await ensureProfile(s)).lists.find(l=>l.title===title)||null;
const finishedNamed=async(s,title)=>((await ensureProfile(s)).archivedLists||[]).find(l=>l.title===title)||null;

test('when a list is ready to archive: all done, and any suggested next step has had two days',()=>{
 const base={tracks:true,done:[done('d','Sign up for netball','2026-12-11T00:00:00.000Z')],left:0,total:1,next:null,waiting:[],suggest:[],allDone:true,by:'bear',fresh:false};
 assert.ok(readyToArchive(base,NOW));
 const withStep={...base,suggest:[{title:'Put the netball days and times in the calendar',why:'x'}]};
 assert.ok(!readyToArchive(withStep,new Date('2026-12-12T23:00:00Z')),'one day on: still showing what comes next');
 assert.ok(readyToArchive(withStep,new Date('2026-12-13T00:00:00Z')),'two days on');
 assert.ok(!readyToArchive({...base,allDone:false,left:1},NOW));assert.ok(!readyToArchive({...base,tracks:false},NOW));assert.ok(!readyToArchive({...base,done:[]},NOW));
});
test('flow: the last job ticked off archives the list (nothing more to suggest); Undo, Bring back and new jobs bring it back with its history',async()=>{
 const s=await user();
 await unload(s,null,{text:'Get quotes for the fence, call the fence guy and pick a fence colour',via:'text'},NOW);
 let c=(await brainView(s,NOW)).categories.find(x=>x.title==='Fence');
 await tick(s,c,'Call the fence',later(1));await tick(s,c,'Pick a fence',later(2));
 assert.deepEqual(await archiveFinished(s,later(3)),[],'one job still open');assert.ok(await listNamed(s,'Fence'));
 await tick(s,c,'Get quotes',later(4));
 // Quotes done with a colour already picked: nothing more to suggest, so it goes straight away.
 assert.deepEqual((await archiveFinished(s,later(5))).map(x=>x.title),['Fence']);
 assert.equal(await listNamed(s,'Fence'),null);const f=await finishedNamed(s,'Fence');assert.equal(f.done,3);
 const brain=await brainView(s,later(6));assert.ok(!brain.categories.some(x=>x.title==='Fence'));assert.deepEqual(brain.finished.map(x=>x.title),['Fence']);
 assert.ok(!(await boardView(s,later(6))).lists.some(l=>l.title==='Fence'));
 // Undo (the job back to not done) brings the list back, same list.
 const quotes=(await s.list('tasks')).find(t=>t.title.startsWith('Get quotes'));await reopenTask(s,quotes.id);
 assert.equal((await listNamed(s,'Fence')).id,f.id);assert.equal(await finishedNamed(s,'Fence'),null);
 // Done again: archived again. Bring back from Finished lists.
 await completeTask(s,{taskId:quotes.id,method:null},later(7));await archiveFinished(s,later(8));assert.equal(await listNamed(s,'Fence'),null);
 assert.equal((await restoreList(s,f.id)).id,f.id);assert.ok(await listNamed(s,'Fence'));assert.equal(await restoreList(s,'nope'),null);
 // Archived again, then new fence jobs reopen it rather than starting a second Fence list.
 await archiveFinished(s,later(9));assert.equal(await listNamed(s,'Fence'),null);
 await unload(s,null,{text:'Paint the fence and buy fence paint',via:'text'},later(10));
 const back=await listNamed(s,'Fence');assert.equal(back.id,f.id,'same list');assert.equal((await ensureProfile(s)).lists.filter(l=>l.title==='Fence').length,1);
 const p=(await brainView(s,later(11))).categories.find(x=>x.id===f.id).progress;assert.equal(p.done.length,3,'its history comes back too');assert.equal(p.left,2);
});
test('flow: with a suggested next step the list waits two days, then archives itself; other lists are never archived',async()=>{
 const s=await user();
 await unload(s,null,{text:'buy uniform for netball; and sign up for netball and ask tess\'s mother if she is in the netball team',via:'text'},NOW);
 await unload(s,null,{text:'Milk, eggs, bread.',via:'text'},NOW);
 let c=await netballOf(s);for(const t of ['Ask tess','Sign up','Buy uniform'])await tick(s,c,t,later(1));
 c=await netballOf(s,later(2));assert.ok(c,'still there');assert.equal(c.progress.allDone,true);assert.deepEqual(c.progress.suggest.map(x=>x.title),['Put the netball days and times in the calendar']);
 assert.ok(await netballOf(s,daysLater(1)),'a day later: still there');
 const tickedAt=Date.parse((await s.list('tasks')).find(t=>t.title.startsWith('Buy uniform')).updatedAt);
 assert.deepEqual((await archiveFinished(s,new Date(tickedAt+2*86400000+1000))).map(x=>x.title),['Netball']);
 // Groceries, ticked off or not, and the views (Night Time…) stay.
 const g=(await brainView(s,daysLater(3))).categories.find(x=>x.title==='Groceries');assert.ok(g);
 for(const i of g.items)await completeTask(s,{taskId:i.id,method:null},daysLater(3));
 assert.deepEqual(await archiveFinished(s,daysLater(4)),[]);const lists=(await ensureProfile(s)).lists.map(l=>l.title);
 assert.ok(lists.includes('Groceries'));assert.ok(!lists.includes('Netball'));assert.ok(lists.length>=2);
});
