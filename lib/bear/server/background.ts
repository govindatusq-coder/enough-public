import 'server-only';
import type {BearStore} from '@/lib/bear/store/store';
import type {StructuredModelProvider} from '@/lib/bear/ai/provider';
import {remindByDefault} from '@/lib/bear/reminders/service';
import {prepareAhead} from '@/lib/bear/services/prepare-ahead';
import {giftSearchFromEnv,researcherFromEnv,webAgentFromEnv} from '@/lib/bear/ai/web-lookup';
import {researchPending} from '@/lib/bear/research/service';
import {researchGiftRequests} from '@/lib/bear/systems/gifts';
import {refreshCalendarMoments} from '@/lib/bear/systems/calendar-moments';
import {calendarDeps} from '@/lib/bear/server/calendar';
import {isConnected} from '@/lib/bear/calendar/accounts';
import {tokenGetter} from '@/lib/bear/calendar/service';
import {GraphMailer} from '@/lib/bear/agent/mail';
import {googleConfig,googleReader,googleTokenGetter} from '@/lib/bear/calendar/google';
import type {CalendarSource} from '@/lib/bear/systems/calendar-moments';
// Web lookups go only with an AI provider, which withBear gives only when she said Bear may use AI.
// What Bear does for her in the background whenever she uses Load Bear (after the response, so nothing waits on it). Never
// throws: a problem here must not break what she was doing.
export async function backgroundWork(store:BearStore,provider:StructuredModelProvider|null,opts:{approx?:string|null}={}){
 try{await remindByDefault(store);}catch{/* next time */}
 // Look up whatever would help with what she just added (and anything she changed): the club's page, the booking link, the
 // closing date. A few at a time, within the daily allowance; nothing shown unless real pages back it.
 try{await researchPending(store,provider?webAgentFromEnv():null,new Date(),{approx:opts.approx??null});}catch{/* next time */}
 // Get what's due soon ready, so the reminder brings finished work.
 try{await prepareAhead(store,{provider,researcher:provider?researcherFromEnv():null,approx:opts.approx??null});}catch{/* next time */}
 // Gift ideas she asked for, looked up on the web where that's switched on (common starting points otherwise).
 try{await researchGiftRequests(store,provider?giftSearchFromEnv():null);}catch{/* next time */}
 // Events in her Outlook or Google calendar worth preparing for, from whichever she connected.
 try{const sources:CalendarSource[]=[];const d=calendarDeps();
  if(d.cfg.ready&&await isConnected(store)){const g=new GraphMailer(d.cfg.graphBase,tokenGetter(store,d),d.f);sources.push({source:'outlook',read:(now,days,tz)=>g.upcomingEvents(now,days,tz)});}
  const gc=googleConfig();if(gc.ready&&await isConnected(store,'google'))sources.push({source:'google',read:googleReader(gc,googleTokenGetter(store,gc,fetch),fetch)});
  if(sources.length)await refreshCalendarMoments(store,sources);}catch{/* next time */}
}
