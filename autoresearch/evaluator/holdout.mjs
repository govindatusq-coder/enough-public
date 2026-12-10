// The holdout: encrypted at rest (AES-256-GCM). The key lives outside the repository, in AUTORESEARCH_HOLDOUT_KEY or in
// ~/.loadbear-autoresearch/holdout.key (mode 600), and is never passed to the research agent's process. Only the harness
// decrypts it, scores it, and prints totals. A lost key means a fresh holdout is generated (old holdout scores then can't
// be compared). To keep it across machines, store the key file's contents as a GitHub Actions secret of the same name.
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,dirname} from 'node:path';

export const KEY_FILE=process.env.AUTORESEARCH_KEY_FILE||join(homedir(),'.loadbear-autoresearch','holdout.key');
export function readKey(){
 if(process.env.AUTORESEARCH_AGENT==='1')return null;// never for the research agent
 const raw=process.env.AUTORESEARCH_HOLDOUT_KEY||(existsSync(KEY_FILE)?readFileSync(KEY_FILE,'utf8'):null);
 if(!raw)return null;try{const k=JSON.parse(raw);return {key:Buffer.from(k.key,'base64'),seed:k.seed};}catch{return null;}
}
export function newKey(){
 const k={key:randomBytes(32).toString('base64'),seed:randomBytes(16).toString('hex')};
 mkdirSync(dirname(KEY_FILE),{recursive:true,mode:0o700});writeFileSync(KEY_FILE,JSON.stringify(k),{mode:0o600});return readKey();
}
export function encryptCases(cases,{key}){
 const iv=randomBytes(12);const c=createCipheriv('aes-256-gcm',key,iv);
 const body=Buffer.concat([c.update(JSON.stringify(cases),'utf8'),c.final()]);
 return JSON.stringify({v:1,alg:'aes-256-gcm',iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:body.toString('base64')});
}
export function decryptCases(file,{key}){
 const e=JSON.parse(readFileSync(file,'utf8'));const d=createDecipheriv('aes-256-gcm',key,Buffer.from(e.iv,'base64'));
 d.setAuthTag(Buffer.from(e.tag,'base64'));return JSON.parse(Buffer.concat([d.update(Buffer.from(e.data,'base64')),d.final()]).toString('utf8'));
}
