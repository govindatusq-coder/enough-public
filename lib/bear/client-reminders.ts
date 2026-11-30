// Turning on reminders on this device: the browser's permission, then (when push is connected) a push subscription, and
// the profile updated to match. Shared by the ask on opening the app and the button on Me.
import {apiGet,apiSend} from '@/lib/bear/client';
import type {Profile} from '@/lib/bear/domain/types';

export type PushInfo={available:boolean;publicKey:string|null;subscriptions:number};
export const notificationsSupported=()=>typeof window!=='undefined'&&'Notification' in window;

function urlBase64ToUint8Array(base64:string){const padding='='.repeat((4-base64.length%4)%4);const b64=(base64+padding).replace(/-/g,'+').replace(/_/g,'/');const raw=atob(b64);return Uint8Array.from([...raw].map(c=>c.charCodeAt(0)));}

// Subscribes this device for push if the browser allows it and it isn't already. True when this device is subscribed.
export async function subscribeThisDevice(push:PushInfo):Promise<boolean>{
 if(!push.available||!push.publicKey||!('serviceWorker' in navigator))return false;
 const reg=await navigator.serviceWorker.ready;
 const sub=(await reg.pushManager.getSubscription())||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(push.publicKey)});
 const j=sub.toJSON();await apiSend('/api/bear/push',{endpoint:j.endpoint,keys:j.keys});return true;
}

// Asks the browser (must be called from a tap), records her answer, and sets up push. Returns what to tell her.
export async function turnOnReminders(notification?:Profile['notification'],push?:PushInfo|null):Promise<{granted:boolean;message:string}>{
 if(!notificationsSupported())return {granted:false,message:'This browser cannot show notifications.'};
 const result=await Notification.requestPermission();
 const info=push??await apiGet<PushInfo>('/api/bear/push').catch(()=>null);
 const current=notification??(await apiGet<{profile:Profile}>('/api/bear/profile').catch(()=>null))?.profile.notification;
 if(current)await apiSend('/api/bear/profile',{notification:{...current,permission:result==='granted'?'granted':result==='denied'?'denied':'unknown',pushEnabled:result==='granted'&&!!info?.available}},'PUT').catch(()=>{});
 if(result!=='granted')return {granted:false,message:'No worries. Reminders will still show up here in the app.'};
 if(!info?.available)return {granted:true,message:'Notifications are on while the app is open. Push is not connected yet.'};
 try{await subscribeThisDevice(info);return {granted:true,message:'Reminders are on.'};}
 catch{return {granted:true,message:'Notifications are on in the app. Push could not be set up on this device.'};}
}
