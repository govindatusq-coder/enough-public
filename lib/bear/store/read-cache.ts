import type {BearStore,Query,TableName,Tables,StoredFile} from './store.ts';

// One request often reads the same rows many times (the profile is read by a dozen helpers while the main screen loads,
// the open tasks by most of them). Each read is a round trip to the database, so this remembers reads for a moment
// within one request. Any write to a table forgets everything remembered for that table (before and after the write,
// so a read that raced the write is dropped too), a database function or a full erase forgets everything, and nothing
// is remembered for more than two seconds. Every read hands back its own copy, so a caller changing what it got
// can't change what the next caller sees.
const TTL_MS=2000;
type Entry={at:number;p:Promise<unknown>};
const INNER=Symbol('uncached');

export function withReadCache(inner:BearStore):BearStore{
 if((inner as unknown as Record<symbol,unknown>)[INNER])return inner;
 const memo=new Map<string,Map<string,Entry>>();
 const forget=(table?:string)=>{if(table)memo.delete(table);else memo.clear();};
 const read=<T,>(table:string,key:string,load:()=>Promise<T>):Promise<T>=>{
  let t=memo.get(table);if(!t){t=new Map();memo.set(table,t);}
  const hit=t.get(key);const now=Date.now();
  if(hit&&now-hit.at<TTL_MS)return hit.p.then(v=>structuredClone(v) as T);
  const p=load();const entry={at:now,p};t.set(key,entry);
  // A failed read is never remembered: the next caller tries again.
  p.catch(()=>{if(memo.get(table)?.get(key)===entry)memo.get(table)!.delete(key);});
  return p.then(v=>structuredClone(v));
 };
 const write=async<T,>(table:string|undefined,run:()=>Promise<T>):Promise<T>=>{forget(table);try{return await run();}finally{forget(table);}};
 const store:BearStore&{readonly db?:unknown}={
  get userId(){return inner.userId;},
  // Some server helpers reach the database client directly (sharing, data export): pass it through.
  get db(){return (inner as unknown as {db?:unknown}).db;},
  get:<K extends TableName>(table:K,id:string)=>read(table,'get:'+id,()=>inner.get(table,id)),
  list:<K extends TableName>(table:K,query?:Query)=>read(table,'list:'+JSON.stringify(query??{}),()=>inner.list(table,query)),
  insert:<K extends TableName>(table:K,row:Tables[K])=>write(table,()=>inner.insert(table,row)),
  update:<K extends TableName>(table:K,id:string,patch:Partial<Tables[K]>)=>write(table,()=>inner.update(table,id,patch)),
  remove:<K extends TableName>(table:K,id:string)=>write(table,()=>inner.remove(table,id)),
  putFile:(objectKey:string,bytes:Uint8Array,mime:string):Promise<StoredFile>=>inner.putFile(objectKey,bytes,mime),
  eraseAll:()=>write(undefined,()=>inner.eraseAll()),
  getFile:(objectKey:string)=>inner.getFile(objectKey),
  fileUrl:(objectKey:string,expiresSeconds?:number)=>inner.fileUrl(objectKey,expiresSeconds),
  ...(inner.rpc?{rpc:(name:string,args:Record<string,unknown>)=>write(undefined,()=>inner.rpc!(name,args))}:{}),
 };
 Object.defineProperty(store,INNER,{value:inner});
 return store;
}
// The store without the cache: for work that runs on after the response (background planning), which may overlap
// changes made from another device.
export function uncached(store:BearStore):BearStore{return ((store as unknown as Record<symbol,BearStore|undefined>)[INNER])||store;}
