import {serverSecret} from '@/lib/bear/push-keys';
import {readCalendarLink,reminderIcs} from '@/lib/bear/reminders/calendar';
export const dynamic='force-dynamic';
// Opened in Safari from the app ("Add to Calendar"): Safari offers to add the event, and Calendar alerts at the reminder time.
export async function GET(req:Request){
 const u=new URL(req.url);const item=readCalendarLink(serverSecret(),u.searchParams.get('d')||'',u.searchParams.get('s')||'');
 if(!item)return new Response('That calendar link isn’t valid.',{status:404});
 return new Response(reminderIcs(item,u.origin),{headers:{'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':'inline; filename="load-bear-reminder.ics"','Cache-Control':'no-store'}});
}
