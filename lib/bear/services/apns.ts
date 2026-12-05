// iPhone notifications sent from Load Bear's server (Apple Push Notification service), so reminders, the weekly note and
// check-ins reach her even when she hasn't opened the app in weeks. Needs one key from the Apple developer account
// (APNS_KEY_ID and APNS_PRIVATE_KEY, the .p8 file's contents); without it nothing is sent from here and the phone keeps
// scheduling her reminders itself, as before. The team id comes from the app itself (baked in at build) unless APNS_TEAM_ID
// is set. Pure apart from the transport, which is passed in, so every part is tested (tests/bear-apns.test.mjs).
import {createPrivateKey,sign,type KeyObject} from 'node:crypto';

export type ApnsEnv='production'|'sandbox';
export interface ApnsDevice{token:string;env:ApnsEnv;team:string|null}
export interface ApnsConfig{keyId:string;key:KeyObject;team:string|null;topic:string}
export interface ApnsMessage{title:string;body:string;url:string;tag:string;taskId?:string|null;category?:string|null;thread?:string|null}
export type ApnsResult='sent'|'gone'|'failed'|'unauthorised';
export type ApnsTransport=(req:{host:string;path:string;headers:Record<string,string>;body:string})=>Promise<{status:number;body:string}>;

const ENDPOINT=/^apns:(production|sandbox):([0-9a-f]{64,200})(?::([A-Z0-9]{10}))?$/;
// Stored like a web push address so one table holds both: "apns:production:<device token>:<team id>".
export const apnsEndpoint=(d:ApnsDevice)=>`apns:${d.env}:${d.token.toLowerCase()}${d.team?':'+d.team:''}`;
export function apnsDevice(endpoint:string):ApnsDevice|null{const m=ENDPOINT.exec(endpoint);return m?{env:m[1] as ApnsEnv,token:m[2],team:m[3]||null}:null;}
export const isApns=(endpoint:string)=>endpoint.startsWith('apns:');

export function apnsConfig(env:Record<string,string|undefined>=process.env):ApnsConfig|null{
 const keyId=(env.APNS_KEY_ID||'').trim(),pem=(env.APNS_PRIVATE_KEY||'').trim().replace(/\\n/g,'\n');
 if(!/^[A-Z0-9]{10}$/.test(keyId)||!pem.includes('PRIVATE KEY'))return null;
 try{const key=createPrivateKey(pem);if(key.asymmetricKeyType!=='ec')return null;
  const team=(env.APNS_TEAM_ID||'').trim();return {keyId,key,team:/^[A-Z0-9]{10}$/.test(team)?team:null,topic:(env.APNS_TOPIC||'au.loadbear.app').trim()};}
 catch{return null;}
}

const b64u=(b:Buffer|string)=>Buffer.from(b).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
// Apple's provider token: ES256, reused for up to 50 minutes (Apple refuses tokens older than an hour, or renewed too often).
const tokens=new Map<string,{jwt:string;at:number}>();
export function providerToken(cfg:Pick<ApnsConfig,'keyId'|'key'>,team:string,now=Date.now()){
 const k=cfg.keyId+':'+team;const c=tokens.get(k);if(c&&now-c.at<50*60e3)return c.jwt;
 const head=b64u(JSON.stringify({alg:'ES256',kid:cfg.keyId})),claims=b64u(JSON.stringify({iss:team,iat:Math.floor(now/1000)}));
 const sig=sign('sha256',Buffer.from(`${head}.${claims}`),{key:cfg.key,dsaEncoding:'ieee-p1363'});
 const jwt=`${head}.${claims}.${b64u(sig)}`;tokens.set(k,{jwt,at:now});return jwt;
}

// What the phone shows. The category gives reminders their Done ✓ / Snooze buttons; the path is what a tap opens.
export function apnsPayload(m:ApnsMessage){
 return JSON.stringify({aps:{alert:{title:m.title,body:m.body},sound:'default','thread-id':m.thread||'reminders',...(m.category?{category:m.category}:{}),'interruption-level':'active'},
  path:m.url,taskId:m.taskId||'',kind:'server'});
}

export async function sendApns(cfg:ApnsConfig,d:ApnsDevice,m:ApnsMessage,transport:ApnsTransport,now=Date.now()):Promise<ApnsResult>{
 const team=cfg.team||d.team;if(!team)return 'failed';
 const host=d.env==='sandbox'?'api.sandbox.push.apple.com':'api.push.apple.com';
 let r:{status:number;body:string};
 try{r=await transport({host,path:`/3/device/${d.token}`,body:apnsPayload(m),headers:{
  authorization:`bearer ${providerToken(cfg,team,now)}`,'apns-topic':cfg.topic,'apns-push-type':'alert','apns-priority':'10',
  'apns-expiration':String(Math.floor(now/1000)+6*3600),'apns-collapse-id':m.tag.slice(0,64)}});}
 catch{return 'failed';}
 if(r.status===200)return 'sent';
 const reason=(()=>{try{return String(JSON.parse(r.body||'{}').reason||'');}catch{return '';}})();
 // The app was deleted or the token belongs to another build: drop the address.
 if(r.status===410||['BadDeviceToken','DeviceTokenNotForTopic','Unregistered'].includes(reason))return 'gone';
 if(r.status===403){tokens.clear();return 'unauthorised';}
 return 'failed';
}
