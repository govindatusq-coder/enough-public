import type {Metadata,Viewport} from 'next';
import localFont from 'next/font/local';
import './bear.css';
import {BearRuntime} from '@/components/bear/runtime';
import {Reveal} from '@/components/bear/reveal';
import {ArtPreload} from '@/components/bear/art';

// Archivo Black, Inter and Caveat (Latin), kept in the app rather than fetched from Google Fonts at build time, so a build
// never fails because Google answered oddly.
const display=localFont({src:[{path:'./fonts/archivo-black-latin-400.woff2',weight:'400',style:'normal'}],display:'swap',variable:'--font-archivo'});
const ui=localFont({src:[{path:'./fonts/inter-latin-variable.woff2',weight:'100 900',style:'normal'}],display:'swap',variable:'--font-inter'});
const hand=localFont({src:[{path:'./fonts/caveat-latin-variable.woff2',weight:'400 700',style:'normal'}],display:'swap',variable:'--font-caveat'});

export const metadata:Metadata={
 title:'Load Bear — Your mental load is ours to bear.',
 description:'A second brain for everything you carry. Give a bill to Bear, verify it, forget about it, and get one useful reminder at a good time.',
 manifest:'/bear/manifest.webmanifest',
 appleWebApp:{capable:true,statusBarStyle:'default',title:'Load Bear'},
 // ?v= busts the browser's stubborn cached tab icon whenever the artwork changes.
 icons:{icon:[{url:'/bear/favicon.ico?v=6',sizes:'48x48'},{url:'/bear/load-bear-icon-32.png?v=6',type:'image/png',sizes:'32x32'},{url:'/bear/load-bear-icon-192.png?v=6',type:'image/png',sizes:'192x192'}],shortcut:'/bear/favicon.ico?v=6',apple:[{url:'/bear/load-bear-icon-180.png?v=6',sizes:'180x180'}]},
};
export const viewport:Viewport={themeColor:'#FFF7E8',viewportFit:'cover',width:'device-width',initialScale:1,maximumScale:1};

export default function BearLayout({children}:{children:React.ReactNode}){
 return <div id="bear-root" className={`bear ${display.variable} ${ui.variable} ${hand.variable}`}><div className="bear-bg" aria-hidden="true"/><ArtPreload/>{children}<BearRuntime/><Reveal/></div>;
}
