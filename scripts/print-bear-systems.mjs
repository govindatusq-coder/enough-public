// Writes docs/BEAR_SYSTEMS_CATALOGUE.md from the code (lib/bear/systems), so the readable catalogue can never drift from what
// Bear actually uses. Group defaults are shown once per group; each system lists its own fields.
//   node scripts/print-bear-systems.mjs
import {writeFileSync} from 'node:fs';
import {SYSTEMS} from '../lib/bear/systems/catalogue.ts';
import {GROUPS,NEVER,ALWAYS_QUIET} from '../lib/bear/systems/groups.ts';
import {CATEGORIES} from '../lib/bear/systems/types.ts';
const cat=k=>CATEGORIES.find(c=>c.key===k)?.label||k;const j=a=>a.length?a.join('; '):'—';
const L=['# Bear Systems catalogue (144)','','Generated from `lib/bear/systems` by `scripts/print-bear-systems.mjs`. Do not edit by hand.','',
 'A hidden intelligence layer: never shown as a catalogue, never created as lists in bulk. A system becomes visible only when she says yes to it.','',
 '**Never assumed, in any system:** '+NEVER.join('; ')+'.','','**Always quiet when:** '+ALWAYS_QUIET.join('; ')+'.',''];
for(const g of Object.values(GROUPS)){
 L.push(`## ${g.name}`,'',`*Group defaults (used where a system doesn’t set its own).* Domain: \`${g.domain}\`${g.pack?` · Coverage Pack: \`${g.pack}\``:''} · List contexts: ${j(g.contexts)}`,'',
  `- Minimum information: ${j(g.minimum)}`,`- Optional personalisation: ${j(g.personalise)}`,`- Triggers: ${Object.entries(g.triggers).map(([k,v])=>`${k}: ${v}`).join('; ')}`,
  `- Safe assumptions: ${j(g.safe)}`,`- Prohibited assumptions: ${j(g.prohibited)}`,`- Preparation window: ${g.prep}`,`- Proactive capabilities: ${j(g.can)}`,
  `- Example notifications: ${j(g.notify.map(n=>`“${n}”`))}`,`- Suppression: ${j(g.suppress)}`,`- Learns: ${j(g.learns)}`,'');
 for(const s of SYSTEMS.filter(x=>x.group===g.key)){
  L.push(`### ${s.id} ${s.name}`,'',`${s.purpose} *Removes:* ${s.removes}`,'',
   `- Type: ${s.kind} · Saying yes: ${s.use==='file'?'files the task into its list':s.use==='checklist'?'makes a checklist for this occasion and keeps the template':'keeps items and answers on the system'}${s.person?' · kept per person':''}${s.needs.length?` · only for: ${s.needs.join(', ')}`:''}`,
   `- Onboarding categories: ${s.cats.map(cat).join(', ')}`,`- Example inputs: ${j(s.examples.map(e=>`“${e}”`))}`,`- Matching phrases: ${s.words.map(w=>`\`${w}\``).join(' ')}`,
   `- Suggestion: “${s.offer}” · Button: “${s.build}” · Becomes: “${s.title}”`,`- Default template items: ${j(s.items)}`,
   `- Clarifying questions: ${j(s.ask.map(q=>`“${q.text}” (${q.kind}${q.options?`: ${q.options.join(', ')}`:''})`))}`,
   `- Connects to: ${s.connects.map(c=>`${c} ${SYSTEMS.find(x=>x.id===c).name}`).join(', ')}`,`- Reconciled with: domain \`${s.domain}\`${s.pack?`, Coverage Pack \`${s.pack}\``:''}; list contexts ${j(s.contexts)}`,'');
 }
}
writeFileSync('docs/BEAR_SYSTEMS_CATALOGUE.md',L.join('\n'));console.log('wrote docs/BEAR_SYSTEMS_CATALOGUE.md',L.length,'lines');
