import {HttpError,withBear} from '@/lib/bear/server/context';
import {completeGoogle,googleConfig} from '@/lib/bear/calendar/google';
import {publicOrigin} from '@/lib/bear/server/calendar';
import {ensureProfile} from '@/lib/bear/services/profile';
export const dynamic='force-dynamic';
const back=(origin:string,status:string,to?:string|null)=>new Response(null,{status:302,headers:{Location:`${origin}${to||'/bear/me'}${to&&to.includes('?')?'&':'?'}google=${status}`,'Cache-Control':'private, no-store',
 'Set-Cookie':'bear_g_oauth=; Max-Age=0; Path=/api/bear/google; HttpOnly; SameSite=Lax'}});
// Google sends her back here with a one-time code. The state must match the cookie from connect, and only then is the code
// exchanged. If she unticked calendar access on Google's screen, nothing is saved.
export const GET=(req:Request)=>withBear(req,async({store})=>{
 const cfg=googleConfig();if(!cfg.ready)throw new HttpError('Google Calendar isn’t set up yet.',404);
 const url=new URL(req.url);const origin=publicOrigin(req);
 const jar=Object.fromEntries((req.headers.get('cookie')||'').split(/;\s*/).map(c=>{const i=c.indexOf('=');return [c.slice(0,i),c.slice(i+1)];}));
 let saved:{state:string;verifier:string;back?:string|null}|null=null;try{saved=JSON.parse(Buffer.from(jar.bear_g_oauth||'','base64url').toString());}catch{saved=null;}
 const code=url.searchParams.get('code'),state=url.searchParams.get('state');
 if(url.searchParams.get('error')||!code||!state||!saved||saved.state!==state)return back(origin,'error');
 try{await completeGoogle(store,cfg,{code,redirectUri:origin+'/api/bear/google/callback',verifier:saved.verifier},fetch);}
 catch(e){return back(origin,(e as Error).message==='scope_not_granted'?'no_access':'error',saved.back);}
 // Read it at the next chance (rather than waiting up to six hours from the last Outlook read).
 const p=await ensureProfile(store);if(p.calendarMoments)await store.update('profiles',p.id,{calendarMoments:{...p.calendarMoments,at:new Date(0).toISOString()}});
 return back(origin,'connected',saved.back);
});
