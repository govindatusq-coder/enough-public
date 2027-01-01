import type {Metadata} from 'next';
import Link from 'next/link';
import {TopBar} from '@/components/bear/ui';
import {operator} from '@/lib/bear/operator';
export const metadata:Metadata={title:'Privacy · Load Bear'};
// Privacy policy written to the Australian Privacy Principles (APP 1 and APP 8 in particular), describing what Load Bear actually
// does today. It has NOT been reviewed by a lawyer: see docs/launch/LEGAL_REVIEW.md before the public launch. Who runs Load Bear,
// the ABN and the contact address come from settings (lib/bear/operator.ts), so nothing here is made up.
const UL={paddingLeft:20,margin:0,display:'grid',gap:8} as const;
function Part({title,children}:{title:string;children:React.ReactNode}){return <section className="section"><p className="eyebrow">{title}</p><div className="card small">{children}</div></section>;}
export default function BearPrivacy(){
 const o=operator();
 const contact=o.email?<a href={`mailto:${o.email}`} style={{textDecoration:'underline'}}>{o.email}</a>:<>the contact details on <a href={o.supportUrl} style={{textDecoration:'underline'}}>{o.supportUrl.replace(/^https?:\/\//,'')}</a></>;
 return <main id="main" className="bear-screen flow">
  <TopBar back={{href:'/bear/me',label:'Settings'}}/>
  <h1>Privacy</h1>
  <p className="muted" style={{marginTop:8}}>What Load Bear collects, why, who it goes to, and how to see, fix or delete it. Last updated {o.policyDate}.</p>

  <Part title="Who we are"><p style={{margin:0}}>Load Bear is run by {o.name}{o.abn?<> (ABN {o.abn})</>:null}{o.place?<>, {o.place}</>:null}. We follow the Australian Privacy Principles in the <i>Privacy Act 1988</i> (Cth). For anything about your information, contact us at {contact}.</p></Part>

  <Part title="What we collect"><ul style={UL}>
   <li><b>Your account:</b> your name, email address and password (stored scrambled; we can’t read it).</li>
   <li><b>What you give Bear:</b> what you type or say, photos, screenshots, PDFs, links, and emails you forward or share to Bear, and what Bear reads from them (dates, amounts, who asked, what’s needed).</li>
   <li><b>What you set up:</b> tasks, lists, reminders, notes, answers to Bear’s questions, and what you mark done or put off.</li>
   <li><b>Headspace answers (optional):</b> if you answer Bear’s short “how much room do you have?” questions, your answers and when you gave them. They’re only used to show you your own record and, in counts that identify no one, to see whether Bear is helping. They are never used for advertising or pricing, never sold, and never shared with an employer. Turn them off, hide the numbers or delete them in Settings.</li>
   <li><b>About your household:</b> only what you choose to tell Bear, such as your children’s first names, ages, school and allergies.</li>
   <li><b>Other people’s details you enter:</b> for example the name and mobile number of someone you ask to help through Share Bear, or the contacts you save in Bear Brain (the plumber, the swim school, a neighbour). Contacts are private to you, and tapping one only opens your phone to call it. Please only give these if they’d expect it.</li>
   <li><b>Bills:</b> the biller, amount, dates and payment reference. Bear never asks for card numbers, CVVs or bank passwords.</li>
   <li><b>Places:</b> shops you save for place reminders, and your home location if you tap “I’m at home”. Your iPhone works out when you’re near a saved place; that stays on your phone. If you ask “What can I do here?”, your location is used for that answer only and isn’t kept.</li>
   <li><b>Calendars you connect:</b> if you connect Outlook or Google Calendar, Bear reads the next few weeks and keeps only the title and day of events it can help you get ready for.</li>
   <li><b>Your device:</b> a notification address so reminders reach your phone, and your time zone.</li>
   <li><b>How you use Bear:</b> which features you use and how you respond to suggestions, so Bear can fit your week. Bear doesn’t use advertising or tracking tools.</li>
  </ul><p style={{margin:'10px 0 0'}}>All of this is linked to your account so Bear can work for you. None of it is used to track you across other companies’ apps or websites, and none of it is used for advertising.</p></Part>

  <Part title="Why we collect it"><ul style={UL}>
   <li>To do what you ask: sort what you give Bear, prepare things, and remind you at the right time.</li>
   <li>To learn what suits you, such as your busier days and the times you like to be reminded.</li>
   <li>To keep Load Bear working and secure, and to fix problems.</li>
   <li>To answer you when you contact us.</li>
  </ul><p style={{margin:'10px 0 0'}}>We don’t sell your information, use it for advertising, or share it for anyone else’s marketing. You can use Load Bear under your first name only.</p></Part>

  <Part title="AI, and who else handles it"><ul style={UL}>
   <li><b>Anthropic (United States):</b> only if you said yes to “Let Bear use AI”. What you give Bear is sent to Anthropic’s AI to be read and to look things up on the web. Anthropic’s commercial terms don’t let it train its AI on what Bear sends. You can turn this off in Settings at any time; Bear then uses its own simpler rules.</li>
   <li><b>Vercel</b> (hosting) and <b>Supabase</b> (database and sign-in) store and run Load Bear.</li>
   <li><b>Apple</b> delivers reminders to your iPhone.</li>
   <li><b>Microsoft</b> or <b>Google</b>, only if you connect your calendar.</li>
   <li><b>Resend</b> receives emails you forward to your Bear address.</li>
   <li><b>Twilio</b> sends a text only when you ask Share Bear to text someone for you.</li>
   <li><b>OpenStreetMap</b> receives the words you type when you search for a shop by name (never who or where you are).</li>
  </ul><p style={{margin:'10px 0 0'}}>These providers may store or access your information outside Australia, mainly in the United States. We only use providers that keep it confidential and use it to provide their service to us. The people who run Load Bear can technically reach the database to keep it running; they don’t look at your items for any other reason.</p></Part>

  <Part title="Keeping it safe, and for how long"><p style={{margin:0}}>Your information is sent encrypted, and only your signed-in account can open your items. Other Load Bear users can’t, unless you share something with them. We keep your information while you have an account. When you delete your account, everything Bear holds about you is removed straight away and your sign-in stops working; copies in our providers’ backups are removed as those backups expire. If your email address is still on our sign-in list after that, we remove it when you ask, within 30 days. If a data breach is likely to cause you serious harm, we’ll tell you and the Office of the Australian Information Commissioner (OAIC), as the law requires.</p></Part>

  <Part title="See, fix or delete it"><ul style={UL}>
   <li>You can see and change almost everything in the app, and download a copy of everything we hold about you from Settings (Download my data). To correct anything else, contact us. We’ll reply within 30 days.</li>
   <li>In <Link href="/bear/me" style={{textDecoration:'underline'}}>Settings</Link> you can <b>delete your account and everything Bear holds about you</b>. It can’t be undone.</li>
  </ul></Part>

  <Part title="Children"><p style={{margin:0}}>Load Bear is for adults. Children don’t use it. Parents may give Bear details about their children so it can help, and can delete them at any time.</p></Part>

  <Part title="Questions and complaints"><p style={{margin:0}}>Contact us at {contact}. We’ll look into it and reply within 30 days. If you’re not happy with our answer, you can complain to the OAIC at <a href="https://www.oaic.gov.au" style={{textDecoration:'underline'}}>oaic.gov.au</a> or on 1300 363 992.</p></Part>

  <Part title="Good to know"><ul style={UL}>
   <li>Bear can misread things. It shows what it found so you can check it, and asks before anything important changes. It never sends, submits, books or pays anything for you.</li>
   <li>Don’t give Bear anything you wouldn’t want read by an AI service, such as full medical records.</li>
   <li>If we change this policy in a way that matters, we’ll tell you in the app first. See also the <Link href="/bear/terms" style={{textDecoration:'underline'}}>Terms of use</Link>.</li>
  </ul></Part>
 </main>;
}
