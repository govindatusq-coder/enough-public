// Standing ownership (lib/bear/board/standing.ts): after Dan says yes to taking school lunches over, she can make future
// school lunches his. A new one is then filed as his and ready to send in one tap. Nothing is sent without her tap, Dan still
// says yes to each, and she can stop it. Bear doesn't prepare his jobs for her.
import test from 'node:test';
import assert from 'node:assert/strict';
import {person,NOW} from '../scripts/relief-benchmark.mjs';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {addOne} from '../lib/bear/board/service.ts';
import {MemoryShares,shareTask,respond} from '../lib/bear/board/shares.ts';
import {topicOf,standingFor,standingOffers,makeStanding,stopStanding,routeStanding,standingTip} from '../lib/bear/board/standing.ts';

test('what a hand-over is about',()=>{
 assert.deepEqual(topicOf('Hand school lunches over to Dan','Dan'),{topic:'school lunches',words:['school','lunch']});
 assert.equal(topicOf('Dan to take over the bins','Dan').topic,'bins');
 assert.equal(topicOf('Hand it over to Dan','Dan'),null,'nothing to recognise');
});

test('a new job matches only when every word of the kind is in it; hand-overs never do',()=>{
 const p={standing:[{id:'s',topic:'school lunches',words:['school','lunch'],who:'Dan',since:NOW.toISOString(),shareId:'x'}]};
 assert.equal(standingFor('Make school lunches for Friday',p).who,'Dan');assert.equal(standingFor('School lunch order for Lily',p).who,'Dan');
 assert.equal(standingFor('Pack Lily’s lunch',p),null,'“lunch” alone isn’t school lunches');
 assert.equal(standingFor('Hand school lunches over to Sam',p),null);
});

test('only a hand-over he said yes to can become his from now on; then new ones are filed as his, and she can stop it',async()=>{
 const sam=await person();const dan=await person([{role:'me',name:'Dan'}]);
 const job=await addOne(sam,{title:'Hand school lunches over to Dan'},NOW);
 const sb=new MemoryShares(sam.userId),db=new MemoryShares(dan.userId);
 const {share,link}=await shareTask(sam,sb,'Sam',job.id,{mode:'transfer',toName:'Dan',note:null});
 let p=await ensureProfile(sam);
 await assert.rejects(makeStanding(sam,p,await sb.get(share.id),NOW),/said yes/,'not before he says yes');
 assert.equal(standingOffers((await sb.mine()).sent,p).length,0);
 const token=link.split('/').pop();const {openInvite}=await import('../lib/bear/board/shares.ts');await openInvite(db,token);
 await respond(dan,db,share.id,{answer:'accept',message:null},title=>addOne(dan,{title},NOW));
 const offers=standingOffers((await sb.mine()).sent,p);assert.deepEqual(offers.map(o=>[o.who,o.topic]),[['Dan','school lunches']]);
 const st=await makeStanding(sam,p,await sb.get(share.id),NOW);p=await ensureProfile(sam);assert.equal(p.standing.length,1);
 assert.equal(standingOffers((await sb.mine()).sent,p).length,0,'offered once');
 const next=await addOne(sam,{title:'Make school lunches for Friday'},NOW);const other=await addOne(sam,{title:'Book the dentist'},NOW);
 const routed=await routeStanding(sam,p,[next.id,other.id]);
 assert.deepEqual(routed.map(r=>r.taskId),[next.id]);
 assert.deepEqual(standingTip(routed[0]),{taskId:next.id,text:'“Make school lunches for Friday” is Dan’s: Dan took on school lunches from now on. Send it to Dan?',share:{to:'Dan'}});
 const t=await sam.get('tasks',next.id);assert.equal(t.understood.owner.kind,'standing');assert.match(t.notes,/Dan took on school lunches from now on/);
 assert.equal(t.sharedOut??null,null,'nothing is sent without her tap');
 assert.equal((await sb.mine()).sent.length,1,'no new share was made');
 assert.ok(await stopStanding(sam,p,st.id));assert.equal((await ensureProfile(sam)).standing.length,0);
 assert.deepEqual(await routeStanding(sam,await ensureProfile(sam),[(await addOne(sam,{title:'Make school lunches for Monday'},NOW)).id]),[],'stopped: hers again');
});
