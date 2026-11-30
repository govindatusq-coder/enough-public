// What place reminders can do, given what iOS allowed, in plain words. Pure, so every state is tested
// (tests/bear-places.test.mjs). Declining, revoking or approximate location never changes her lists: it only says what's missing.
export type LocationStatus='not_determined'|'denied'|'restricted'|'when_in_use'|'always';
export interface PermissionState{location:{status:LocationStatus;precise:boolean;servicesEnabled:boolean;monitoringAvailable:boolean};notifications:'authorized'|'denied'|'not_determined'|'provisional'|'ephemeral'}
// What she gets from the permissions, in plain words, given what iOS allowed.
export function permissionWords(i:PermissionState|null):{ok:boolean;text:string}{
 if(!i)return {ok:false,text:''};const l=i.location;
 if(!l.servicesEnabled)return {ok:false,text:'Location Services are off on this iPhone, so Bear can’t notice when you’re near. Your list works as usual.'};
 if(l.status==='denied'||l.status==='restricted')return {ok:false,text:'Location is off for Load Bear, so there won’t be arrival reminders. Your list works as usual, and “What can I do here?” in Lighten Load still works when you pick the place.'};
 if(l.status!=='always')return {ok:false,text:'iOS only lets Load Bear use location while it’s open, so it can’t remind you on arrival. Choose “Always” for Load Bear in Settings → Location if you want these reminders.'};
 if(!l.precise)return {ok:false,text:'Approximate location is on for Load Bear. iOS needs precise location to notice you’re near a shop. Turn on Precise Location in Settings if you want these reminders.'};
 if(!l.monitoringAvailable)return {ok:false,text:'This iPhone can’t watch for places. Your list works as usual.'};
 if(i.notifications==='denied')return {ok:false,text:'Notifications are off for Load Bear, so the reminder can’t show. Turn them on in Settings if you want it.'};
 return {ok:true,text:'On. When you’re near, Bear sends one reminder for that visit (never in your quiet hours). Nothing is ticked off unless you do it.'};
}

