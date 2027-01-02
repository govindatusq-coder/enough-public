import {createServerClient} from '@supabase/ssr';
import {NextResponse,type NextRequest} from 'next/server';
export async function proxy(req:NextRequest){
 let response=NextResponse.next({request:req});
 // Without a Supabase project configured (local development harness) there is no session to refresh.
 if(!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY){response.headers.set('Cache-Control','private, no-store');return response;}
 const db=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{
  cookies:{getAll:()=>req.cookies.getAll(),setAll:(values,headers)=>{
   values.forEach(({name,value})=>req.cookies.set(name,value));response=NextResponse.next({request:req});
   values.forEach(({name,value,options})=>response.cookies.set(name,value,options));
   Object.entries(headers).forEach(([k,v])=>response.headers.set(k,v));
  }}
 });
 const {data}=await db.auth.getClaims();
 // The app opens at /bear: send her on from here, with the sign-in check that has just run, rather than starting
 // the page on the server to check again and read her profile. Home sends anyone still setting up to onboarding.
 if(req.nextUrl.pathname==='/bear'){
  const to=req.nextUrl.clone();to.pathname=data?.claims?'/bear/home':'/bear/welcome';to.search=req.nextUrl.search;
  const go=NextResponse.redirect(to,307);response.cookies.getAll().forEach(c=>go.cookies.set(c));
  go.headers.set('Cache-Control','private, no-store');
  return go;
 }
 response.headers.set('Cache-Control','private, no-store');
 return response;
}
// Pages and the API only. The artwork, icons and other files under /bear are served straight from the CDN: no sign-in check
// and no "never store" (that made the phone download Mama Bear again on every open).
export const config={matcher:['/api/:path*','/auth/:path*','/signin','/bear','/bear/((?!art/)(?!.*\\.(?:webp|png|jpg|jpeg|svg|ico|gif|webmanifest|mp3|woff2?)$).*)']};
