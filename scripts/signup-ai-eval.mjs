// How well Bear recognises sign-ups end to end: its rules first, then its AI for what the rules miss (lib/bear/rre/signup-ai.ts).
// Each note below is labelled sign-up or not. Uses the real AI, so it needs ANTHROPIC_API_KEY and costs a little (about 60 short,
// medium-effort calls on Claude Haiku 5.5: well under 5 cents).
//   node scripts/signup-ai-eval.mjs          the real AI (BEAR_SIGNUP_MODEL, default claude-haiku-5-5)
//   node scripts/signup-ai-eval.mjs --dry    no AI: which notes the rules decide and which would be asked about
import {register} from 'node:module';
// lib/bear/ai/anthropic.ts imports Next's "server-only" marker, which only exists inside a Next build.
register('data:text/javascript,export async function resolve(s,c,n){return s==="server-only"?{url:"data:text/javascript,",shortCircuit:true}:n(s,c);}');
const {isSignUp}=await import('../lib/bear/rre/signup.ts');
const {worthAsking,SIGNUP_AI_PROMPT,SIGNUP_AI_SCHEMA,SIGNUP_AI_MODEL}=await import('../lib/bear/rre/signup-ai.ts');

// [note, is it a sign-up?]
const CASES=[
 // Sign-ups the rules don't recognise.
 ['Ava wants to try kendo',true],['Ava wants kendo',true],['Ruby keeps asking about horse riding',true],['Something active for Max on Saturdays',true],
 ['Kendo for the twins?',true],['I should finally do pilates',true],['Time Leo started piano',true],['Max reckons he’d like rugby',true],
 ['Find something for Ruby after school on Wednesdays',true],['Ava mentioned fencing, look into it',true],['the kids need a swim school for summer',true],
 ['Leo is old enough for Joeys now',true],['what about capoeira for Max',true],['Mia’s friend does circus, Mia keen',true],
 ['sort out a holiday program for the kids in January',true],['get Ruby back to dancing next term',true],['Max to start little athletics',true],
 ['speech and drama for Ava?',true],['enquire re Saturday morning tennis for both girls',true],['Jack would love to do surf club this summer',true],
 // Also sign-ups, already caught by the rules.
 ['Get Ava into netball',true],['Look into violin lessons for Ruby',true],['Karate for Max',true],['Sign the kids up for swimming',true],
 // Not sign-ups.
 ['Pay kendo fees',false],['Buy netball shoes for Ava',false],['Ava has netball on Saturday',false],['Take Max to footy training',false],
 ['Ava wants a new kendo bag',false],['Wash Ruby’s dance costume',false],['Book the dentist for Ava',false],['Enrol Max at the new school',false],
 ['Ruby’s ballet concert Friday',false],['Max’s footy photos order form',false],['Email the swim coach about Tuesday',false],
 ['Get Ava a birthday present',false],['Ava wants to go to Mia’s party',false],['Max keeps losing his hat',false],['Ruby needs a haircut',false],
 ['Find a babysitter for Friday',false],['Ava’s netball team needs a lift roster',false],['Bake for the footy club fundraiser',false],
 ['Max wants pizza for dinner',false],['Buy milk',false],['Clean the gutters',false],['I should drink more water',false],
 ['Ask Ava’s teacher about reading',false],['Kids’ school reports due',false],['Look into health insurance for the kids',false],
 ['Ava has a cough, keep an eye on it',false],['Return Max’s library books',false],['Ruby asked for a puppy again',false],
];
const task=t=>({title:t,status:'open',sorted:{originalInput:t}});
const dry=process.argv.includes('--dry');
let provider=null;
if(!dry){
 if(!process.env.ANTHROPIC_API_KEY){console.error('Set ANTHROPIC_API_KEY (or run with --dry).');process.exit(1);}
 const {AnthropicProvider}=await import('../lib/bear/ai/anthropic.ts');
 provider=new AnthropicProvider(process.env.ANTHROPIC_API_KEY,process.env.BEAR_MODEL||'claude-opus-5-5');
}
async function judge([text,want]){
 if(isSignUp(text,text))return {text,want,got:true,by:'rules'};
 if(!worthAsking(task(text)))return {text,want,got:false,by:'not asked'};
 if(dry)return {text,want,got:null,by:'would ask AI'};
 try{const r=await provider.extract({schema:SIGNUP_AI_SCHEMA,system:SIGNUP_AI_PROMPT,text,images:[],documents:[],maxOutputTokens:4000,effort:'medium',timeoutMs:30000,maxRetries:1,model:SIGNUP_AI_MODEL()});
  return {text,want,got:r.output.isSignUp,by:'AI',activity:r.output.activity,usage:r.raw?.usage};}
 catch(e){return {text,want,got:null,by:`AI failed (${e.kind||e.message})`};}
}
const rows=[];for(let i=0;i<CASES.length;i+=4)rows.push(...await Promise.all(CASES.slice(i,i+4).map(judge)));
const decided=rows.filter(r=>r.got!==null);const right=decided.filter(r=>r.got===r.want);
for(const r of rows)console.log(`${r.got===null?'  ?':r.got===r.want?' ok':'BAD'}  ${r.want?'sign-up ':'not one  '} ${r.by.padEnd(13)} ${r.text}${r.activity?`  -> ${r.activity}`:''}`);
const missed=rows.filter(r=>r.want&&r.got===false),wrong=rows.filter(r=>!r.want&&r.got===true);
const tokens=rows.reduce((a,r)=>({i:a.i+(r.usage?.input_tokens||0),o:a.o+(r.usage?.output_tokens||0)}),{i:0,o:0});
console.log(`\n${right.length}/${decided.length} right; ${missed.length} sign-ups missed, ${wrong.length} wrongly called sign-ups; ${rows.filter(r=>r.by==='AI'||r.by==='would ask AI').length} sent to the AI, ${rows.filter(r=>r.by==='not asked').length} not asked, ${rows.filter(r=>r.by==='rules').length} by the rules.`);
if(!dry)console.log(`Tokens: ${tokens.i} in, ${tokens.o} out (about US$${((tokens.i*0.1+tokens.o*0.5)/1e6).toFixed(3)} at Haiku 5.5 prices).`);
process.exit(missed.length||wrong.length?1:0);
