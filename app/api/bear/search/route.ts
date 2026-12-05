import {json,withBear} from '@/lib/bear/server/context';
import {searchQuery,searchTasks} from '@/lib/bear/services/search';
export const dynamic='force-dynamic';
// Bear Brain search: keyword and due date, across current or completed tasks.
export const GET=(req:Request)=>withBear(req,async({store})=>json(await searchTasks(store,searchQuery.parse(Object.fromEntries(new URL(req.url).searchParams)))));
