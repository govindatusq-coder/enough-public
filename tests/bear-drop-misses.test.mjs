// Drop Bear misses fixed as general rules: venting idioms stay in her words, a list with a trailing "and remind…" is a
// list plus a job, whole sentences are separate jobs, hedges after a "?" don't become tasks, a wait names who it waits on,
// "got X" is done, and the same thing said twice is one job. Sentences here are our own, not from the blind set.
import test from 'node:test';
import assert from 'node:assert/strict';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {splitSentences,spellFix} from '../lib/bear/understand/normalise.ts';
import {splitTodos} from '../lib/bear/services/split-todos.ts';
import {person,NOW} from '../scripts/relief-benchmark.mjs';

async function drop(text,s){s=s||await person();const r=await dropBear(s,null,{text,via:'text'},{},NOW);return {r,s,open:await openTasks(s)};}
const titles=o=>o.open.map(t=>t.title);

test('venting idioms are kept in her words, not made into jobs',async()=>{
 for(const t of ['and here I am again folding washing at midnight','nobody talks to me about anything in this house']){
  const o=await drop(t);assert.deepEqual(titles(o),[],t);
 }
});

test('a vent with a job after it keeps the job on its own',async()=>{
 assert.deepEqual(titles(await drop('nobody listens to me, need to call the school about it')),['Call the school about it']);
 assert.deepEqual(titles(await drop('here I am again, need to pay the water bill')),['Pay the water bill']);
});

test('a list followed by "and remind…" is a list and a separate job',async()=>{
 const o=await drop('eggs, butter, flour and remind Priya about the excursion form');
 assert.deepEqual(o.r.routed.groups.map(g=>g.added.map(a=>a.title)),[['Eggs','Butter','Flour']]);
 assert.deepEqual(o.r.added.map(a=>a.title),['Remind Priya about the excursion form']);
});

test('a parallel list of actions for an occasion stays together',async()=>{
 const o=await drop("For Friday's concert, borrow shoes, buy ribbon and ring Mum.");
 assert.deepEqual(o.r.routed.groups[0].added.map(a=>a.title),['Borrow shoes','Buy ribbon','Ring Mum']);
});

test('"something for dinner" keeps its occasion; the rest of the list is not renamed',async()=>{
 const o=await drop('toilet paper, coffee, bananas, something for dinner tmrw');
 const items=o.r.routed.groups.flatMap(g=>g.added.map(a=>a.title));
 assert.ok(items.some(t=>/^Something for dinner/.test(t)),items.join(' | '));
 assert.ok(!items.includes('Something'));
});

test('whole sentences are separate jobs; musing tails and abbreviations are not',()=>{
 assert.deepEqual(splitSentences('Pay the gas bill. Book Leo’s haircut.'),['Pay the gas bill','Book Leo’s haircut']);
 assert.equal(splitSentences('Book Dr. Smith for Tuesday.').length,1);
 assert.equal(splitSentences('Maybe get a trampoline? I don’t know.').length,1);
 assert.equal(splitSentences('Camp says take a torch. Need to buy batteries for it.').length,1,'leans on the first sentence');
 assert.equal(splitSentences('Swim carnival on Friday. Goggles, cap, towel.').length,1,'occasion and its list go to the router');
 assert.equal(splitSentences('Mia can take Tuesday. Jo has agreed to Friday.').length,1,'an arrangement, not two jobs');
 assert.equal(splitSentences('Mon: library bag. Tue: sport uniform.').length,2,'labelled items');
 assert.equal(splitSentences('Rego’s done. Also need to book the car service.').length,2);
});

test('a hedge after a question mark marks the date unsure instead of making a task',async()=>{
 const o=await drop('renew the car insurance due fri? not sure');
 assert.deepEqual(titles(o),['Renew the car insurance']);
 assert.ok(o.open[0].unsureDate||JSON.stringify(o.open[0]).includes('unconfirmed'));
});

test('a wait names what it waits for and who the job is',async()=>{
 const o=await drop("once the plumber's quote comes in, go ahead and book him");
 assert.deepEqual(titles(o),['Book the plumber']);assert.match(JSON.stringify(o.open[0]),/plumber's quote/);
 const a=await drop('the new fridge gets delivered thursday, need to book the tip run after');
 assert.deepEqual(titles(a),['Book the tip run']);assert.match(JSON.stringify(a.open[0]),/fridge gets delivered/);
});

test('"got X" and "X\'s done" are things done, not new jobs',async()=>{
 for(const t of ['got the birthday present on the way home',"the school fees's done"])assert.deepEqual(titles(await drop(t)),[],t);
 assert.equal(titles(await drop('got to call the bank')).length,1,'"got to" is still a job');
});

test('the same thing said twice is one job',async()=>{
 const o=await drop('book the dentist for Leo');
 await dropBear(o.s,null,{text:"Leo's dentist booking",via:'text'},{},NOW);
 assert.equal((await openTasks(o.s)).length,1);
});

test('a phone charger is one thing; spelling never swaps singular and plural',()=>{
 assert.deepEqual(splitTodos('i need a new phone charger').length,1);
 assert.equal(spellFix('biscuit'),null);assert.equal(spellFix('melk'),'milk');
});

test('one thing said about several, shared verbs and facts-then-jobs become separate jobs',async()=>{
 {const o=await drop('gas, water and the strata levy are all due this month ugh');assert.deepEqual(titles(o),['Pay the gas bill','Pay the water bill','Pay the strata levy']);assert.ok(o.open.every(t=>!t.listId),'bills are jobs, not a list');}
 assert.deepEqual(titles(await drop('get the gutters cleaned and the car serviced')),['Get the gutters cleaned','Get the car serviced']);
 assert.deepEqual(titles(await drop('printer out of paper and the library books are due friday')).slice(0,1),['Get paper for the printer']);
 assert.deepEqual(titles(await drop('Note to self, the swimming bag goes back Mondays, and the canteen order needs to be in by 9am')),['Return the swimming bag','Hand in the canteen order']);
});

test('a job that leans on the vent borrows its thing',async()=>{
 assert.deepEqual(titles(await drop('Permission notes are so annoying, need to sign Leo’s')),['Sign Leo’s permission note']);
});

test('shopping typed straight before a job is shopping, then the job',async()=>{
 assert.deepEqual(titles(await drop('egs renew the rego')),['Eggs','Renew the rego']);
 const o=await drop('milk detergent, coffee, apples');
 assert.deepEqual(o.r.routed.groups[0].added.map(a=>a.title),['Milk','Detergent','Coffee','Apples']);
 assert.deepEqual((await drop('olive oil, bread')).r.routed.groups[0].added.map(a=>a.title),['Olive oil','Bread']);
 assert.deepEqual(titles(await drop('water the plants')),['Water the plants']);
});

test('door, gate and alarm codes are never kept, and the reason after them is not a job',async()=>{
 for(const t of ['the gate code at mums is 7713 in case you need to get in','alarm code: 4 2 9 0']){
  const o=await drop(t);assert.deepEqual(titles(o),[],t);
  const dump=JSON.stringify([await o.s.list('tasks'),await o.s.list('captures')]);assert.ok(!/7713|4 2 9 0/.test(dump),'code not stored');
 }
 assert.deepEqual(titles(await drop('remember to change the door code')),['Change the door code']);
});

test('hand-overs keep the person, typed in lowercase or said other ways',async()=>{
 const who=async t=>{const o=await drop(t);return [o.open[0]?.title,o.open[0]?.understood?.owner?.who];};
 assert.deepEqual(await who('tom can grab the kids from swimming'),['Grab the kids from swimming','Tom']);
 assert.deepEqual(await who('priya is in charge of booking the venue, not me'),['Book the venue','Priya']);
 assert.deepEqual(await who("leaving the christmas cards to jess this year"),['Christmas cards','Jess']);
 assert.deepEqual((await who("pop said he'll mow the lawn saturday"))[1],'Pop');
 assert.deepEqual((await who("aunty mel's on drop-off duty friday"))[1]??'none','none','"aunty mel" is two words; not guessed');
});
