import {BottomNav} from '@/components/bear/bottom-nav';
import {CoachTour} from '@/components/bear/coach-tour';
import {Splash} from '@/components/bear/splash';
import {ReminderAsk} from '@/components/bear/reminder-ask';
import {AiConsentAsk} from '@/components/bear/ai-consent';
export default function AppLayout({children}:{children:React.ReactNode}){return <>{children}<BottomNav/><Splash/><CoachTour/><ReminderAsk/><AiConsentAsk/></>;}
