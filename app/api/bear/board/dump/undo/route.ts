import {HttpError,json,readJson,withBear} from '@/lib/bear/server/context';
import {flags} from '@/lib/bear/flags';
import {UndoError,undoDrop} from '@/lib/bear/understand/undo';
export const dynamic='force-dynamic';
// One-tap Undo for a drop (lib/bear/understand/undo.ts): the jobs it made go, the jobs it changed go back, the lists it
// started go if empty. Anything she has changed herself since is kept.
export const POST=(req:Request)=>withBear(req,async({store})=>{
 if(!flags.dropUndo())throw new HttpError('That isn’t switched on.',404);
 const body=await readJson(req,512) as {id?:string};
 if(typeof body.id!=='string'||body.id.length>64)throw new HttpError('Check the details and try again.',400);
 try{return json(await undoDrop(store,body.id));}
 catch(e){if(e instanceof UndoError)throw new HttpError(e.message,e.status);throw e;}
},{write:true});
