// What a nudge is about, from the task's own words: "Hear back from the plumber about the quote" → "about the quote";
// "Chase Sam re Saturday" → "about Saturday"; "Sam to confirm the carpool" → "about the carpool". Shared by the chase
// notification and the drafted nudge, so both read naturally.
const LEAD=/^(?:hear back from|chase(?: up)?|follow(?:ing)? up(?: with| on)?|wait(?:ing)? (?:for|on)|check (?:in )?with|remind|ask|get(?: back from)?|ping|nudge)\s+/i;
export function nudgeAbout(title:string):string{
 const t=title.trim().replace(/[.!?]+$/,'');
 const about=/\b(?:about|re|regarding|for)\s+(.+)$/i.exec(t);if(about)return `about ${about[1]}`;
 const to=/\bto\s+(?:confirm|reply|respond|get back(?: to me)?|send|let me know)(?:\s+(?:about|on))?\s+(.+)$/i.exec(t);if(to)return `about ${to[1]}`;
 const rest=t.replace(LEAD,'');return `on ${rest.charAt(0).toLowerCase()+rest.slice(1)}`;
}
export const nudgeText=(title:string,who:string|null,me:string|null)=>`Hi${who?' '+who.split(/\s+/)[0]:''}, just following up ${nudgeAbout(title)}. Could you let me know when you get a chance? Thanks${me?', '+me:''}`;
