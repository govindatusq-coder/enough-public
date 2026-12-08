'use client';
// Settings › Proactive Help: on/off, the four quick answers, and what Bear keeps for her.
import {SmartBack} from '@/components/bear/smart-back';
import {ProactivePage} from '@/components/bear/proactive-settings';
export default function Proactive(){
 return <main id="main" className="bear-screen">
  <SmartBack fallback={{href:'/bear/me',label:'Settings'}}/>
  <h1>Proactive Help</h1>
  <ProactivePage/>
 </main>;
}
