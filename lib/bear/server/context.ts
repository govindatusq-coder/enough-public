import 'server-only';
import {approxPlace} from '@/lib/bear/rre/signup';
import {uncached} from '@/lib/bear/store/read-cache';
import {ShareError} from '@/lib/bear/board/shares';
import {ZodError} from 'zod';
import {after} from 'next/server';
import {syncOutbox} from '@/lib/bear/server/outbox-sync';
import {backgroundWork} from '@/lib/bear/server/background';
import {bearSession} from '@/lib/bear/server/session';
import {trustedWrite} from '@/lib/public-auth';
import {providerFromEnv,type StructuredModelProvider} from '@/lib/bear/ai/provider';
import {metered} from '@/lib/bear/ai/logged';
import {aiAllowed} from '@/lib/bear/ai/consent';
import {StoreError,type BearStore} from '@/lib/bear/store/store';
import {CaptureError} from '@/lib/bear/services/capture';
import {ConfirmError} from '@/lib/bear/services/task-inference';
import {isValidTimeZone,setTimeZone} from '@/lib/bear/services/timezone';

export const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
// provider is null unless the server has an AI key AND she said Bear may use AI; every web lookup follows the same rule
// (routes ask for one only when provider is set). aiConsent: her own answer, so a screen can say why AI is off.
export interface BearContext{store:BearStore;provider:StructuredModelProvider|null;user:{id:string;email:string|null;name:string;emailConfirmed?:boolean};aiAvailable:boolean;aiConsent:boolean}
export class HttpError extends Error{readonly status:number;constructor(message:string,status:number){super(message);this.status=status;}}

// Every /api/bear route: verify the user, build a request-scoped store (RLS applies),
// run the handler and translate errors into honest, non-technical messages.
// The screens that line reminders up when opened (Home, the board, the iPhone's sync), and Settings, which shows the zone.
const ZONE_READS=new Set(['/api/bear/home','/api/bear/board','/api/bear/places/sync','/api/bear/profile']);
export async function withBear(req:Request,handler:(ctx:BearContext)=>Promise<Response>,options:{write?:boolean}={}){
 const write=options.write??req.method!=='GET';
 if(write&&!trustedWrite(req))return json({error:'Request origin is not allowed.'},403);
 try{
  // Server-Timing (visible in the browser's network panel): how long checking who she is took, and the work itself.
  const t0=performance.now();
  const session=await bearSession(req);
  const tAuth=performance.now()-t0;
  if(!session)return json({error:'Sign in to give things to Bear.',signIn:'/bear/signin'},401);
  const aiConsent=await aiAllowed(session.store);
  // Metered: calls that name a `meter` are logged with their token use (lib/bear/ai/logged.ts).
  const base=aiConsent?providerFromEnv():null;const provider=base&&metered(base,session.store);
  // Bear follows the clock of the device she is using: when it reports a different time zone (she travelled, or last used a
  // computer set to another zone), the saved one changes first, so what this request plans is in her local time.
  const path0=new URL(req.url).pathname;
  const tz=req.headers.get('x-bear-time-zone');
  if(tz&&isValidTimeZone(tz)&&(write||ZONE_READS.has(path0)))await setTimeZone(session.store,tz).catch(()=>null);
  const t1=performance.now();
  const response=await handler({store:session.store,provider,user:session.user,aiAvailable:!!provider,aiConsent});
  try{response.headers.set('Server-Timing',`auth;dur=${tAuth.toFixed(0)}, work;dur=${(performance.now()-t1).toFixed(0)}`);}catch{/* a response with fixed headers: no timing */}
  // After the person changes something (or opens the main screen), refresh what the reminder job will send for them.
  const path=new URL(req.url).pathname;
  if(response.status<400&&(req.method!=='GET'||path==='/api/bear/home'||path==='/api/bear/board')&&!path.startsWith('/api/bear/me/data')){
   // Reminders on by default for anything with a due date, and Bear's prep for what's coming up, then the delivery outbox.
   const approx=approxPlace(req.headers);
   try{const bg=uncached(session.store);after(async()=>{await backgroundWork(bg,provider,{approx});await syncOutbox(bg);});}catch{/* outside a request: nothing to schedule */}
  }
  return response;
 }catch(error){return errorResponse(error);}
}
export function errorResponse(error:unknown){
 if(error instanceof HttpError||error instanceof ShareError)return json({error:error.message},error.status);
 if(error instanceof ZodError)return json({error:'Check the details and try again.',issues:error.issues.slice(0,5).map(i=>i.path.join('.'))},400);
 if(error instanceof CaptureError)return json({error:error.message,capture:error.capture},error.status);
 if(error instanceof ConfirmError)return json({error:error.message,code:error.code},error.status);
 if(error instanceof StoreError){if(error.code==='not_found')return json({error:"Bear couldn't find that."},404);if(error.code==='conflict')return json({error:'That already exists.'},409);// Bear's own wording passes through; a raw database message stays in the server log, never on her screen.
  if(!error.message.startsWith('Bear'))console.error('[bear] store',error.message);
  return json({error:error.message.startsWith('Bear')?error.message:"Bear's memory isn't reachable just now. Nothing was lost. Please try again.",code:'store_unavailable'},503);}
 if(error instanceof Error&&error.message==='not_found')return json({error:"Bear couldn't find that."},404);
 if(error instanceof Error&&error.message==='already_done')return json({error:"That's already sorted."},409);
 if(error instanceof Error&&error.message==='invalid_time')return json({error:'Pick a time that is still ahead of you.'},400);
 console.error('[bear]',error);
 return json({error:"Bear hit a snag. Nothing was lost. Please try again."},503);
}
export async function readJson(req:Request,maxBytes=256*1024){const raw=await req.text();if(new TextEncoder().encode(raw).length>maxBytes)throw new HttpError('That is too much to send at once.',413);try{return JSON.parse(raw);}catch{throw new HttpError('Check the details and try again.',400);}}
