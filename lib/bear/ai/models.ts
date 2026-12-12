// Which AI service and which model does each kind of job. The only place model names live, so changing vendor or model is
// a setting, not a code change. Environment variables override every default (no deploy needed to roll back a model).
//   main      reading captures, triage, drafting, chat: Bear's best model
//   cheap     short yes/no checks and the list coach: small, fast and cheap
//   search    web searches that open pages: quicker and cheaper than main
//   research  background research on a task
// Only one service is wired today. BEAR_PROVIDER names it; an unknown name turns AI off (every rules path keeps working)
// rather than sending her content somewhere unexpected.
export type ModelRole='main'|'cheap'|'search'|'research';
export type ProviderId='anthropic';
type Env=Record<string,string|undefined>;
const DEFAULTS:Record<ProviderId,Record<ModelRole,string>>={
 anthropic:{main:'claude-opus-5-5',cheap:'claude-haiku-5-5',search:'claude-sonnet-5-5',research:'claude-opus-5-5'},
};
const KEY_VAR:Record<ProviderId,string>={anthropic:'ANTHROPIC_API_KEY'};
export const SUPPORTED_PROVIDERS=Object.keys(DEFAULTS) as ProviderId[];

// The configured service, or null if BEAR_PROVIDER names one that isn't wired.
export function providerId(env:Env=process.env):ProviderId|null{
 const id=(env.BEAR_PROVIDER||'anthropic').trim().toLowerCase();
 return (SUPPORTED_PROVIDERS as string[]).includes(id)?id as ProviderId:null;
}
// The key for the configured service, or null when AI is not set up.
export function providerKey(env:Env=process.env):string|null{const id=providerId(env);return id?env[KEY_VAR[id]]||null:null;}
// The model for a role. Per-role variables win, then the older per-feature ones, then the main model where a role has
// always followed it, then the default.
export function modelFor(role:ModelRole,env:Env=process.env,feature?:string):string{
 const id=providerId(env)||'anthropic';const d=DEFAULTS[id];
 const pick=(...v:(string|undefined)[])=>v.find(x=>x&&x.trim())?.trim();
 if(role==='main')return pick(env.BEAR_MODEL)||d.main;
 if(role==='cheap')return pick(feature?env[feature]:undefined,env.BEAR_CHEAP_MODEL)||d.cheap;
 if(role==='search')return pick(env.BEAR_SEARCH_MODEL)||d.search;
 return pick(env.BEAR_RESEARCH_MODEL,env.BEAR_MODEL)||d.research;
}
// The name written to the AI log for calls made outside a provider object (chat, web lookups).
export const providerName=(env:Env=process.env)=>providerId(env)||'none';
