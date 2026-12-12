// Feature flags for controlled testing and rollback. All on unless set to "off" in the environment.
const on=(name:string)=>process.env[name]!=='off';
export const flags={
 priorityEngineV1:()=>on('BEAR_PRIORITY_ENGINE_V1'),
 priorityEngineV2:()=>on('BEAR_PRIORITY_ENGINE_V1')&&on('BEAR_PRIORITY_ENGINE_V2'),     // importance hierarchy, traffic lights, work roles
 strategicAttentionV1:()=>on('BEAR_PRIORITY_ENGINE_V1')&&on('BEAR_STRATEGIC_ATTENTION_V1'),
 mentalLoadOpportunityV1:()=>on('BEAR_MENTAL_LOAD_V1'),
 relationalPriorityV1:()=>on('BEAR_PRIORITY_ENGINE_V1')&&on('BEAR_RELATIONAL_V1'),
 ptmInterpretationV1:()=>on('BEAR_PRIORITY_ENGINE_V1')&&on('BEAR_RELATIONAL_V1')&&on('BEAR_PTM_V1'),
 // Load Bear 2.0. Coverage packs and the responsibility engine are on unless switched off; inbound
 // email is OFF unless explicitly switched on (and it also needs its provider configured).
 coveragePacks:()=>on('BEAR_COVERAGE_PACKS_ENABLED'),
 responsibilityEngine:()=>on('BEAR_COVERAGE_PACKS_ENABLED')&&on('BEAR_RESPONSIBILITY_ENGINE_ENABLED'),
 inboundEmail:()=>process.env.BEAR_INBOUND_EMAIL_ENABLED==='on',
 // Bear's first read of an email in the Outlook panel (ACT/ASK/WAIT/UPDATE/CLOSE/IGNORE). OFF unless switched on.
 decisions:()=>process.env.BEAR_DECISIONS_ENABLED==='on',
 // The execution layer (approvals, attempts, confirmation) feeding responsibility states. OFF unless switched on.
 executionLayer:()=>process.env.BEAR_EXECUTION_ENABLED==='on',
 // Outlook calendar (connect an account, add events with approval). OFF unless switched on; it also needs its settings.
 calendarIntegration:(env:Record<string,string|undefined>=process.env)=>env.BEAR_CALENDAR_ENABLED==='on',
 // Standing permission for the person's own calendar (lib/bear/engine/standing.ts reads the same switch). On unless switched off.
 standingPermission:(env:Record<string,string|undefined>=process.env)=>env.BEAR_STANDING_PERMISSION!=='off',
 // One-tap Undo after a drop. On unless BEAR_DROP_UNDO=off.
 dropUndo:(env:Record<string,string|undefined>=process.env)=>env.BEAR_DROP_UNDO!=='off',
 // Mental Load Relief: when she drops something Bear can get ready with rules alone (call notes, a draft, a checklist), it
 // does so straight away instead of waiting for "Give it to Bear". Nothing is sent. Off with BEAR_PREPARE_ON_DROP=off.
 prepareOnDrop:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PREPARE_ON_DROP!=='off',
 // Facts she drops ("Ava's shoe size is 3") are kept as things Bear remembers, not to-dos, and "what's …?" is answered
 // from them. On unless BEAR_FACTS=off.
 facts:(env:Record<string,string|undefined>=process.env)=>env.BEAR_FACTS!=='off',
 // Her rhythm read from her words ("bins go out every Tuesday") so the job repeats by itself. On unless BEAR_RHYTHM=off.
 rhythm:(env:Record<string,string|undefined>=process.env)=>env.BEAR_RHYTHM!=='off',
 // Bear's AI asked whether a job the rules don't recognise is a sign-up (lib/bear/rre/signup-ai.ts). Off with BEAR_SIGNUP_AI=off.
 signUpAI:(env:Record<string,string|undefined>=process.env)=>env.BEAR_SIGNUP_AI!=='off',
 // Bear's AI looks over a list of related jobs: which one next and why, and what usually comes next (lib/bear/lists/coach-ai.ts).
 // Off with BEAR_LIST_COACH_AI=off; the rules still keep track and suggest.
 listCoachAI:(env:Record<string,string|undefined>=process.env)=>env.BEAR_LIST_COACH_AI!=='off',
 // Cognitive Capacity Engine (lib/bear/capacity). The optional headspace questions and pairing are on unless BEAR_CAPACITY=off.
 // Everything past that is OFF unless switched on: the weekly work/time items, money estimates, research mode, calibrated
 // prediction (also needs an approved model in the registry) and employer reporting (also needs governance sign-off).
 capacity:(env:Record<string,string|undefined>=process.env)=>env.BEAR_CAPACITY!=='off',
 capacityWeeklyItems:(env:Record<string,string|undefined>=process.env)=>env.BEAR_CAPACITY!=='off'&&env.BEAR_CAPACITY_WEEKLY==='on',
 capacityEconomics:(env:Record<string,string|undefined>=process.env)=>env.BEAR_CAPACITY!=='off'&&env.BEAR_CAPACITY_ECONOMICS==='on',
 capacityResearch:(env:Record<string,string|undefined>=process.env)=>env.BEAR_CAPACITY!=='off'&&env.BEAR_CAPACITY_RESEARCH==='on',
 capacityCalibrated:(env:Record<string,string|undefined>=process.env)=>env.BEAR_CAPACITY_CALIBRATED==='on',
 employerReporting:(env:Record<string,string|undefined>=process.env)=>env.BEAR_EMPLOYER_REPORTING==='on',
 bearIdeasIntelligenceV2:()=>on('BEAR_IDEAS_V2'),                                        // one curated feed; recommendations live in Bear Ideas, not My Bear
};
