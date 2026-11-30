import {json,withBear} from '@/lib/bear/server/context';
export const dynamic='force-dynamic';
// A capture she gave Bear that needed no task (a notice kept as a record), with where it came from.
export const GET=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{const {id}=await params;const c=await store.get('captures',id);
 return c?json({capture:{id:c.id,text:c.text,createdAt:c.createdAt,source:c.source??null}}):json({error:'That isn’t saved any more.'},404);});
