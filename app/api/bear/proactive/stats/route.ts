import {json,withBear} from '@/lib/bear/server/context';
import {helpFunnel} from '@/lib/bear/systems/insights';
export const dynamic='force-dynamic';
// Proactive Help, her own numbers: how often what Bear lined up was opened, helped, or was not wanted (lib/bear/systems/insights.ts).
export const GET=(req:Request)=>withBear(req,async({store})=>json(helpFunnel(await store.list('behaviour_events',{orderBy:{column:'at',ascending:false},limit:2000}))));
