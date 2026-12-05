import 'server-only';
import webpush from 'web-push';
import {connect} from 'node:http2';
import {derivedVapid,serverSecret} from '@/lib/bear/push-keys';
import {apnsConfig,apnsDevice,sendApns,type ApnsTransport} from '@/lib/bear/services/apns';
import type {PushPayload} from '@/lib/bear/services/delivery';
// Web Push delivery. Configured only when VAPID keys exist; otherwise push is visibly off.
export function pushConfig(){
 const publicKey=process.env.BEAR_VAPID_PUBLIC_KEY,privateKey=process.env.BEAR_VAPID_PRIVATE_KEY,subject=process.env.BEAR_VAPID_SUBJECT;
 if(publicKey&&privateKey&&subject)return {publicKey,privateKey,subject};
 // No keys entered: derive them from a secret the server already holds (see lib/bear/push-keys.ts). Approved by the owner.
 const secret=serverSecret();if(!secret)return null;
 try{return {...derivedVapid(secret),subject:subject||('https://'+(process.env.VERCEL_PROJECT_PRODUCTION_URL||'load-bear.app'))};}catch{return null;}
}
// iPhone notifications from the server: on once the Apple key is in the server's settings (APNS_KEY_ID, APNS_PRIVATE_KEY).
export const apnsReady=()=>!!apnsConfig();

// One HTTP/2 connection per Apple host, reused for the whole delivery run.
const sessions=new Map<string,ReturnType<typeof connect>>();
const http2Transport:ApnsTransport=({host,path,headers,body})=>new Promise((resolve,reject)=>{
 let s=sessions.get(host);
 if(!s||s.closed||s.destroyed){s=connect('https://'+host);s.on('error',()=>sessions.delete(host));s.on('close',()=>sessions.delete(host));s.unref();sessions.set(host,s);}
 const req=s.request({':method':'POST',':path':path,'content-type':'application/json',...headers});
 let status=0,data='';const timer=setTimeout(()=>{req.close();reject(new Error('apns timeout'));},10000);
 req.on('response',h=>{status=Number(h[':status'])||0;});req.setEncoding('utf8');req.on('data',c=>{data+=c;});
 req.on('end',()=>{clearTimeout(timer);resolve({status,body:data});});req.on('error',e=>{clearTimeout(timer);reject(e);});
 req.end(body);
});

export async function sendPush(subscription:{endpoint:string;keys?:{p256dh:string;auth:string}|null},payload:PushPayload):Promise<'sent'|'gone'|'failed'>{
 const device=apnsDevice(subscription.endpoint);
 if(device){const cfg=apnsConfig();if(!cfg)return 'failed';
  const r=await sendApns(cfg,device,{title:payload.title,body:payload.body,url:payload.url,tag:payload.tag,taskId:payload.taskId??null,category:payload.category??null,thread:payload.thread??null},http2Transport);
  return r==='unauthorised'?'failed':r;}
 const cfg=pushConfig();if(!cfg||!subscription.keys)return 'failed';
 webpush.setVapidDetails(cfg.subject,cfg.publicKey,cfg.privateKey);
 try{await webpush.sendNotification({endpoint:subscription.endpoint,keys:subscription.keys},JSON.stringify(payload),{TTL:6*3600,urgency:'normal'});return 'sent';}
 catch(error){const status=(error as {statusCode?:number}).statusCode;return status===404||status===410?'gone':'failed';}
}
