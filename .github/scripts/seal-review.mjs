// Seals the App Review details (reviewer sign-in, contact phone) for .github/scripts/app-store-listing.mjs, so this public
// repository only holds ciphertext. Only a run with the App Store Connect key in Actions secrets can open it.
//   node .github/scripts/seal-review.mjs <public key from the listing run's log> <details.json>
// details.json: {"demoAccountName":"…","demoAccountPassword":"…","contactPhone":"…"} (any of them). Keep it out of the repository.
import crypto from 'node:crypto';
import fs from 'node:fs';
const [pub,file]=process.argv.slice(2);
if(!pub||!file){console.error('usage: node .github/scripts/seal-review.mjs <public key> <details.json>');process.exit(1);}
const INFO='load-bear review sealing v1';
const details=JSON.parse(fs.readFileSync(file,'utf8'));
const to=crypto.createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b656e032100','hex'),Buffer.from(pub,'base64url')]),format:'der',type:'spki'});
const eph=crypto.generateKeyPairSync('x25519');
const epk=eph.publicKey.export({type:'spki',format:'der'}).subarray(-32);
const key=Buffer.from(crypto.hkdfSync('sha256',crypto.diffieHellman({privateKey:eph.privateKey,publicKey:to}),epk,INFO,32));
const iv=crypto.randomBytes(12);const c=crypto.createCipheriv('aes-256-gcm',key,iv);
const ct=Buffer.concat([c.update(JSON.stringify(details),'utf8'),c.final()]);
const b=x=>Buffer.from(x).toString('base64url');
fs.writeFileSync('docs/launch/review-sealed.json',JSON.stringify({v:1,pub,epk:b(epk),iv:b(iv),tag:b(c.getAuthTag()),ct:b(ct),fields:Object.keys(details)},null,1)+'\n');
console.log(`Sealed ${Object.keys(details).join(', ')} into docs/launch/review-sealed.json`);
