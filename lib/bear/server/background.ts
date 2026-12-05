import 'server-only';
import type {BearStore} from '@/lib/bear/store/store';
import type {StructuredModelProvider} from '@/lib/bear/ai/provider';
import {remindByDefault} from '@/lib/bear/reminders/service';
import {prepareAhead} from '@/lib/bear/services/prepare-ahead';
import {researcherFromEnv} from '@/lib/bear/ai/web-lookup';
// What Bear does for her in the background whenever she uses Load Bear (after the response, so nothing waits on it). Never
// throws: a problem here must not break what she was doing.
export async function backgroundWork(store:BearStore,provider:StructuredModelProvider|null){
 try{await remindByDefault(store);}catch{/* next time */}
 // Get what's due soon ready, so the reminder brings finished work.
 try{await prepareAhead(store,{provider,researcher:researcherFromEnv()});}catch{/* next time */}
}
