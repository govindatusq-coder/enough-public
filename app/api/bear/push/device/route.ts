import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {stamp} from '@/lib/bear/store/store';
import {apnsEndpoint,isApns} from '@/lib/bear/services/apns';
import type {PushSubscriptionRow} from '@/lib/bear/domain/types';
export const dynamic='force-dynamic';
// The iPhone app's address for notifications sent from Load Bear's server (an Apple device token). Saved with her other push
// addresses; the reminder job uses it once the server has its Apple key. The token says nothing about her or where she is.
const schema=z.object({token:z.string().regex(/^[0-9a-fA-F]{64,200}$/),env:z.enum(['production','sandbox']),team:z.string().regex(/^[A-Z0-9]{10}$/).nullable().optional()}).strict();
export const POST=(req:Request)=>withBear(req,async({store})=>{
 const d=schema.parse(await readJson(req));const endpoint=apnsEndpoint({token:d.token,env:d.env,team:d.team??null});
 const mine=(await store.list('push_subscriptions')).filter(s=>isApns(s.endpoint));
 if(mine.some(s=>s.endpoint===endpoint))return json({ok:true,saved:false});
 // A new token from the same phone replaces the old one (iOS issues a new one after a restore or reinstall); keep at most three phones.
 const oldest=[...mine].sort((a,b)=>a.createdAt.localeCompare(b.createdAt));for(const s of oldest.slice(0,Math.max(0,mine.length-2)))await store.remove('push_subscriptions',s.id);
 await store.insert('push_subscriptions',stamp<PushSubscriptionRow>(store.userId,{endpoint,keys:{p256dh:'apns',auth:'apns'},userAgent:req.headers.get('user-agent')?.slice(0,200)||null}));
 return json({ok:true,saved:true},201);
});
