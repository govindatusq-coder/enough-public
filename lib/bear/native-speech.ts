// Listening in the Load Bear iPhone app itself (native-loadbear/ios/App/App/BearNativePlugin.swift, SpeechListener): Apple's
// speech recognition on the phone, nothing recorded or kept. Self-contained so it loads anywhere (browser, tests): in a browser
// or an older app build every check says no and the page's own listening is used.
'use client';
type Cap={isNativePlatform?:()=>boolean;isPluginAvailable?:(name:string)=>boolean;Plugins?:Record<string,unknown>;nativePromise?:(plugin:string,method:string,options?:Record<string,unknown>)=>Promise<unknown>};
const cap=():Cap|null=>typeof window==='undefined'?null:((window as unknown as {Capacitor?:Cap}).Capacitor||null);
const isNativeApp=()=>{const c=cap();try{return !!c?.isNativePlatform?.()&&!!c?.nativePromise&&(c.isPluginAvailable?c.isPluginAvailable('LoadBear'):!!c.Plugins?.LoadBear);}catch{return false;}};
async function call<T>(method:string,options:Record<string,unknown>={}):Promise<T>{const c=cap();if(!c?.nativePromise)throw new Error('Only in the Load Bear iPhone app.');return c.nativePromise('LoadBear',method,options) as Promise<T>;}
// Builds that can say speech:true in info. Checked once when the page loads, so a tap on the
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
