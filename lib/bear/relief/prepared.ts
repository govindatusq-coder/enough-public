// Everything Bear (or she) has got ready for one job, read from the five places it is kept, as one list. Read-only: the
// stores stay where they are (moving them would be a migration for no gain to her); this is the single place that knows
// about all five, so the relief ladder, and anything later, asks one question: "what is ready for this, and is it current?"
import type {Task} from '../domain/types.ts';

export type PreparedSource='plan'|'document'|'form'|'agent_draft'|'her_draft';
export interface PreparedItem{source:PreparedSource;title:string;at:string|null;byHer:boolean;
 /** Bear redid it by itself, and why. */
 updated:string|null;
 /** It may no longer fit, and why. */
 stale:string|null}

export function preparedOf(t:Task):PreparedItem[]{
 const out:PreparedItem[]=[];
 const p=t.rre?.execution.prepared;
 if(p)out.push({source:'plan',title:p.title,at:p.at,byHer:false,updated:p.updated?.reason||null,stale:p.stale?.reason||null});
 if(t.prepared)out.push({source:'document',title:t.prepared.work||'Prepared from a document',at:null,byHer:false,updated:null,stale:null});
 if(t.preparedForm)out.push({source:'form',title:'The prepared form',at:t.preparedForm.preparedAt,byHer:false,updated:null,stale:null});
 const d=t.agent?.draft;
 if(d)out.push({source:'agent_draft',title:d.subject||'A drafted message',at:d.savedAt,byHer:!!d.editedByUser,updated:null,stale:null});
 const h=t.progress?.draft;
 if(h)out.push({source:'her_draft',title:h.subject||'Your draft',at:t.progress?.savedAt||null,byHer:true,updated:null,stale:null});
 return out;
}
/** Something current is ready: what the relief ladder counts as Prepared. A stale item doesn't count until it's checked. */
export const isPrepared=(t:Task)=>preparedOf(t).some(x=>!x.stale);
