'use client';
// Settings → Sounds: the soft "wink" chime when she ticks something off. Kept on this device; the phone's silent switch mutes it anyway.
import {useState,useSyncExternalStore} from 'react';
import {chime,setSoundOn,soundOn} from './celebrate';
export function SoundSetting(){
 // The saved choice is read on the phone (null while the page is drawn on the server); a flip is kept in state.
 const saved=useSyncExternalStore(()=>()=>{},()=>soundOn(),()=>null);const [mine,setMine]=useState<boolean|null>(null);const on=mine??saved;
 const flip=()=>{const next=!on;setSoundOn(next);setMine(next);if(next)chime();};
 return <div className="card ai-consent-setting" style={{marginTop:12}}>
  <label className="ai-switch-row"><span><strong>Sounds</strong><span className="small">{on===false?'Off. ':'On. '}A soft, dreamy chime that drifts down with the confetti when you tick something off, like Bear giving you a wink. Your phone’s silent switch mutes it too.</span></span>
   <input type="checkbox" role="switch" checked={!!on} disabled={on===null} onChange={flip}/></label>
 </div>;
}
