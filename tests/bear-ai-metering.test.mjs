// Metering: model calls a service doesn't log itself are recorded once each (service, model, tokens, time, ok) and never with
// the prompt or the answer; calls without a meter pass straight through so nothing is counted twice; a failed call is still
// recorded; a prompt's version changes with its wording, not with the date written into it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {metered,promptVersion} from '../lib/bear/ai/logged.ts';
import {ProviderError} from '../lib/bear/ai/provider.ts';

const store=()=>new MemoryBackend().for('a1a1a1a1-0000-4000-8000-000000000001');
const fake=(fail=false)=>({name:'fake',model:'fake-1',supportsVision:false,extract:async()=>{if(fail)throw new ProviderError('busy','rate_limited');return {output:{secret:'her words'},raw:{},provider:'fake',model:'fake-1b',latencyMs:7,usage:{inputTokens:120,outputTokens:30}};}});
const base={schema:{},system:'Today is 2026-12-12. Split this.',text:'pick up milk',images:[],documents:[]};

test('a metered call is logged once, with tokens and no content',async()=>{
 const s=store();const p=metered(fake(),s);
 const r=await p.extract({...base,meter:'SortParts'});assert.deepEqual(r.output,{secret:'her words'});
 const rows=await s.list('ai_inferences');assert.equal(rows.length,1);
 const [row]=rows;assert.equal(row.service,'SortParts');assert.equal(row.model,'fake-1b');assert.deepEqual(row.usage,{inputTokens:120,outputTokens:30});
 assert.equal(row.ok,true);assert.equal(row.rawOutput,null);assert.ok(!JSON.stringify(row).includes('her words')&&!JSON.stringify(row).includes('pick up milk'));
});
test('calls without a meter are not logged here (the service logs them itself)',async()=>{
 const s=store();await metered(fake(),s).extract(base);assert.equal((await s.list('ai_inferences')).length,0);
});
test('a failed call is still recorded, and the error still reaches the caller',async()=>{
 const s=store();await assert.rejects(metered(fake(true),s).extract({...base,meter:'PageEvents'}),/busy/);
 const [row]=await s.list('ai_inferences');assert.equal(row.ok,false);assert.equal(row.error,'rate_limited');
});
test('prompt version follows the wording, not the date',()=>{
 assert.equal(promptVersion('Today is 2026-12-12. Split this.'),promptVersion('Today is 2027-01-03. Split this.'));
 assert.notEqual(promptVersion('Today is 2026-12-12. Split this.'),promptVersion('Today is 2026-12-12. Split this carefully.'));
});
