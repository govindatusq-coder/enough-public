import type {Metadata} from 'next';
import {OwnerSummary} from '@/components/bear/owner-summary';
export const metadata:Metadata={title:'Owner · Load Bear',robots:{index:false,follow:false}};
// The owner's view of Proactive Help across everyone: counts and rates only. Not linked from the app; it asks for the owner
// key (BEAR_CRON_SECRET) each time and keeps it only while the page is open.
export default function OwnerPage(){return <main id="main" className="bear-screen flow"><h1>Proactive Help: how it’s going</h1><OwnerSummary/></main>;}
