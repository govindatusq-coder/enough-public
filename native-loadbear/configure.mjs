// Writes capacitor.config.json for the Load Bear shell. Pass the deployed origin:
//   LOADBEAR_SERVER_URL=https://your-app.vercel.app node configure.mjs
// Also points the bundled "No connection right now" page (www/offline.html, shown through server.errorPath when the live
// site can't load) at the same address, so its "Try again" button always opens the site this build loads.
import {readFile,writeFile} from 'node:fs/promises';
const target=process.env.LOADBEAR_SERVER_URL||'https://enough-public-zuue.vercel.app';
const url=new URL(target);
if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash)throw Error('Use an HTTPS origin with no credentials, port, query or fragment.');
const config={appId:'au.loadbear.app',appName:'Load Bear',webDir:'www',server:{url:url.origin+'/bear',cleartext:false,errorPath:'offline.html'},ios:{contentInset:'never',backgroundColor:'#FFF7E8',preferredContentMode:'mobile'}};
await writeFile(new URL('capacitor.config.json',import.meta.url),JSON.stringify(config,null,2)+'\n');

const offline=new URL('www/'+config.server.errorPath,import.meta.url);
const page=await readFile(offline,'utf8');
const tag=/(<meta name="loadbear-app-url" content=")[^"]*(">)/;
if(!tag.test(page))throw Error('www/'+config.server.errorPath+' is missing its <meta name="loadbear-app-url"> tag.');
const updated=page.replace(tag,(_,open,close)=>open+config.server.url+close);
if(updated!==page)await writeFile(offline,updated);
process.stdout.write('Load Bear shell loads '+config.server.url+' (offline page: www/'+config.server.errorPath+')\n');
