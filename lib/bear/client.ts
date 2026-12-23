'use client';
// Client fetch helpers for /api/bear. Every call reports network failure honestly.
export class ApiError extends Error{readonly status:number;readonly body:Record<string,unknown>;constructor(message:string,status:number,body:Record<string,unknown>={}){super(message);this.status=status;this.body=body;}}
export const OFFLINE_MESSAGE="You're offline. Bear will be here when you're back.";
async function parse(res:Response){let body:Record<string,unknown>={};try{body=await res.json();}catch{/* no body */}
 if(!res.ok)throw new ApiError(typeof body.error==='string'?body.error:res.status===401?'Sign in to give things to Bear.':res.status===413?'That photo is too big to send. Try a screenshot of it, or a smaller photo.':`Bear hit a snag (${res.status}). Please try again.`,res.status,body);return body;}
// Every call says which time zone this phone or computer is on right now, so Bear plans in the clock she is looking at.
const zone=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'';}catch{return '';}};
async function run(input:string,init?:RequestInit){const tz=zone();const headers=new Headers(init?.headers);if(tz)headers.set('X-Bear-Time-Zone',tz);
 try{return await fetch(input,{credentials:'same-origin',...init,headers});}catch{throw new ApiError(typeof navigator!=='undefined'&&!navigator.onLine?OFFLINE_MESSAGE:'Bear could not reach the server. Check your connection and try again.',0);}}
// The last answer for each screen, kept in this tab's memory only (never on the phone's storage), so going back to a screen
// shows it straight away while the fresh one loads. Cleared when she's signed out.
const last=new Map<string,unknown>();
export const peek=<T,>(path:string):T|null=>(last.get(path) as T|undefined)??null;
export const forget=()=>last.clear();
export async function apiGet<T=Record<string,unknown>>(path:string):Promise<T>{
 try{const r=await parse(await run(path,{headers:{Accept:'application/json'}})) as T;last.set(path,r);if(last.size>40)last.delete(last.keys().next().value!);return r;}
 catch(e){if((e as ApiError).status===401)last.clear();throw e;}}
// Anything that changes Bear's data tells the rest of the screen (e.g. the Bear Ideas badge) to refresh.
const changed=()=>{try{window.dispatchEvent(new Event('bear-changed'));}catch{/* not in a browser */}};
// Small changes are sent with keepalive, so a tick, a move or a rename still reaches Bear if the app is closed straight after.
export async function apiSend<T=Record<string,unknown>>(path:string,body:unknown,method='POST'):Promise<T>{const json=JSON.stringify(body);const r=await parse(await run(path,{method,headers:{'Content-Type':'application/json',Accept:'application/json'},body:json,keepalive:json.length<16000})) as T;changed();return r;}
export async function apiForm<T=Record<string,unknown>>(path:string,form:FormData):Promise<T>{const r=await parse(await run(path,{method:'POST',body:form,headers:{Accept:'application/json'}})) as T;changed();return r;}
