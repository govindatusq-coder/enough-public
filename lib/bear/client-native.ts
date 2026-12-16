// The web app talking to the Load Bear iPhone app it runs inside (Capacitor). Everything here is a no-op in a browser: places,
// share-sheet captures and location only exist in the iPhone app. The native side is native-loadbear/ios/App/App/BearNativePlugin.swift.
'use client';
import {apiGet,apiSend} from '@/lib/bear/client';

type Cap={isNativePlatform?:()=>boolean;isPluginAvailable?:(name:string)=>boolean;Plugins?:Record<string,unknown>;nativePromise?:(plugin:string,method:string,options?:Record<string,unknown>)=>Promise<unknown>};
const cap=():Cap|null=>typeof window==='undefined'?null:((window as unknown as {Capacitor?:Cap}).Capacitor||null);
// Inside the Load Bear iPhone app at all (any build).
export const inIPhoneApp=()=>{const c=cap();try{return !!c?.isNativePlatform?.();}catch{return false;}};
// Inside an iPhone app build that has Load Bear's own native features (places, share sheet hand-off). Older TestFlight builds
// run the same website but don't have them, so their buttons must not show there (they'd do nothing).
export const isNativeApp=()=>{const c=cap();try{return inIPhoneApp()&&!!c?.nativePromise&&(c.isPluginAvailable?c.isPluginAvailable('LoadBear'):!!c.Plugins?.LoadBear);}catch{return false;}};
// An older iPhone app build: place reminders need the update.
export const needsAppUpdate=()=>inIPhoneApp()&&!isNativeApp();
async function call<T>(method:string,options:Record<string,unknown>={}):Promise<T>{const c=cap();if(!c?.nativePromise)throw new Error('Only in the Load Bear iPhone app.');return c.nativePromise('LoadBear',method,options) as Promise<T>;}

export type LocationStatus='not_determined'|'denied'|'restricted'|'when_in_use'|'always';
export interface NativeInfo{native:true;location:{status:LocationStatus;precise:boolean;servicesEnabled:boolean;monitoringAvailable:boolean;watching:number};notifications:'authorized'|'denied'|'not_determined'|'provisional'|'ephemeral'}
export const nativeInfo=()=>call<NativeInfo>('info');
// Listening in the iPhone app itself: builds that can say speech:true in info. Checked once when the page loads, so a tap on the
// microphone starts listening straight away (an older build keeps the browser's own listening).
let speechReady:boolean|null=null;
export function checkNativeSpeech():Promise<boolean>{
 if(speechReady!==null)return Promise.resolve(speechReady);
 if(!isNativeApp())return Promise.resolve(speechReady=false);
 return call<{speech?:boolean}>('info').then(i=>speechReady=!!i?.speech).catch(()=>speechReady=false);
}
export const hasNativeSpeech=()=>speechReady===true;
export type Heard={text:string;error?:'no-speech'};
// Tap the microphone and speak: the phone turns her words into text as she talks (onText gets the words so far) and stops at a
// pause or when stop() is called. Rejects with code speech-denied, mic-denied, unavailable or audio when it can't listen.
export function nativeListen(onText:(said:string)=>void):{done:Promise<Heard>;stop:()=>void}{
 let live=true;
 const done=call<Heard>('listen').finally(()=>{live=false;});
 void (async()=>{while(live){await new Promise(r=>setTimeout(r,250));if(!live)break;const h=await call<{text:string}>('heard').catch(()=>null);if(live&&h?.text)onText(h.text);}})();
 return {done,stop:()=>{void call('stopListening').catch(()=>{});}};
}
export const speechRefusal=(e:unknown)=>{const code=(e as {code?:string})?.code;
 return code==='speech-denied'||code==='mic-denied'?'Load Bear needs the microphone and speech recognition. Turn them on in Settings › Load Bear, then tap the microphone again.':'Bear couldn’t listen just then. Tap the microphone and try again.';};
export interface PickedPlace{name:string;lat:number;lng:number;address:string|null;category:string|null}
export const pickPlace=(near?:{lat:number;lng:number}|null)=>call<PickedPlace|{cancelled:true}>('pickPlace',near?{lat:near.lat,lng:near.lng}:{});
// Asks iOS for notifications, then location while using the app, then "Always" (which region reminders need), then precise
// location if only approximate was given. Each is asked once by iOS; after that only Settings can change it.
export const enablePlaceReminders=()=>call<NativeInfo>('enablePlaceReminders');
export const currentLocation=()=>call<{lat:number;lng:number;accuracyM:number}>('currentLocation');
export const openSettings=()=>call<void>('openSettings');
// Turning on a deadline reminder in the iPhone app: iOS asks once for notifications.
export const enableNotifications=()=>call<NativeInfo>('enableNotifications');
export const captureDone=(id:string)=>call<void>('captureDone',{id}).catch(()=>{});
// Ask the phone to offer any waiting shares again now (the confirmation page does this, in case a reload cut one off).
export const redeliverShares=()=>isNativeApp()?call<void>('redeliver').catch(()=>{}):Promise.resolve();

// Bring the phone up to date: what's actionable at each place (it judges arrivals offline from this), leave-by reminders, and her
// lists for the share sheet. Also hands back what she tapped on notifications ("Turn off for this place") to save.
let syncing:Promise<void>|null=null;let lastSync=0;
export function syncNative(force=false){
 if(!isNativeApp())return Promise.resolve();
 if(syncing)return syncing;
 if(!force&&Date.now()-lastSync<20000)return Promise.resolve();
 lastSync=Date.now();
 syncing=(async()=>{try{
  type Ev={kind:'turn_off'|'not_this_visit';placeId:string;visitId:string;at:string}|{kind:'snooze';taskId:string;until:string};
  const events=await call<{events:Ev[]}>('drainEvents').catch(()=>({events:[] as Ev[]}));
  const place=events.events.filter((e):e is Extract<Ev,{placeId:string}>=>e.kind!=='snooze');
  if(place.length)await apiSend('/api/bear/places/device',{events:place}).catch(()=>{});
  // "Snooze" tapped on a reminder notification: the phone already moved it; Load Bear notes the new time.
  for(const e of events.events)if(e.kind==='snooze')await apiSend(`/api/bear/tasks/${encodeURIComponent(e.taskId)}/remind`,{action:'snooze',until:e.until}).catch(()=>{});
  // This phone's address for notifications from Load Bear's server: saved when new, and again weekly (in case it was removed).
  const push=await call<{token:string|null;env:'production'|'sandbox';team:string|null}>('pushToken').catch(()=>null);
  if(push?.token){const k='bear.pushToken',stamp=`${push.token}|${Math.floor(Date.now()/(7*864e5))}`;let had:string|null=null;try{had=localStorage.getItem(k);}catch{/* private mode */}
   if(had!==stamp&&await apiSend('/api/bear/push/device',{token:push.token,env:push.env,team:push.team}).then(()=>true).catch(()=>false)){try{localStorage.setItem(k,stamp);}catch{/* fine */}}}
  const s=await apiGet<unknown>('/api/bear/places/sync');
  await call('sync',{json:JSON.stringify(s),server:window.location.origin});
 }catch{/* next time */}finally{syncing=null;}})();
 return syncing;
}
