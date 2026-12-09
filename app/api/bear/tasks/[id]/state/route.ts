import {HttpError,json,withBear} from '@/lib/bear/server/context';
import {responsibilityState} from '@/lib/bear/services/responsibility-state';
export const dynamic='force-dynamic';
// Everything Bear holds about one of the person's responsibilities, side by side, read-only (lib/bear/services/responsibility-state.ts).
export const GET=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{
 const {id}=await params;const v=await responsibilityState(store,id);if(!v)throw new HttpError('Not found.',404);return json(v);
});
