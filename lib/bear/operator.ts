// Who runs Load Bear, as shown on the privacy policy and terms. Set in Vercel (Settings → Environment Variables):
//   NEXT_PUBLIC_BEAR_OPERATOR  the legal name of the person or business that runs Load Bear
//   NEXT_PUBLIC_BEAR_ABN       its ABN, if it has one
//   NEXT_PUBLIC_BEAR_PLACE     the state, e.g. "Queensland, Australia"
//   NEXT_PUBLIC_BEAR_SUPPORT_EMAIL  where people write about their information
//   NEXT_PUBLIC_BEAR_SUPPORT_URL    the support page (the App Store listing's support URL); used when no email is set
// Nothing is invented when one isn't set: the pages just leave that detail out.
export const POLICY_DATE='19 December 2026';
export function operator(env:Record<string,string|undefined>=process.env){
 const t=(v:string|undefined)=>v?.trim()||null;
 return {name:t(env.NEXT_PUBLIC_BEAR_OPERATOR)||'the Load Bear team',abn:t(env.NEXT_PUBLIC_BEAR_ABN),place:t(env.NEXT_PUBLIC_BEAR_PLACE),email:t(env.NEXT_PUBLIC_BEAR_SUPPORT_EMAIL),supportUrl:t(env.NEXT_PUBLIC_BEAR_SUPPORT_URL)||'https://getloadbear.app',policyDate:POLICY_DATE};
}
