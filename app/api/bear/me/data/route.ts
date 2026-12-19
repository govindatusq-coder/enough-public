import {createClient} from '@supabase/supabase-js';
import {HttpError,json,readJson,withBear} from '@/lib/bear/server/context';
import {serverClient} from '@/lib/supabase/server';
import {bearerToken} from '@/lib/public-auth';
import {randomBytes} from 'node:crypto';
import {removeOutbox} from '@/lib/bear/server/outbox-robot';
import {sharesForRequest} from '@/lib/bear/server/robot-shares';
import {delegationRows} from '@/lib/bear/server/sharebear-rows';
import {exportMyData} from '@/lib/bear/services/export';
export const dynamic='force-dynamic';
export const maxDuration=60;
// A copy of everything this person has in Load Bear, as a JSON download: her own records, plus the hand-overs she sent by
// text or link (they're kept apart from her records). Read-only.
export const GET=(req:Request)=>withBear(req,async({store,user})=>{
 const extra:Record<string,unknown>={};
 try{const rows=await delegationRows();if(rows)extra.shareBearRequests=await rows.byOwner(user.id);}catch{/* listed as unavailable below */}
 try{const mine=await (await sharesForRequest(store)).mine();extra.householdShares=mine;}catch{/* table not there yet */}
 const data=await exportMyData(store,extra);
 return new Response(JSON.stringify(data,null,1),{headers:{'content-type':'application/json; charset=utf-8','content-disposition':`attachment; filename="load-bear-data-${data.exportedAt.slice(0,10)}.json"`,'cache-control':'no-store'}});
});
// Delete everything this person has in Load Bear: records, stored files, forms, reminders, settings. Irreversible, and only after
// the person types DELETE. The sign-in itself is removed too (with the service-role key, or the bear_delete_my_login database
// function); if neither is set up the sign-in (email and password) remains and the response says so, so Bear never claims more than it did.
export const DELETE=(req:Request)=>withBear(req,async({store,user})=>{
 const body=await readJson(req,512) as {confirm?:string};
 if(body.confirm!=='DELETE')throw new HttpError('Type DELETE to confirm.',400);
 await removeOutbox(user.id).catch(()=>{});   // the reminder job's copy goes first
 // Shares she sent are deleted; shares sent to her are let go (the sender sees them as declined). Missing table = nothing to remove.
 // Share Bear by text: her requests (and the numbers she entered) go too; any link someone still has stops working.
 try{const rows=await delegationRows();if(rows)for(const d of await rows.byOwner(user.id))await rows.remove(d.id);}catch{/* reported below with the shares */}
 let sharesLeft=false;try{await (await sharesForRequest(store)).eraseMine();}catch(e){sharesLeft=!/database update/.test(String((e as Error)?.message));}
 const {leftover}=await store.eraseAll();if(sharesLeft)leftover.push('bear_shares');
 let loginRemoved=false;const key=process.env.SUPABASE_SERVICE_ROLE_KEY,url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 if(key&&url){try{const admin=createClient(url,key,{auth:{persistSession:false}});const {error}=await admin.auth.admin.deleteUser(user.id);loginRemoved=!error;}catch{loginRemoved=false;}}
 // Without the service-role key: the database function that lets her delete only her own sign-in
 // (supabase/migrations/20261219120000_bear_delete_my_login.sql), called as her.
 const db=(store as {db?:{rpc:(fn:string)=>PromiseLike<{data:unknown;error:unknown}>}}).db;
 if(!loginRemoved&&db?.rpc){try{const {data,error}=await db.rpc('bear_delete_my_login');loginRemoved=!error&&data===true;}catch{loginRemoved=false;}}
 // Neither available: lock the sign-in as her (a random password nobody knows, her profile details cleared, every session ended),
 // so it can no longer be used. Only her email address stays in the sign-in list until it can be removed.
 let loginLocked=loginRemoved;
 if(!loginRemoved)loginLocked=await lockLogin(req);
 try{if(process.env.NEXT_PUBLIC_SUPABASE_URL)await (await serverClient()).auth.signOut();}catch{/* the data is gone; the session just ends */}
 return json({deleted:true,loginRemoved,loginLocked,historyKept:leftover.length>0});
},{write:true});

async function lockLogin(req:Request):Promise<boolean>{
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;if(!url||!key)return false;
 try{
  const token=bearerToken(req)||(await (await serverClient()).auth.getSession()).data.session?.access_token;if(!token)return false;
  const headers={apikey:key,authorization:`Bearer ${token}`,'content-type':'application/json'};
  const r=await fetch(`${url}/auth/v1/user`,{method:'PUT',headers,body:JSON.stringify({password:randomBytes(32).toString('base64url'),data:{}})});
  if(!r.ok)return false;
  await fetch(`${url}/auth/v1/logout?scope=global`,{method:'POST',headers}).catch(()=>null);
  return true;
 }catch{return false;}
}
