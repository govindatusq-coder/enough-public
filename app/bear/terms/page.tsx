import type {Metadata} from 'next';
import Link from 'next/link';
import {TopBar} from '@/components/bear/ui';
import {operator} from '@/lib/bear/operator';
export const metadata:Metadata={title:'Terms of use · Load Bear'};
// Plain-language terms of use. They must never take away rights under the Australian Consumer Law. NOT reviewed by a lawyer:
// see docs/launch/LEGAL_REVIEW.md before the public launch.
const UL={paddingLeft:20,margin:0,display:'grid',gap:8} as const;
function Part({title,children}:{title:string;children:React.ReactNode}){return <section className="section"><p className="eyebrow">{title}</p><div className="card small">{children}</div></section>;}
export default function BearTerms(){
 const o=operator();
 const contact=o.email?<a href={`mailto:${o.email}`} style={{textDecoration:'underline'}}>{o.email}</a>:<>the contact details on <a href={o.supportUrl} style={{textDecoration:'underline'}}>{o.supportUrl.replace(/^https?:\/\//,'')}</a></>;
 return <main id="main" className="bear-screen flow">
  <TopBar back={{href:'/bear/me',label:'Settings'}}/>
  <h1>Terms of use</h1>
  <p className="muted" style={{marginTop:8}}>The deal between you and Load Bear, in plain words. Last updated {o.policyDate}.</p>

  <Part title="The basics"><p style={{margin:0}}>Load Bear is provided by {o.name}{o.abn?<> (ABN {o.abn})</>:null}. By creating an account you agree to these terms and to how we handle information in our <Link href="/bear/privacy" style={{textDecoration:'underline'}}>Privacy policy</Link>. You need to be 18 or older to use Load Bear.</p></Part>

  <Part title="What Bear does, and doesn’t"><ul style={UL}>
   <li>Bear helps you keep track of family and household jobs: it sorts what you give it, prepares drafts, lists and links, and reminds you.</li>
   <li>Bear never sends, submits, books or pays anything for you. You decide and you do the final step, so please check what Bear prepared first.</li>
   <li>Bear can misread things or find out-of-date information. It isn’t a substitute for professional advice (medical, legal or financial), and it isn’t an emergency service. In an emergency, call 000.</li>
   <li>Reminders depend on your phone, its settings and the internet, so they can occasionally be late or missed. Don’t rely on Bear alone for anything critical.</li>
  </ul></Part>

  <Part title="Your account and your content"><ul style={UL}>
   <li>Keep your password to yourself. You’re responsible for what happens in your account.</li>
   <li>What you give Bear stays yours. You let us store and process it only to provide Load Bear to you, as the Privacy policy describes.</li>
   <li>Only give Bear other people’s details if they’d expect it, and don’t use Load Bear to break the law, harass anyone, or interfere with the service.</li>
   <li>You can delete your account and everything in it at any time in <Link href="/bear/me" style={{textDecoration:'underline'}}>Settings</Link>.</li>
  </ul></Part>

  <Part title="Cost"><p style={{margin:0}}>Load Bear is free at the moment. If that changes, we’ll tell you clearly before you’re charged anything, and you can choose not to continue.</p></Part>

  <Part title="Other services"><p style={{margin:0}}>Bear may link to websites, forms and apps run by others (such as a school or club). We don’t control them, and their own terms apply when you use them.</p></Part>

  <Part title="Your consumer rights"><p style={{margin:0}}>Our services come with guarantees that cannot be excluded under the Australian Consumer Law. Nothing in these terms takes away those rights. Apart from those rights, and to the extent the law allows, we aren’t responsible for loss caused by relying on what Bear prepared without checking it, or by things outside our reasonable control.</p></Part>

  <Part title="Changes, and ending"><ul style={UL}>
   <li>We may update Load Bear and these terms. If a change matters, we’ll tell you in the app before it applies.</li>
   <li>We may suspend an account that’s being misused, and we’ll tell you why unless the law stops us.</li>
   <li>If we ever stop running Load Bear, we’ll give you reasonable notice so you can take what you need.</li>
  </ul></Part>

  <Part title="Contact"><p style={{margin:0}}>Questions or complaints: {contact}. These terms are governed by the laws of {o.place||'Australia'}.</p></Part>
 </main>;
}
