// Turning on reminders on this device: the browser's permission, then (when push is connected) a push subscription, and
// the profile updated to match. Shared by the ask on opening the app and the button on Me.
import {apiGet,apiSend} from '@/lib/bear/client';
import type {Profile} from '@/lib/bear/domain/types';
import {enableNotifications,inIPhoneApp,isNativeApp,nativeInfo,syncNative,type NativeInfo} from '@/lib/bear/client-native';

export type PushInfo={available:boolean;publicKey:string|null;subscriptions:number;phones?:number;iphone?:boolean};
export const notificationsSupported=()=>typeof window!=='undefined'&&'Notification' in window;
export type Permission='granted'|'denied'|'default'|'unknown';
// What iOS says about notifications for the Load Bear app, in the browser's words.
export const fromNative=(n:NativeInfo['notifications']):Permission=>n==='denied'?'denied':n==='not_determined'?'default':'granted';
// This device's notification permission: iOS's answer inside the iPhone app, the browser's anywhere else.
export async function devicePermission():Promise<Permission>{
 if(isNativeApp())return nativeInfo().then(i=>fromNative(i.notifications)).catch(()=>'unknown' as const);
 return notificationsSupported()?Notification.permission:'unknown';
}
async function savePermission(notification:Profile['notification']|undefined,result:Permission,pushEnabled:boolean){
 const current=notification??(await apiGet<{profile:Profile}>('/api/bear/profile').catch(()=>null))?.profile.notification;
 if(current)await apiSend('/api/bear/profile',{notification:{...current,permission:result==='granted'?'granted':result==='denied'?'denied':'unknown',pushEnabled}},'PUT').catch(()=>{});
}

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
 // Inside the iPhone app: iOS asks (once), and the phone registers with Load Bear's server so reminders arrive when it's closed.
 if(isNativeApp()){
  const i=await enableNotifications().catch(()=>null);const result=i?fromNative(i.notifications):'unknown';
  await savePermission(notification,result,result==='granted');
  if(result==='granted'){setTimeout(()=>{void syncNative(true);},1500);setTimeout(()=>{void syncNative(true);},8000);return {granted:true,message:'Reminders are on. Your phone will remind you, even when Load Bear is closed.'};}
  if(result==='denied')return {granted:false,message:'Notifications are off for Load Bear in your iPhone Settings. Tap Open Settings, then Notifications, and turn on Allow Notifications.'};
  return {granted:false,message:'That didn’t work. Try again in a moment.'};
 }
 if(inIPhoneApp())return {granted:false,message:'This version of the Load Bear app can’t send notifications. Update it from the App Store, then try again.'};
 if(!notificationsSupported())return {granted:false,message:'This browser cannot show notifications.'};
 const result=await Notification.requestPermission();
 const info=push??await apiGet<PushInfo>('/api/bear/push').catch(()=>null);
 await savePermission(notification,result,result==='granted'&&!!info?.available);
 if(result!=='granted')return {granted:false,message:'No worries. Reminders will still show up here in the app.'};
 if(!info?.available)return {granted:true,message:'Notifications are on while the app is open. Push is not connected yet.'};
 try{await subscribeThisDevice(info);return {granted:true,message:'Reminders are on.'};}
 catch{return {granted:true,message:'Notifications are on in the app. Push could not be set up on this device.'};}
}
