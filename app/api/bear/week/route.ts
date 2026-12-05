import {json,withBear} from '@/lib/bear/server/context';
import {weekView} from '@/lib/bear/services/messages';
export const dynamic='force-dynamic';
// The week ahead and the week just done, for the card the weekly note opens.
export const GET=(req:Request)=>withBear(req,async({store})=>json(await weekView(store)));
