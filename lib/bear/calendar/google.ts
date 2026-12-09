// Google Calendar, read only, for Proactive Help: the next few weeks of events, so Bear can prepare for camp, a trip or a party
// (lib/bear/systems/calendar-moments.ts keeps only those, as title and day). OFF unless the owner sets up a Google Cloud app
// (BEAR_GOOGLE_CLIENT_ID, BEAR_GOOGLE_CLIENT_SECRET) and the token key (BEAR_TOKEN_KEY). Sign-in uses PKCE and a one-time
// state; tokens are stored encrypted (accounts.ts), never sent to the browser. Bear never writes to a Google calendar.
// All network goes through an injected fetch, so tests use a local stand-in.
import type {BearStore} from '../store/store.ts';
import type {Fetch} from './graph.ts';
import {loadTokens,saveTokens,type Tokens} from './accounts.ts';

export const GOOGLE_SCOPES=['https://www.googleapis.com/auth/calendar.events.readonly'] as const;
export interface GoogleConfig{ready:boolean;missing:string[];clientId:string|null;clientSecret:string|null;tokenKey:string|null;authUrl:string;tokenUrl:string;revokeUrl:string;apiBase:string}
export function googleConfig(env:Record<string,string|undefined>=process.env):GoogleConfig{
 const clientId=env.BEAR_GOOGLE_CLIENT_ID||null,clientSecret=env.BEAR_GOOGLE_CLIENT_SECRET||null,tokenKey=env.BEAR_TOKEN_KEY||null;
 const keyOk=!!tokenKey&&Buffer.from(tokenKey,'base64').length===32;
 const missing=[['BEAR_GOOGLE_CLIENT_ID',!!clientId],['BEAR_GOOGLE_CLIENT_SECRET',!!clientSecret],['BEAR_TOKEN_KEY',keyOk]].filter(([,ok])=>!ok).map(([n])=>n as string);
 const strip=(u:string)=>u.replace(/\/$/,'');
 return {ready:missing.length===0,missing,clientId,clientSecret,tokenKey,
  authUrl:env.BEAR_GOOGLE_AUTH_URL||'https://accounts.google.com/o/oauth2/v2/auth',tokenUrl:env.BEAR_GOOGLE_TOKEN_URL||'https://oauth2.googleapis.com/token',
  revokeUrl:env.BEAR_GOOGLE_REVOKE_URL||'https://oauth2.googleapis.com/revoke',apiBase:strip(env.BEAR_GOOGLE_API_BASE||'https://www.googleapis.com/calendar/v3')};
}
export function googleAuthorizeUrl(c:GoogleConfig,o:{redirectUri:string;state:string;challenge:string}){
 const u=new URL(c.authUrl);
 // offline + consent: Google only hands back a refresh token when asked like this, and Bear needs one to read again later.
 for(const [k,v] of Object.entries({client_id:c.clientId!,response_type:'code',redirect_uri:o.redirectUri,scope:GOOGLE_SCOPES.join(' '),state:o.state,
  code_challenge:o.challenge,code_challenge_method:'S256',access_type:'offline',prompt:'consent',include_granted_scopes:'false'}))u.searchParams.set(k,v);
 return u.toString();
}
async function token(c:GoogleConfig,body:Record<string,string>,f:Fetch,now:Date):Promise<Tokens&{scope:string}>{
 const res=await f(c.tokenUrl,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:c.clientId!,client_secret:c.clientSecret!,...body}).toString()});
 const j=await res.json().catch(()=>({})) as {access_token?:string;refresh_token?:string;expires_in?:number;scope?:string;error?:string};
 if(!res.ok||!j.access_token)throw new Error(j.error||'token_error');
 return {accessToken:j.access_token,refreshToken:j.refresh_token||null,expiresAt:new Date(now.getTime()+(j.expires_in||3600)*1000).toISOString(),scope:j.scope||''};
}
// Google lets people untick permissions on its consent screen: without calendar access, nothing is saved.
export async function completeGoogle(store:BearStore,c:GoogleConfig,o:{code:string;redirectUri:string;verifier:string},f:Fetch,now=new Date()){
 const t=await token(c,{grant_type:'authorization_code',code:o.code,redirect_uri:o.redirectUri,code_verifier:o.verifier},f,now);
 if(t.scope&&!GOOGLE_SCOPES.every(s=>t.scope.split(' ').includes(s)))throw new Error('scope_not_granted');
 await saveTokens(store,{accessToken:t.accessToken,refreshToken:t.refreshToken,expiresAt:t.expiresAt},c.tokenKey!,[...GOOGLE_SCOPES],now,'google');
}
export function googleTokenGetter(store:BearStore,c:GoogleConfig,f:Fetch,clock:()=>Date=()=>new Date()){
 return async(force:boolean)=>{
  const now=clock();const t=await loadTokens(store,c.tokenKey!,'google');if(!t)throw new Error('not_connected');
  if(!force&&Date.parse(t.expiresAt)-now.getTime()>120000)return t.accessToken;
  if(!t.refreshToken)throw new Error('reconnect_needed');
  const next=await token(c,{grant_type:'refresh_token',refresh_token:t.refreshToken},f,now).catch(()=>{throw new Error('reconnect_needed');});
  await saveTokens(store,{accessToken:next.accessToken,refreshToken:next.refreshToken||t.refreshToken,expiresAt:next.expiresAt},c.tokenKey!,[...GOOGLE_SCOPES],now,'google');
  return next.accessToken;
 };
}
// The next `days` of her primary calendar, title and day only, in her time zone. Cancelled and private events are skipped.
export function googleReader(c:GoogleConfig,getToken:(force:boolean)=>Promise<string>,f:Fetch){
 return async(now:Date,days:number,tz:string):Promise<{id:string;title:string;date:string}[]|'unavailable'>=>{
  const q=new URLSearchParams({timeMin:now.toISOString(),timeMax:new Date(now.getTime()+days*864e5).toISOString(),singleEvents:'true',orderBy:'startTime',maxResults:'250',timeZone:tz,
   fields:'items(id,summary,status,visibility,start)'});
  try{
   const go=async(force:boolean)=>f(`${c.apiBase}/calendars/primary/events?${q}`,{headers:{Authorization:'Bearer '+await getToken(force)}});
   let res=await go(false);if(res.status===401)res=await go(true);if(!res.ok)return 'unavailable';
   const j=await res.json() as {items?:{id?:string;summary?:string;status?:string;visibility?:string;start?:{date?:string;dateTime?:string}}[]};
   return (j.items||[]).filter(e=>e.id&&e.summary&&e.status!=='cancelled'&&e.visibility!=='private'&&e.visibility!=='confidential')
    .map(e=>({id:'g-'+e.id!.slice(-40),title:e.summary!.slice(0,200),date:(e.start?.date||e.start?.dateTime||'').slice(0,10)})).filter(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.date));
  }catch{return 'unavailable';}
 };
}
// Disconnect: ask Google to revoke Bear's access (best effort), then delete the stored tokens.
export async function revokeGoogle(store:BearStore,c:GoogleConfig,f:Fetch){
 const t=c.tokenKey?await loadTokens(store,c.tokenKey,'google').catch(()=>null):null;
 if(t)await f(`${c.revokeUrl}?token=${encodeURIComponent(t.refreshToken||t.accessToken)}`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'}}).catch(()=>null);
}
