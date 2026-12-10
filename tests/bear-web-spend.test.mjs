// The daily spending limit on web searches: every web call's real token use and searches are added up at the model's price,
// and once a person's day is used up (default $2), Bear stops searching until there's room again.
import test from 'node:test';
import assert from 'node:assert/strict';
import {person,NOW} from '../scripts/relief-benchmark.mjs';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {researchPending} from '../lib/bear/research/service.ts';
import {searchSignUp} from '../lib/bear/rre/signup.ts';
import {costOf,dailyWebBudgetUSD,webCallsLeft,webSpentToday,DEFAULT_DAILY_WEB_BUDGET_USD} from '../lib/bear/ai/spend.ts';

const spend=(s,service,usage,searches,at=NOW,ok=true)=>s.insert('ai_inferences',{id:crypto.randomUUID(),userId:s.userId,createdAt:at.toISOString(),updatedAt:at.toISOString(),captureId:null,service,provider:'anthropic',model:'claude-opus-5-5',promptHash:'x',rawOutput:{searches},latencyMs:0,ok,error:null,usage});
const nothing={text:'{"helpful":false}',returned:[],usage:{inputTokens:1,outputTokens:1},searches:0,model:'m'};

test('the limit is $2 a day unless the owner sets another',()=>{
 assert.equal(DEFAULT_DAILY_WEB_BUDGET_USD,2);assert.equal(dailyWebBudgetUSD({}),2);assert.equal(dailyWebBudgetUSD({BEAR_DAILY_WEB_BUDGET_USD:''}),2);
 assert.equal(dailyWebBudgetUSD({BEAR_DAILY_WEB_BUDGET_USD:'5'}),5);assert.equal(dailyWebBudgetUSD({BEAR_DAILY_WEB_BUDGET_USD:'0'}),0);assert.equal(dailyWebBudgetUSD({BEAR_DAILY_WEB_BUDGET_USD:'lots'}),2);
});

test('a call costs its tokens at the model price plus 1c a search; a timeout counts as a full call',()=>{
 assert.equal(+costOf({model:'claude-opus-5-5',usage:{inputTokens:10000,outputTokens:1000},rawOutput:{searches:2},ok:true}).toFixed(4),0.08);
 assert.equal(+costOf({model:'claude-sonnet-5-5',usage:{inputTokens:10000,outputTokens:1000},rawOutput:{searches:0},ok:true}).toFixed(4),0.03);
 assert.equal(costOf({model:'',usage:null,rawOutput:null,ok:false}),0.15);
});

test('only the last 24 hours of web calls count',async()=>{
 const s=await person();
 await spend(s,'TaskResearch',{inputTokens:100000,outputTokens:10000},3);// 0.40+0.20+0.03
 await spend(s,'WebLookup',{inputTokens:100000,outputTokens:10000},3,new Date(NOW.getTime()-25*3600e3));
 await spend(s,'Chat',{inputTokens:100000,outputTokens:10000},0);// not a web call
 assert.equal(+(await webSpentToday(s,NOW)).toFixed(2),0.63);
 assert.equal(await webCallsLeft(s,NOW,{}),9);// (2-0.63)/0.15
});

test('once the $2 is used, research stops for the day and says so on the entry',async()=>{
 const s=await person();await dropBear(s,null,{text:'Renew my passport',via:'text'},{},NOW);
 await spend(s,'WebLookup',{inputTokens:400000,outputTokens:20000},10);// $2.10
 let asked=0;const agent=async()=>{asked++;return nothing;};
 assert.equal((await researchPending(s,agent,NOW)).done,0);assert.equal(asked,0);
 assert.equal((await openTasks(s))[0].research.state,'limit');
 // Sign-up searches share the same limit.
 const r=await searchSignUp(s,async()=>{asked++;return {finding:null,usage:null,searches:0,model:''};},'netball sign-up','2026-11-16',NOW);
 assert.equal(r.why,'limit');assert.equal(asked,0);
 // A day later there's room again.
 const later=new Date(NOW.getTime()+25*3600e3);await researchPending(s,agent,later);assert.equal(asked,1);
});

test('a nearly used day only lets through what fits',async()=>{
 const s=await person();
 for(const t of ['Renew my passport','Find out when the council hard rubbish collection is','Check the school holiday dates for next year'])await dropBear(s,null,{text:t,via:'text'},{},NOW);
 await spend(s,'TaskResearch',{inputTokens:400000,outputTokens:0},0);// $1.60, room for two more calls
 // In the background Bear keeps the last few calls for what she asks for herself.
 let asked=0;await researchPending(s,async()=>{asked++;return nothing;},NOW);
 assert.equal(asked,0);
 // When she gives jobs to Bear, the rest of the day's room is used: two more calls fit.
 const ids=(await s.list('tasks',{})).map(t=>t.id);
 await researchPending(s,async()=>{asked++;return nothing;},NOW,{ids,limit:4});
 assert.equal(asked,2);
});
