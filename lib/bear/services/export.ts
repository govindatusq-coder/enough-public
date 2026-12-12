// "Download my data": everything Load Bear holds about her, as one JSON file (Australian Privacy Principle 12, access).
// Her own rows only (the store is per person). Secrets that would let someone act as her are left out: the encrypted
// calendar sign-in tokens and her devices' push keys (what they are is listed, not the keys themselves).
import {indexes,type BearStore,type TableName} from '../store/store.ts';

export const EXPORT_VERSION=1;
const LEFT_OUT:Partial<Record<TableName,(row:Record<string,unknown>)=>Record<string,unknown>>>={
 connected_accounts:({encrypted:_e,...rest})=>rest,
 push_subscriptions:({keys:_k,endpoint,...rest})=>({...rest,device:String(endpoint||'').replace(/^https:\/\/([^/]+).*$/,'$1')}),
};
export async function exportMyData(store:BearStore,extra:Record<string,unknown>={},now=new Date()){
 const tables:Record<string,unknown[]>={};
 for(const table of Object.keys(indexes) as TableName[]){
  const rows=await store.list(table) as unknown as Record<string,unknown>[];const shape=LEFT_OUT[table];
  if(rows.length)tables[table]=shape?rows.map(shape):rows;
 }
 return {format:'load-bear-export',version:EXPORT_VERSION,exportedAt:now.toISOString(),
  note:'Everything Load Bear holds about you. Sign-in tokens and device push keys are left out because they would let someone act as you.',
  tables,...extra};
}
