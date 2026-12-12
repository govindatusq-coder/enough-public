// Before each signed iPhone build: revoke the Apple Development certificates that earlier build machines made through the
// App Store Connect API key. Each build runs on a fresh Mac, so its certificate's private key is gone once the run ends: those
// certificates can never be used again, but they count towards Apple's limit and block the next build.
// Only development certificates whose name says they were created via the API are touched. Distribution certificates, and
// certificates made on a person's own Mac (named after them), are never revoked. Names are printed; keys never are.
import {readFileSync} from 'node:fs';
import {createPrivateKey,sign} from 'node:crypto';
const {ASC_KEY_ID:kid,ASC_ISSUER_ID:iss,KEY_PATH}=process.env;
const b64=x=>Buffer.from(typeof x==='string'?x:JSON.stringify(x)).toString('base64url');
const now=Math.floor(Date.now()/1000);
const head=`${b64({alg:'ES256',kid,typ:'JWT'})}.${b64({iss,iat:now,exp:now+600,aud:'appstoreconnect-v1'})}`;
const sig=sign('sha256',Buffer.from(head),{key:createPrivateKey(readFileSync(KEY_PATH)),dsaEncoding:'ieee-p1363'}).toString('base64url');
const H={Authorization:`Bearer ${head}.${sig}`};
const API='https://api.appstoreconnect.apple.com/v1/certificates';
const r=await fetch(`${API}?filter[certificateType]=DEVELOPMENT,IOS_DEVELOPMENT&limit=200&fields[certificates]=name,displayName,certificateType,expirationDate`,{headers:H}).catch(()=>({ok:false,status:'network'}));
if(!r.ok){console.log(`::warning::Could not list certificates (HTTP ${r.status}); the build carries on.`);process.exit(0);}
const certs=(await r.json()).data||[];
const fromCI=c=>/created via api/i.test(`${c.attributes?.name||''} ${c.attributes?.displayName||''}`);
console.log(`Development certificates: ${certs.length}`);
for(const c of certs)console.log(`- ${c.attributes?.name||c.attributes?.displayName} (${c.attributes?.certificateType}, until ${c.attributes?.expirationDate?.slice(0,10)})${fromCI(c)?' → revoking':''}`);
let n=0;for(const c of certs.filter(fromCI)){const d=await fetch(`${API}/${c.id}`,{method:'DELETE',headers:H}).catch(()=>({ok:false,status:'network'}));if(d.ok)n++;else console.log(`::warning::Could not revoke one certificate (HTTP ${d.status}).`);}
console.log(`Revoked ${n} build-machine certificate(s).`);
