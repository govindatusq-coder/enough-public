import {json,withBear} from '@/lib/bear/server/context';
import {nativeSync} from '@/lib/bear/places/service';
export const dynamic='force-dynamic';
// For the iPhone app: what is actionable at each of her places (so arrivals can be judged offline, on the phone), any leave-by
// reminders, and her lists as Drop Bear sees them (for the share-sheet preview). Nothing about where she has been is sent here.
export const GET=(req:Request)=>withBear(req,async({store})=>json(await nativeSync(store)));
