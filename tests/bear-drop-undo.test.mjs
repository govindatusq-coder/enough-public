// One-tap Undo after a drop: the jobs and list items a drop made go, the jobs it changed go back (a ticked-off job reopens
// and its completion goes), lists it started go, and anything she has changed herself since is kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {openTasks,addOne} from '../lib/bear/board/service.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {listsOf} from '../lib/bear/board/logic.ts';
import {recordDrop,snapshotForUndo,undoDrop,UNDO_FOR_MS} from '../lib/bear/understand/undo.ts';
import {person,NOW} from '../scripts/relief-benchmark.mjs';

// What the dump route does: snapshot, drop, record.
async function drop(s,text,now=NOW){const before=await snapshotForUndo(s);const r=await dropBear(s,null,{text,via:'text'},{},now);return {r,undoId:await recordDrop(s,before,now)};}
const titles=async s=>(await openTasks(s)).map(t=>t.title).sort();

test('undo takes back the jobs, list items and lists one drop made, and nothing else',async()=>{
 const s=await person();await addOne(s,{title:'Renew passport',listId:null},NOW);
 const listsBefore=listsOf(await ensureProfile(s)).map(l=>l.id);
 const {undoId}=await drop(s,"For Friday's concert, borrow shoes, buy ribbon and ring Mum. Also pay the water bill.");
 assert.ok(undoId);assert.ok((await openTasks(s)).length>=4);
 const r=await undoDrop(s,undoId,new Date(NOW.getTime()+60000));
 assert.deepEqual(await titles(s),['Renew passport']);
 assert.deepEqual(listsOf(await ensureProfile(s)).map(l=>l.id),listsBefore,'the list that drop started is gone; her own lists stay');
 assert.ok(r.removed>=4);assert.deepEqual(r.kept,[]);
});

test('a job a drop ticked off opens again, and its completion goes',async()=>{
 const s=await person();const t=await addOne(s,{title:'Pay gas bill',listId:null},NOW);
 const {undoId}=await drop(s,'finally paid the gas');
 assert.equal((await s.get('tasks',t.id)).status,'done');
 await undoDrop(s,undoId,new Date(NOW.getTime()+60000));
 assert.equal((await s.get('tasks',t.id)).status,'open');
 assert.equal((await s.list('completions')).filter(c=>c.taskId===t.id).length,0);
});

test('anything she changed herself since is kept, and said so',async()=>{
 const s=await person();const {undoId}=await drop(s,'book the dentist for Leo and pay the rego');
 const [a]=await openTasks(s);await new Promise(r=>setTimeout(r,5));await s.update('tasks',a.id,{title:'Book Leo’s dentist (Dr Tan)'});
 const r=await undoDrop(s,undoId,new Date(NOW.getTime()+60000));
 assert.deepEqual(r.kept,['Book Leo’s dentist (Dr Tan)']);assert.deepEqual(await titles(s),['Book Leo’s dentist (Dr Tan)']);
});

test('undo works once, within two hours; a drop that changed nothing has no undo',async()=>{
 const s=await person();const {undoId}=await drop(s,'pay the rego');
 await assert.rejects(undoDrop(s,undoId,new Date(NOW.getTime()+UNDO_FOR_MS+1000)),/too old/);
 await undoDrop(s,undoId,new Date(NOW.getTime()+60000));
 await assert.rejects(undoDrop(s,undoId,new Date(NOW.getTime()+120000)),/already been undone/);
 await assert.rejects(undoDrop(s,'nope',NOW),/can’t be undone/);
 const quiet=await drop(s,'ugh what a day');assert.equal(quiet.undoId,null);
});

test('undo on an account still using Bear\'s starting lists leaves every list in place',async()=>{
 const s=await person();const p=await ensureProfile(s);await s.update('profiles',p.id,{lists:undefined});
 assert.equal((await ensureProfile(s)).lists,undefined);
 const {undoId}=await drop(s,'book the dentist for Leo and pay the rego');
 const r=await undoDrop(s,undoId,new Date(NOW.getTime()+60000));
 const after=(await ensureProfile(s)).lists;
 assert.ok(after===undefined||after.length>=6,'her lists are not wiped');
 assert.equal(r.listsRemoved,0);
});
