// A list's icon drawn as a line icon in the app's own style, in place of the emoji it was saved with (lib/bear/board/logic.ts
// LIST_ICONS). The emoji stays the stored value, so nothing about her lists changes; an emoji this doesn't know is shown as it is.
const P:Record<string,{d:React.ReactNode;ink:string;tint:string}>={
 '🌙':{ink:'#5B4BC4',tint:'#ECE8FB',d:<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>},
 '📞':{ink:'#14806F',tint:'#DDF3EE',d:<path d="M21 16.4v2.8a1.9 1.9 0 0 1-2.1 1.9 18.6 18.6 0 0 1-8.1-2.9 18.3 18.3 0 0 1-5.6-5.6A18.6 18.6 0 0 1 2.3 4.4 1.9 1.9 0 0 1 4.2 2.3H7a1.9 1.9 0 0 1 1.9 1.6c.1.9.4 1.7.7 2.5a1.9 1.9 0 0 1-.4 2L8 9.6a15 15 0 0 0 5.6 5.6l1.2-1.2a1.9 1.9 0 0 1 2-.4c.8.3 1.6.6 2.5.7a1.9 1.9 0 0 1 1.7 2.1z"/>},
 '🔄':{ink:'#C8522A',tint:'#FFE7DC',d:<><path d="M20 11a8 8 0 0 0-14.3-4.3L4 8.5"/><path d="M4 3.5v5h5"/><path d="M4 13a8 8 0 0 0 14.3 4.3l1.7-1.8"/><path d="M20 20.5v-5h-5"/></>},
 '✨':{ink:'#B07A00',tint:'#FFF1CF',d:<><path d="M11 3.5 12.8 8l4.5 1.8-4.5 1.8L11 16l-1.8-4.4L4.7 9.8 9.2 8z"/><path d="M18.5 14.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z"/></>},
 '📅':{ink:'#2668A8',tint:'#E0EEFA',d:<><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></>},
 '🌱':{ink:'#3E8A33',tint:'#E2F3DD',d:<><path d="M12 20.5V12"/><path d="M12 12C12 8 9.2 5.5 4.5 5.5 4.5 9.8 7.4 12 12 12z"/><path d="M12 14.5c0-3.6 2.5-6 7-6 0 4-2.6 6-7 6z"/></>},
 '🏠':{ink:'#2668A8',tint:'#E0EEFA',d:<><path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/></>},
 '🛒':{ink:'#14806F',tint:'#DDF3EE',d:<><circle cx="9.5" cy="19.5" r="1.4"/><circle cx="17.5" cy="19.5" r="1.4"/><path d="M2.5 3.5h2.6L7.6 15h10.6l2.1-8.5H5.8"/></>},
 '💼':{ink:'#5C4A3A',tint:'#F1E9E1',d:<><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18"/></>},
 '🎒':{ink:'#C8522A',tint:'#FFE7DC',d:<><path d="M6 10a6 6 0 0 1 12 0v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/><path d="M9.5 4.5V6M14.5 4.5V6M9 14h6v3.5H9z"/></>},
 '❤️':{ink:'#D23B4E',tint:'#FFE3E6',d:<path d="M12 20s-7.4-4.4-9.1-8.9A4.9 4.9 0 0 1 12 6.4a4.9 4.9 0 0 1 9.1 4.7C19.4 15.6 12 20 12 20z"/>},
 '🚗':{ink:'#2668A8',tint:'#E0EEFA',d:<><path d="M5 12.5 6.8 7.5A2 2 0 0 1 8.7 6h6.6a2 2 0 0 1 1.9 1.5l1.8 5"/><rect x="3" y="12.5" width="18" height="5" rx="2"/><path d="M6 17.5v2M18 17.5v2M7 15h.01M17 15h.01"/></>},
 '💰':{ink:'#3E8A33',tint:'#E2F3DD',d:<><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/></>},
 '🎁':{ink:'#D23B4E',tint:'#FFE3E6',d:<><rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12"/><path d="M12 8S10.5 4 8.3 4.6C6.6 5 7 7.4 8.6 7.8 10 8 12 8 12 8zM12 8s1.5-4 3.7-3.4c1.7.4 1.3 2.8-.3 3.2C14 8 12 8 12 8z"/></>},
 '🩺':{ink:'#14806F',tint:'#DDF3EE',d:<><path d="M6 3.5v5a4.5 4.5 0 0 0 9 0v-5"/><path d="M10.5 13v1.5a5 5 0 0 0 10 0V13"/><circle cx="20.5" cy="11" r="1.8"/></>},
 '🐔':{ink:'#B07A00',tint:'#FFF1CF',d:<><circle cx="6.5" cy="10.5" r="1.7"/><circle cx="10" cy="6.5" r="1.7"/><circle cx="14.5" cy="6.5" r="1.7"/><circle cx="18" cy="10.5" r="1.7"/><path d="M8 17.5c0-2.6 1.8-4.8 4.2-4.8s4.2 2.2 4.2 4.8c0 1.8-1.8 2.5-4.2 2.5S8 19.3 8 17.5z"/></>},
 '📝':{ink:'#5B4BC4',tint:'#ECE8FB',d:<><path d="M14 3.5H7A2 2 0 0 0 5 5.5v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-10z"/><path d="M14 3.5v5h5M8.5 13h7M8.5 16.5h4.5"/></>},
 '⭐':{ink:'#B07A00',tint:'#FFF1CF',d:<path d="m12 3.5 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>},
};
export const listTone=(emoji:string)=>P[emoji]?{ink:P[emoji].ink,tint:P[emoji].tint}:{ink:'var(--navy)',tint:'#EEF1F5'};
export function ListIcon({emoji,size=22}:{emoji:string;size?:number}){
 const p=P[emoji];if(!p)return <span className="list-emoji" aria-hidden="true">{emoji}</span>;
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{color:p.ink}}>{p.d}</svg>;
}
