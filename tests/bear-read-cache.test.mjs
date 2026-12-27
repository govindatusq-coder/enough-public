import test from 'node:test';import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {withReadCache,uncached} from '../lib/bear/store/read-cache.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {stamp} from '../lib/bear/store/store.ts';

// Counts the reads that reach the store underneath.
function counted(){const inner=new MemoryBackend().for(globalThis.crypto.randomUUID());const n={list:0,get:0};
 const spy=Object.create(inner);spy.list=(...a)=>{n.list++;return inner.list(...a);};spy.get=(...a)=>{n.get++;return inner.get(...a);};
 return {inner,spy,n};}
const task=(userId,title,status='open')=>stamp(userId,{title,status,source:'text'});

test('the same read within a request reaches the database once',async()=>{
 const {spy,n}=counted();const s=withReadCache(spy);
 await s.insert('tasks',task(s.userId,'Milk'));
 const q={where:[{column:'status',value:'open'}]};
 const [a,b]=await Promise.all([s.list('tasks',q),s.list('tasks',q)]);const c=await s.list('tasks',q);
 assert.equal(n.list,1);assert.deepEqual(a,b);assert.deepEqual(a,c);
 await s.list('tasks',{});assert.equal(n.list,2,'a different query is its own read');
});

test('a write to a table forgets what was read from it, and only that table',async()=>{
 const {spy,n}=counted();const s=withReadCache(spy);await ensureProfile(s);
 const t=await s.insert('tasks',task(s.userId,'Milk'));
 await s.list('tasks');await s.list('profiles',{limit:1});const before=n.list;
 await s.update('tasks',t.id,{status:'done'});
 assert.equal((await s.list('tasks'))[0].status,'done','sees its own write');
 assert.equal((await s.get('tasks',t.id)).status,'done');
 await s.list('profiles',{limit:1});
 assert.equal(n.list,before+1,'profiles still remembered, tasks read again');
 await s.remove('tasks',t.id);assert.equal((await s.list('tasks')).length,0);assert.equal(await s.get('tasks',t.id),null);
});

test('each caller gets its own copy',async()=>{
 const {spy}=counted();const s=withReadCache(spy);await s.insert('tasks',task(s.userId,'Milk'));
 const a=await s.list('tasks');a[0].title='changed';a.push({});
 const b=await s.list('tasks');assert.equal(b.length,1);assert.equal(b[0].title,'Milk');
});

test('a failed read is not remembered',async()=>{
 const {inner}=counted();let fail=true;const spy=Object.create(inner);
 spy.list=(...a)=>fail?Promise.reject(new Error('down')):inner.list(...a);
 const s=withReadCache(spy);await assert.rejects(s.list('tasks'));fail=false;
 assert.deepEqual(await s.list('tasks'),[]);
});

test('nothing is remembered for long, and background work can skip the cache',async()=>{
 const {inner,spy,n}=counted();const s=withReadCache(spy);
 await s.list('tasks');await inner.insert('tasks',task(s.userId,'Bread'));// changed elsewhere (another device)
 assert.equal((await s.list('tasks')).length,0,'within the moment: remembered');
 const realNow=Date.now;Date.now=()=>realNow()+2500;
 try{assert.equal((await s.list('tasks')).length,1,'after two seconds: read again');}finally{Date.now=realNow;}
 assert.equal(uncached(s),spy);assert.equal(uncached(spy),spy);assert.equal(withReadCache(s),s,'never wrapped twice');
 assert.equal(s.userId,inner.userId);assert.ok(n.list>=2);
});
