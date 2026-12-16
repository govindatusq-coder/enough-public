import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {hideFromLoad,loadView} from '@/lib/bear/rre/load-groups';
export const dynamic='force-dynamic';
// Lighten Load: her load in four groups (Ready for you, Due now, Hand it off, Still waiting).
export const GET=(req:Request)=>withBear(req,async({store})=>json(await loadView(store)));
// Dismiss anything there (or undo that): it leaves Lighten Load and stays in Bear Brain.
const schema=z.object({ids:z.array(z.string().min(1).max(100)).min(1).max(500),group:z.enum(['ready','due','handoff','waiting','missed']),undo:z.boolean().optional()});
export const POST=(req:Request)=>withBear(req,async({store})=>{const b=schema.parse(await readJson(req,64*1024));await hideFromLoad(store,[...new Set(b.ids)],b.group,!!b.undo);return json(await loadView(store));});
