// Standing ownership: once someone has said yes to taking a job over ("Hand school lunches over to Dan", accepted), she can
// make that kind of job theirs from now on. Then, when she drops another one ("Make school lunches for Friday"), Bear files it
// as Dan's and has it ready to send to him in one tap, instead of it landing on her lists for her to think about.
//
// What it is not: nothing is sent to anyone without her tap, and Dan still says yes to each one (a share only reaches someone
// through a link they open; Bear can't put things in another person's space). She can stop it any time on the Shared screen.
// Pure apart from the profile write; the share itself is read by the caller.
import type {Profile} from '../domain/types.ts';
import type {BearStore} from '../store/store.ts';
import {newId} from '../store/store.ts';
import type {Share} from './shares.ts';

export interface Standing{id:string;topic:string;words:string[];who:string;since:string;shareId:string}

// Words that say how it moves, not what it is.
const NOT_WHAT=new Set('hand handing over to take takes taking ask asking can could would you please the a an my our your his her their of for and on in at with from it this that these those all every each one ones job jobs care looking after sort sorting do doing make making get getting new next again from now'.split(' '));
const norm=(s:string)=>s.toLowerCase().replace(/[’']s\b/g,'').replace(/[’']/g,'').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const stem=(w:string)=>w.length>4&&w.endsWith('ies')?w.slice(0,-3)+'y':w.length>3&&/(?:ches|shes|xes|ses)$/.test(w)?w.slice(0,-2):w.length>3&&w.endsWith('s')&&!w.endsWith('ss')?w.slice(0,-1):w;

/** What a hand-over is about: "Hand school lunches over to Dan" → "school lunches". Null when nothing is left to recognise. */
export function topicOf(title:string,who:string):{topic:string;words:string[]}|null{
 const name=norm(who).split(' ')[0];let t=norm(title);
 t=t.replace(new RegExp(`^(?:ask\\s+)?${name}\\s+to\\s+take\\s+over\\s+`),'').replace(/^hand\s+(.+?)\s+over\s+to\s+\S+$/,'$1').replace(/^hand\s+over\s+(.+?)\s+to\s+\S+$/,'$1');
 const kept=t.split(' ').filter(w=>w&&w!==name&&!NOT_WHAT.has(w)&&!/^\d+$/.test(w));
 const words=[...new Set(kept.map(stem))];
 return words.length?{topic:kept.join(' '),words}:null;
}

/** The standing owner for a new job, if every word of a standing topic is in it. Hand-overs themselves never match. */
export function standingFor(title:string,p:Pick<Profile,'standing'>):Standing|null{
 if(/^\s*hand\b/i.test(title))return null;
 const have=new Set(norm(title).split(' ').map(stem));
 return (p.standing||[]).find(s=>s.words.length>0&&s.words.every(w=>have.has(w)))||null;
}

/** Hand-overs she sent that were accepted and could become standing (with their topic), leaving out ones already standing. */
export function standingOffers(sent:Share[],p:Pick<Profile,'standing'>){
 return sent.filter(s=>s.mode==='transfer'&&(s.status==='accepted'||s.status==='done')).flatMap(s=>{const t=topicOf(s.title,s.toName);
  if(!t||(p.standing||[]).some(x=>x.shareId===s.id||(x.who.toLowerCase()===s.toName.toLowerCase()&&x.words.join(' ')===t.words.join(' '))))return [];
  return [{shareId:s.id,who:s.toName,topic:t.topic}];});
}

/** She said yes: from now on this kind of job is theirs. Only from a hand-over she sent that they accepted. */
export async function makeStanding(store:BearStore,p:Profile,share:Share|null,now:Date):Promise<Standing>{
 if(!share||share.senderId!==store.userId||share.mode!=='transfer'||!['accepted','done'].includes(share.status))throw Object.assign(new Error('Only something they’ve said yes to taking over can be theirs from now on.'),{status:409});
 const t=topicOf(share.title,share.toName);if(!t)throw Object.assign(new Error('Bear couldn’t tell what kind of job this is.'),{status:422});
 const existing=(p.standing||[]).find(x=>x.shareId===share.id);if(existing)return existing;
 const s:Standing={id:newId(),topic:t.topic,words:t.words,who:share.toName,since:now.toISOString(),shareId:share.id};
 await store.update('profiles',p.id,{standing:[...(p.standing||[]),s].slice(-20)});return s;
}
export async function stopStanding(store:BearStore,p:Profile,id:string){
 const list=p.standing||[];const next=list.filter(s=>s.id!==id);if(next.length===list.length)return false;
 await store.update('profiles',p.id,{standing:next});return true;
}

/** After a drop: new jobs that belong to someone standing are marked as theirs (in plain words), ready to send. */
export async function routeStanding(store:BearStore,p:Pick<Profile,'standing'>,ids:string[]):Promise<{taskId:string;title:string;who:string;topic:string}[]>{
 if(!p.standing?.length)return [];const out:{taskId:string;title:string;who:string;topic:string}[]=[];
 for(const id of ids){const t=await store.get('tasks',id);if(!t||t.status!=='open'||t.sharedOut)continue;
  const s=standingFor(t.title,p);if(!s)continue;
  const line=`${s.who} took on ${s.topic} from now on (since ${new Date(s.since).toLocaleDateString('en-AU',{day:'numeric',month:'short'})}). Send this one to ${s.who} to say yes to.`;
  await store.update('tasks',t.id,{notes:[t.notes||'',line].filter(Boolean).join('\n').slice(0,1000),
   understood:{...(t.understood||{schema:'lbuit-1' as const,labels:[],condition:null,unsureDate:false,tentative:false,repeats:0}),owner:{who:s.who,kind:'standing' as const}}});
  out.push({taskId:t.id,title:t.title,who:s.who,topic:s.topic});}
 return out;
}
/** The Drop Bear reply for the first new job that is someone's from now on. */
export const standingTip=(r:{taskId:string;title:string;who:string;topic:string})=>({taskId:r.taskId,text:`“${r.title}” is ${r.who}’s: ${r.who} took on ${r.topic} from now on. Send it to ${r.who}?`,share:{to:r.who}});
