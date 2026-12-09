import {HttpError,withBear} from '@/lib/bear/server/context';
import {newState,pkce} from '@/lib/bear/calendar/graph';
import {googleAuthorizeUrl,googleConfig} from '@/lib/bear/calendar/google';
import {publicOrigin} from '@/lib/bear/server/calendar';
export const dynamic='force-dynamic';
// Start Google sign-in (read-only calendar access). The one-time state and PKCE verifier live in a short-lived, httpOnly
// cookie only the callback can read; the client secret never reaches the browser.
export const GET=(req:Request)=>withBear(req,async()=>{
 const cfg=googleConfig();if(!cfg.ready)throw new HttpError('Google Calendar isn’t set up yet.',404);
 const {verifier,challenge}=pkce();const state=newState();const redirectUri=publicOrigin(req)+'/api/bear/google/callback';
 const back=new URL(req.url).searchParams.get('back');const cookie=Buffer.from(JSON.stringify({state,verifier,back:back&&/^\/bear\/[\w/?=&%-]*$/.test(back)?back:null})).toString('base64url');
 return new Response(null,{status:302,headers:{Location:googleAuthorizeUrl(cfg,{redirectUri,state,challenge}),'Cache-Control':'private, no-store',
  'Set-Cookie':`bear_g_oauth=${cookie}; Max-Age=600; Path=/api/bear/google; HttpOnly; SameSite=Lax${redirectUri.startsWith('https')?'; Secure':''}`}});
});
