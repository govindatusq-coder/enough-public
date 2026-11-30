// Writes the sync file the iPhone app reads (native/sync.json in its App Group) for the simulator check in
// .github/workflows/loadbear-ios-sim.yml: one saved place (a supermarket) with her grocery list linked and three things on it,
// built by the same code the server uses. node --experimental-strip-types scripts/sim-digest.mjs <out.json> [lat] [lng]
import {writeFileSync} from 'node:fs';
import {buildDigest} from '../lib/bear/places/digest.ts';

const [out,lat='-33.9105',lng='151.1553']=process.argv.slice(2);
const now=new Date();
const place={id:'sim-woolies',name:'Woolies (simulator)',kind:'supermarket',lat:+lat,lng:+lng,radiusM:150,address:null,source:'manual',travelMinutes:null,hours:null,createdAt:now.toISOString(),updatedAt:now.toISOString()};
const book={v:1,places:[place],links:[{id:'l1',placeId:place.id,listId:'woolies',taskId:null,enabled:true,createdAt:now.toISOString()}],off:[],cooldownMin:180,feedback:[]};
const tasks=['Milk','Bread','Eggs'].map((t,i)=>({id:'t'+i,title:t,status:'open',listId:'woolies'}));
// Quiet hours off for the check (the runner's clock could be at any hour); real quiet hours are covered by tests/bear-places.test.mjs.
const digest=buildDigest(book,tasks,[{id:'woolies',title:'Woolies'}],{tz:'Australia/Sydney',quiet:{quietStartMinute:0,quietEndMinute:0}},now);
writeFileSync(out,JSON.stringify({digest,routing:{lists:[{id:'woolies',title:'Woolies',members:['Milk','Bread','Eggs'],preference:false}],recent:null},today:now.toISOString().slice(0,10),tz:'Australia/Sydney'}));
console.log(`wrote ${out}: ${digest.places[0].groups.length} group(s) at ${place.name}`);
