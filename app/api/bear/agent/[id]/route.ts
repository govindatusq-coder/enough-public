import {z} from 'zod';
import {HttpError,json,readJson,withBear} from '@/lib/bear/server/context';
import {agentAct,ensureAgent,viewOf} from '@/lib/bear/agent/service';
import {agentDeps,mailConnectable} from '@/lib/bear/server/agent';
export const dynamic='force-dynamic';
export const maxDuration=90;
// One responsibility's agent card: the next action, the draft, any question, and what each handoff can prove.
const route=z.enum(['S','P','K','R','O','Q','C','B','F','W','M','D','T','A','I','H','L','Y','X','V','TEL','MAP','CAL']);
const transport=z.enum(['in_app','graph_mail','mailto','ics','graph_calendar','web','tel','sms','maps','share']);
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('save_draft'),to:z.string().max(320),subject:z.string().max(250),body:z.string().max(20000)}).strict(),
 z.object({action:z.literal('open'),route,transport}).strict(),
 z.object({action:z.literal('send')}).strict(),
 z.object({action:z.literal('return'),handoffId:z.string().uuid(),outcome:z.enum(['sent','not_sent','unsure','saved','paid','ordered','received','arrived']),reference:z.string().trim().max(80).nullable().optional()}).strict(),
 z.object({action:z.literal('answer'),questionId:z.string().uuid(),answer:z.string().trim().min(1).max(300)}).strict(),
 z.object({action:z.literal('locate'),where:z.enum(['there','need'])}).strict(),
 z.object({action:z.literal('share'),taskIds:z.array(z.string().uuid()).min(1).max(40)}).strict(),
]);
const accountsOf=(deps:Awaited<ReturnType<typeof agentDeps>>)=>({outlookMail:!!deps.mailer,canConnectMail:mailConnectable()});
export const GET=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{
 const {id}=await params;const t=await store.get('tasks',id);if(!t)throw new HttpError('Not found.',404);
 const deps=await agentDeps(store);const v=viewOf(await ensureAgent(store,t),accountsOf(deps));return json({agent:v?{...v,accounts:accountsOf(deps)}:null});
});
export const POST=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{
 const {id}=await params;const body=schema.parse(await readJson(req,64*1024));const deps=await agentDeps(store);
 try{const r=await agentAct(store,id,body,deps);return json({...r,agent:r.view?{...r.view,accounts:accountsOf(deps)}:null});}
 catch(e){const m=e instanceof Error?e.message:'';if(m==='not_found')throw new HttpError('Not found.',404);if(m.startsWith('bad_transition'))throw new HttpError('That has already moved on. Refresh to see where it is.',409);throw e;}
},{write:true});
