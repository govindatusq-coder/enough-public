import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {json} from '@/lib/bear/server/context';
import {SupabaseStore} from '@/lib/bear/store/supabase';
import {runWatchers} from '@/lib/bear/agent/backgroundWatcher';
import {agentDeps} from '@/lib/bear/server/agent';
import {pushWatchNotices} from '@/lib/bear/server/watch-push';
export const dynamic='force-dynamic';
export const maxDuration=120;
// Background watchers on a timer (the GitHub Actions schedule calls this every 15 minutes; Vercel's own cron is daily).
// For each person with a watch that is due: reconcile uncertain sends first, then replies and escalations. It needs the
// caller's secret AND the service-role key, because it reads across people; otherwise it does nothing (watchers still run
// whenever she opens the app or tells Bear something). Counts only in the response.
export async function GET(req:Request){
 const secret=process.env.BEAR_CRON_SECRET;const authed=!!secret&&req.headers.get('authorization')===`Bearer ${secret}`;
 const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!authed||!serviceKey)return json({checked:0,skipped:'runs_on_open_and_capture'});
 const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,serviceKey,{auth:{persistSession:false}});
 const now=new Date();const runKey=String(Math.floor(now.getTime()/600000));
 const lock=await admin.from('bear_job_runs').insert({job:'watchers',run_key:runKey});
 if(lock.error?.code==='23505')return json({checked:0,skipped:'already_ran_this_window'});
 const {data,error}=await admin.from('bear_watches').select('user_id').eq('status','active').lte('next_check_at',now.toISOString()).limit(500);
 if(error)return json({checked:0,skipped:error.code==='42P01'?'migration_not_applied':'watches_unavailable'});
 let checked=0,reconciled=0,users=0,failed=0,pushed=0;
 for(const userId of new Set((data||[]).map(r=>r.user_id as string))){users++;
  try{const store=new SupabaseStore(userId,admin);const r=await runWatchers(store,now,{mailer:(await agentDeps(store)).mailer});checked+=r.checked;reconciled+=r.reconciled;
   pushed+=await pushWatchNotices(userId,r.notices,now).catch(()=>0);}
  catch{failed++;}   // one person's problem never stops anyone else's checks
 }
 return json({users,checked,reconciled,failed,pushed});
}
