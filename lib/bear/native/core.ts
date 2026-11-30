// The part of Load Bear that runs inside the iPhone app itself (JavaScriptCore), with no web page and no network: the share
// sheet preview, and the per-visit prompt decisions. Bundled to native-loadbear/Shared/bear-core.js by scripts/build-native-core.mjs.
// Every function takes and returns JSON strings, so the Swift side never depends on JavaScript object shapes.
import {sharePreview,type PreviewInput} from './preview.ts';
import {emptyVisitState,onAction,onEnter,onExit,reconcile,type VisitState} from '../places/visit.ts';
import {regionsToWatch} from '../places/regions.ts';
import type {PlaceDigest} from '../places/digest.ts';

const j=(s:string)=>JSON.parse(s);const out=(v:unknown)=>JSON.stringify(v);
const stateOf=(s:string|null|undefined):VisitState=>{try{const v=s?j(s):null;return v&&v.v===1?v:emptyVisitState();}catch{return emptyVisitState();}};

export const BearCore={
 version:'1',
 preview:(input:string)=>out(sharePreview(j(input) as PreviewInput)),
 enter:(state:string,digest:string,placeId:string,at:string,ctx:string)=>out(onEnter(stateOf(state),j(digest) as PlaceDigest,placeId,at,ctx?j(ctx):{})),
 exit:(state:string,placeId:string,at:string)=>out(onExit(stateOf(state),placeId,at)),
 action:(state:string,a:string)=>out(onAction(stateOf(state),j(a))),
 reconcile:(state:string,digest:string,now:string)=>out(reconcile(stateOf(state),j(digest) as PlaceDigest,new Date(now))),
 regions:(digest:string,here:string)=>out(regionsToWatch(j(digest) as PlaceDigest,here?j(here):null)),
};
(globalThis as unknown as {BearCore:typeof BearCore}).BearCore=BearCore;
