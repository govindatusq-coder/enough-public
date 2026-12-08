import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {declineSystem,editLearned,editSystem,saveSystem,systemSheet} from '@/lib/bear/systems/service';
export const dynamic='force-dynamic';
const id=z.string().regex(/^\d{3}$/);
const short=z.string().trim().max(80);
// The building sheet for one system (what's already captured, other common things, one question).
export const GET=(req:Request)=>withBear(req,async({store})=>{
 const u=new URL(req.url);
 const sheet=await systemSheet(store,{systemId:id.parse(u.searchParams.get('system')),person:short.nullable().parse(u.searchParams.get('person')),
  place:short.nullable().parse(u.searchParams.get('place')),taskIds:(u.searchParams.get('tasks')||'').split(',').filter(Boolean).slice(0,40)});
 if(!sheet)return json({error:'Not found'},404);
 return json({sheet});
});
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('save'),systemId:id,person:short.nullable().optional(),activity:short.nullable().optional(),place:short.nullable().optional(),
  items:z.array(z.object({text:short.min(1),source:z.enum(['captured','template','added'])})).max(60).optional(),
  taskIds:z.array(z.string().max(80)).max(40).optional(),answer:z.object({id:z.string().max(40),value:short}).nullable().optional()}).strict(),
 z.object({action:z.enum(['dismiss','later']),systemId:id}).strict(),
 z.object({action:z.literal('edit'),key:z.string().max(80),removeItem:short.optional(),forget:z.boolean().optional()}).strict(),
 // What Bear has learned: forget or correct one thing, or bring back a kind of help she paused.
 z.object({action:z.literal('learned'),forgetFact:z.object({key:z.string().max(40),subject:short.nullable()}).optional(),
  correct:z.object({key:z.string().max(40),subject:short.nullable(),value:short.min(1)}).optional(),resume:z.string().regex(/^(\d{3}|m:[a-z0-9_-]{1,80})$/).optional()}).strict(),
]);
export const POST=(req:Request)=>withBear(req,async({store})=>{
 const b=schema.parse(await readJson(req));
 if(b.action==='save'){const {action:_a,...input}=b;return json(await saveSystem(store,input));}
 if(b.action==='edit')return json(await editSystem(store,b.key,{removeItem:b.removeItem,forget:b.forget}));
 if(b.action==='learned'){const {action:_a,...o}=b;return json(await editLearned(store,o));}
 await declineSystem(store,b.systemId,b.action);return json({ok:true});
});
