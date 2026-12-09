import {json,withBear} from '@/lib/bear/server/context';
import {disconnect,isConnected} from '@/lib/bear/calendar/accounts';
import {googleConfig,revokeGoogle} from '@/lib/bear/calendar/google';
import {ensureProfile} from '@/lib/bear/services/profile';
export const dynamic='force-dynamic';
// Is Google Calendar available (set up by the owner), and has this person connected it? No tokens, no details.
export const GET=(req:Request)=>withBear(req,async({store})=>{const cfg=googleConfig();return json({available:cfg.ready,connected:cfg.ready?await isConnected(store,'google'):false});});
// Disconnect: Google is asked to revoke Bear's access, the stored tokens are deleted, and so is anything kept from that calendar.
export const DELETE=(req:Request)=>withBear(req,async({store})=>{
 await revokeGoogle(store,googleConfig(),fetch);await disconnect(store,'google');
 const p=await ensureProfile(store);if(p.calendarMoments)await store.update('profiles',p.id,{calendarMoments:{...p.calendarMoments,events:p.calendarMoments.events.filter(e=>!e.id.startsWith('g-'))}});
 return json({connected:false});
},{write:true});
