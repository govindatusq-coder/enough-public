// What "Give to Bear" will do with something shared from another app, worked out on the phone inside the share sheet (no
// network, no AI) with the same list recognition Drop Bear uses: "Add 3 items to Woolies", "Save school notice", "Call the
// dentist". She can change the list before saving. The app then saves it through the normal capture path with the same choices.
//
// A photo or PDF arrives here as the text the phone read from it (Apple's on-device text recognition / PDF text). When no text
// could be read, the result says so honestly ("Bear will read it in the app") instead of guessing.
import {planCapture,type RouteDecision,type RouteList,type RecentRoute} from '../lists/router.ts';
import {interpret} from '../agent/interpret.ts';
import {sortOne} from '../services/sorter.ts';
import {splitTodos} from '../services/split-todos.ts';

export interface PreviewLine{kind:'add'|'create'|'choose'|'update'|'task'|'notice'|'save';text:string;
 // For list lines: where it goes now (null = a new list), and the lists she could move it to.
 group:number|null;listId:string|null;title:string;count:number;options:{id:string;title:string}[]}
// send: 'text' saves what was read through Drop Bear's path (lists, tasks, notices); 'file' sends the photo or PDF itself through
// the document path (bills, forms and letters keep their own check screen), read in the app.
export interface SharePreview{headline:string;lines:PreviewLine[];needsApp:boolean;question:string|null;send:'text'|'file'}
export interface PreviewInput{text:string;lists:RouteList[];recent:RecentRoute|null;today:string;now:string;
 source:'text'|'url'|'image'|'pdf';readText:boolean}

const plural=(n:number,w:string)=>`${n} ${w}${n===1?'':'s'}`;

export function sharePreview(i:PreviewInput):SharePreview{
 const text=i.text.trim();
 if(!text)return {headline:i.source==='pdf'?'Save document for Bear':i.source==='image'?'Save photo for Bear':'Nothing to save',lines:[{kind:'save',text:'Bear will read it when you open Load Bear.',group:null,listId:null,title:'',count:0,options:[]}],needsApp:true,question:null,send:'file'};
 const mine=i.lists.filter(l=>!l.preference).map(l=>({id:l.id,title:l.title}));
 // A notice that needs nothing (an opt-out-only school notice): saved as information, never a task.
 const read=interpret(text,i.today);
 if(read&&read.kind==='no_action'){const what=/school|class|student|teacher|excursion|carnival|camp|uniform|term/i.test(text)?'school notice':'notice';
  return {headline:`Save ${what}`,lines:[{kind:'notice',text:`No action needed. ${read.reason}`,group:null,listId:null,title:what,count:0,options:[]}],needsApp:false,question:null,send:'text'};}
 const d:RouteDecision=planCapture(text,i.lists,i.recent,i.today,new Date(i.now));
 const lines:PreviewLine[]=[];let question:string|null=null;
 if(d.kind==='route'){
  d.groups.forEach((g,ix)=>{
   if(g.action==='append')lines.push({kind:'add',text:`Add ${plural(g.members.length,'item')} to ${g.title}`,group:ix,listId:g.listId,title:g.title,count:g.members.length,options:mine});
   else if(g.action==='create')lines.push({kind:'create',text:g.members.length?`Start ${g.title} with ${plural(g.members.length,'item')}`:`Start a list: ${g.title}`,group:ix,listId:null,title:g.title,count:g.members.length,options:mine});
   else if(g.action==='suggest'){lines.push({kind:'choose',text:`Add ${plural(g.members.length,'item')} to ${g.options.map(o=>o.title).join(' or ')}?`,group:ix,listId:null,title:g.title,count:g.members.length,options:g.options});
    // Asked only because the answer decides where it goes (one question, inside the share sheet).
    question=question||`Which list: ${g.options.map(o=>o.title).join(' or ')}?`;}
   else if(g.action==='update')lines.push({kind:'update',text:`Change “${g.match}” to “${g.to}”`,group:ix,listId:g.listId,title:g.to,count:1,options:[]});
  });
  for(const l of d.loose)for(const part of l.whole?[l.text]:splitTodos(l.text,6))lines.push(taskLine(part,i.today));
 }else for(const part of splitTodos(text,6))lines.push(taskLine(part,i.today));
 if(!lines.length)lines.push(taskLine(text,i.today));
 // A photo or PDF that isn't a list (a bill, a form, a letter): the document itself goes to Bear, which reads it properly in the
 // app, rather than a guess from the words on it.
 if((i.source==='image'||i.source==='pdf')&&!lines.some(l=>['add','create','choose','update'].includes(l.kind))){const what=i.source==='pdf'?'document':'photo';
  return {headline:`Save ${what} for Bear`,lines:[{kind:'save',text:'Bear will read it properly when you open Load Bear.',group:null,listId:null,title:'',count:0,options:[]}],needsApp:true,question:null,send:'file'};}
 const headline=lines.length===1?lines[0].text:summary(lines);
 return {headline,lines,needsApp:false,question,send:'text'};
}
function taskLine(s:string,today:string):PreviewLine{const t=sortOne(s,today).title||s;return {kind:'task',text:t,group:null,listId:null,title:t,count:1,options:[]};}
function summary(lines:PreviewLine[]){const lists=lines.filter(l=>l.kind!=='task'&&l.kind!=='notice'&&l.kind!=='save').length,tasks=lines.filter(l=>l.kind==='task').length;
 return [lists?plural(lists,'list'):null,tasks?plural(tasks,'task'):null].filter(Boolean).join(' and ');}

// The choice she made in the share sheet, applied to the decision the app makes again from the same text. A list moved to one
// of her lists appends there; "new list" keeps a create. Anything not matching is left as Bear decided.
export interface ShareChoice{group:number;listId:string|null;title?:string|null}
export function applyChoices(d:RouteDecision,choices:ShareChoice[],lists:{id:string;title:string}[]):RouteDecision{
 if(d.kind!=='route'||!choices.length)return d;
 const groups=d.groups.map((g,ix)=>{const c=choices.find(x=>x.group===ix);if(!c||g.action==='update')return g;
  if(c.listId){const l=lists.find(x=>x.id===c.listId);if(!l)return g;return {action:'append' as const,listId:l.id,title:l.title,icon:'icon' in g?g.icon:'📝',members:g.members,explicit:true,why:'you chose it'};}
  const title=(c.title||g.title).trim().slice(0,40)||g.title;return {action:'create' as const,listId:null,title,icon:'icon' in g?g.icon:'📝',members:g.members,explicit:true,why:'you chose it'};});
 return {...d,groups};
}
