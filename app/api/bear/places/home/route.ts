import {json,readJson,withBear} from '@/lib/bear/server/context';
import {forgetHome,homeInput,setHome} from '@/lib/bear/places/service';
export const dynamic='force-dynamic';
// "I'm at home": saves where she is now as home. DELETE forgets it.
export const PUT=(req:Request)=>withBear(req,async({store})=>json({book:await setHome(store,homeInput.parse(await readJson(req)))}));
export const DELETE=(req:Request)=>withBear(req,async({store})=>json({book:await forgetHome(store)}));
