import {json,readJson,withBear} from '@/lib/bear/server/context';
import {changeContact,contactInput,listContacts} from '@/lib/bear/contacts/service';
import {flags} from '@/lib/bear/flags';
import {ZodError} from 'zod';
export const dynamic='force-dynamic';
// Bear Brain → Contacts: her saved numbers (the directory itself ships with the page). Nothing here calls or shares anything.
const off=()=>json({error:'Contacts aren’t switched on.'},404);
export const GET=(req:Request)=>withBear(req,async({store})=>flags.contacts()?json({saved:await listContacts(store)}):off());
export const POST=(req:Request)=>withBear(req,async({store})=>{if(!flags.contacts())return off();
 try{return json(await changeContact(store,contactInput.parse(await readJson(req))));}
 catch(e){if(e instanceof ZodError){const p=e.issues.find(i=>i.path[0]==='phone');return json({error:p?'That doesn’t look like a phone number.':e.issues.some(i=>i.path[0]==='name')?'That name is too long.':e.issues.some(i=>i.path[0]==='note')?'That note is too long (200 letters at most).':'Check the details and try again.'},400);}
  const x=e as {status?:number;message:string};if(x.status)return json({error:x.message},x.status);throw e;}},{write:true});
