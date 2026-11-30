import {json,readJson,withBear} from '@/lib/bear/server/context';
import {collectionInput,setCollection} from '@/lib/bear/places/service';
export const dynamic='force-dynamic';
// "It's ready to collect" (with where and until when), "not ready yet", or "collected". Collected doesn't tick the task off.
export const PUT=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{const {id}=await params;const t=await setCollection(store,id,collectionInput.parse(await readJson(req)));return t?json({task:t}):json({error:'That task isn’t there any more.'},404);});
