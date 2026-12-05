import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {answerBreak,breakFeedbackSchema,breakSchema,forgetBreakAnswer,likeBreak,suggestBreak} from '@/lib/bear/services/moment-break';
export const dynamic='force-dynamic';
// Need a Break: POST {minutes, exclude} for one idea; PUT {id, value:'liked'} when she says "Sounds good", then
// {id, value:'answer', choice, label} or {id, value:'skip'} for the one follow-up question; DELETE {topic} forgets an answer.
export const POST=(req:Request)=>withBear(req,async({store})=>json(await suggestBreak(store,breakSchema.parse(await readJson(req,2048)))),{write:true});
export const PUT=(req:Request)=>withBear(req,async({store})=>{const b=breakFeedbackSchema.parse(await readJson(req,1024));
 if(b.value==='liked'){await likeBreak(store,b.id);return json({ok:true});}
 return json({ok:true,help:await answerBreak(store,b.id,b.value==='answer'?{choice:b.choice,label:b.label}:null)});},{write:true});
export const DELETE=(req:Request)=>withBear(req,async({store})=>{const {topic}=z.object({topic:z.string().max(20)}).strict().parse(await readJson(req,512));await forgetBreakAnswer(store,topic);return json({ok:true});},{write:true});
