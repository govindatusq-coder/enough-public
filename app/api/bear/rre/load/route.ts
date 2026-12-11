import {json,withBear} from '@/lib/bear/server/context';
import {loadGroups} from '@/lib/bear/rre/load-groups';
export const dynamic='force-dynamic';
// Lighten Load: her load in four groups (Ready for you, Due now, Hand it off, Still waiting).
export const GET=(req:Request)=>withBear(req,async({store})=>json({groups:await loadGroups(store)}));
