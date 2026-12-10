// What web searching costs each person, and the daily limit on it. Every web call (research for her entries, sign-up
// searches, lookups, reading a link, gift ideas) records its token use and number of searches; this adds them up at the
// model's price over the last 24 hours. A new call goes ahead only while there's room for one more.
// The limit is the same for every account for now (there are no paid plans yet): BEAR_DAILY_WEB_BUDGET_USD, default $2.
import type {BearStore} from '../store/store.ts';
import type {AIInference} from '../domain/types.ts';

export const WEB_SERVICES=['TaskResearch','WebLookup','GiftResearch'] as const;
export const DEFAULT_DAILY_WEB_BUDGET_USD=2;
export const SEARCH_USD=0.01;// $10 per 1,000 web searches
// The most one call is expected to cost (three searches and a long answer): a call needs this much room left.
export const ONE_CALL_USD=0.15;
// A call that failed without reporting its use (a timeout) may still have been charged: counted as one full call.
const UNKNOWN_USD=ONE_CALL_USD;
// Dollars per million tokens, input and output. A model not listed is priced at the dearest listed, so it's never undercounted.
const PRICES:[RegExp,number,number][]=[[/fable/i,8,40],[/opus/i,4,20],[/sonnet/i,2,10],[/haiku/i,0.5,2.5]];

export function dailyWebBudgetUSD(env:Record<string,string|undefined>=process.env):number{
 const raw=env.BEAR_DAILY_WEB_BUDGET_USD;const n=raw===undefined||raw.trim()===''?NaN:Number(raw);
 return Number.isFinite(n)&&n>=0?n:DEFAULT_DAILY_WEB_BUDGET_USD;
}
export function costOf(i:Pick<AIInference,'model'|'usage'|'rawOutput'|'ok'>):number{
 const searches=Number((i.rawOutput as {searches?:unknown}|null)?.searches)||0;
 if(!i.usage)return i.ok?searches*SEARCH_USD:Math.max(UNKNOWN_USD,searches*SEARCH_USD);
 const price=PRICES.find(([re])=>re.test(i.model||''))||PRICES[0];
 return (i.usage.inputTokens*price[1]+i.usage.outputTokens*price[2])/1e6+searches*SEARCH_USD;
}
export async function webSpentToday(store:BearStore,now=new Date()):Promise<number>{
 const since=now.getTime()-24*3600e3;let total=0;
 for(const service of WEB_SERVICES)for(const i of await store.list('ai_inferences',{where:[{column:'service',value:service}]}))
  if(Date.parse(i.createdAt)>=since)total+=costOf(i);
 return total;
}
// How many more web calls fit in today's limit (0 when it's used up).
export async function webCallsLeft(store:BearStore,now=new Date(),env:Record<string,string|undefined>=process.env):Promise<number>{
 const left=dailyWebBudgetUSD(env)-await webSpentToday(store,now);
 return left<ONE_CALL_USD?0:Math.floor(left/ONE_CALL_USD);
}
