import 'server-only';
import {firstName} from '../domain/names.ts';
import {signedIn} from '@/lib/supabase/server';
import {SupabaseStore} from '@/lib/bear/store/supabase';
import {MemoryBackend} from '@/lib/bear/store/memory';
import {loadProfile} from '@/lib/bear/services/profile';
import type {BearStore} from '@/lib/bear/store/store';
import {withReadCache} from '@/lib/bear/store/read-cache';

// Local harness: with BEAR_DEV_STORE=memory the app runs against an in-process store for a
// fixed local user, so screens and browser tests work without Supabase. It can never shadow a
// real backend: it is ignored whenever a Supabase URL is configured or the app runs on Vercel.
const g=globalThis as unknown as {__bearDevBackend?:MemoryBackend};
export function devStore():{store:BearStore;user:{id:string;email:string|null;name:string}}|null{
 if(process.env.BEAR_DEV_STORE!=='memory'||process.env.NEXT_PUBLIC_SUPABASE_URL||process.env.VERCEL)return null;
 g.__bearDevBackend??=new MemoryBackend();
 const id=process.env.BEAR_DEV_USER_ID||'00000000-0000-4000-8000-000000000001';
 return {store:g.__bearDevBackend.for(id),user:{id,email:'dev@loadbear.local',name:process.env.BEAR_DEV_NAME||''}};
}
export async function bearSession(req?:Request):Promise<{store:BearStore;user:{id:string;email:string|null;name:string;emailConfirmed?:boolean};loadProfile:()=>ReturnType<typeof loadProfile>}|null>{
 const dev=devStore();if(dev){const store=withReadCache(dev.store);return {...dev,store,loadProfile:()=>loadProfile(store)};}
 if(!process.env.NEXT_PUBLIC_SUPABASE_URL)return null;
 const {db,user}=await signedIn(req);if(!user)return null;
 const store=withReadCache(new SupabaseStore(user.id,db));
 // With "Confirm email" off, Supabase marks accounts confirmed at sign-up; only a confirmation
 // that came later (the person clicked a link) proves the address.
 const confirmed=!!user.email_confirmed_at&&new Date(user.email_confirmed_at).getTime()-new Date(user.created_at).getTime()>10000;
 return {store,user:{id:user.id,email:user.email||null,name:firstName(user.user_metadata),emailConfirmed:confirmed},loadProfile:()=>loadProfile(store)};
}

