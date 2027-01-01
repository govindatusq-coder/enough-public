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
 // Bear Brain → Contacts (lib/bear/contacts): the household directory and her own numbers. On unless BEAR_CONTACTS=off.
 contacts:(env:Record<string,string|undefined>=process.env)=>env.BEAR_CONTACTS!=='off',
 // Bear Rhythm (lib/bear/rhythm): the 144-responsibility library, recurrence from her history and the one quiet question at
 // Drop Bear. On unless BEAR_RHYTHM_ENGINE=off (then Drop Bear falls back to the earlier word rules).
 rhythmEngine:(env:Record<string,string|undefined>=process.env)=>env.BEAR_RHYTHM_ENGINE!=='off',
 // Routines Bear notices from what she does on the same occasions. On unless BEAR_RHYTHM_ROUTINES=off.
 rhythmRoutines:(env:Record<string,string|undefined>=process.env)=>env.BEAR_RHYTHM_ENGINE!=='off'&&env.BEAR_RHYTHM_ROUTINES!=='off',
 // Ideas for taking a job off her mind for good (deliveries, direct debits, handing it over). OFF unless BEAR_RHYTHM_LEVERAGE=on.
 rhythmLeverage:(env:Record<string,string|undefined>=process.env)=>env.BEAR_RHYTHM_LEVERAGE==='on',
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
 // Purchase Intelligence (lib/bear/purchase, docs/purchase-intelligence). Phase 1 is silent: detection, decomposition and
 // resource inference read her own tasks after they are saved and show nothing. BEAR_PURCHASE_INTELLIGENCE=off stops all of it.
 // Everything that would show, research, share, earn or spend is OFF unless switched on, and live execution also needs
 // BEAR_PURCHASE_EXTERNAL_KILL not to be "on" (the emergency stop for anything external).
 // Unified intelligence (lib/bear/intel, docs/intel). Shadow only: Bear reads each saved task through the shared engine and
 // keeps the reading on the task. Nothing is shown, sent or changed because of it. BEAR_INTEL=off stops even the reading.
 intelShadow:(env:Record<string,string|undefined>=process.env)=>env.BEAR_INTEL!=='off',
 purchaseIntelligence:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off',
 purchaseDetection:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_DETECTION!=='off',
 purchaseDecomposition:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_DECOMPOSITION!=='off',
 purchaseResourceInference:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_RESOURCE_INFERENCE!=='off',
 purchaseCombination:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_COMBINATION!=='off',
 purchaseResearch:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_RESEARCH==='on',
 purchaseLightenLoadCards:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_CARDS==='on',
 purchaseForecasting:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_FORECASTING==='on',
 purchaseLocationContext:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_LOCATION==='on',
 purchaseSupplierHandoff:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_HANDOFF==='on'&&env.BEAR_PURCHASE_EXTERNAL_KILL!=='on',
 purchaseFulfilmentTracking:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_FULFILMENT==='on',
 purchaseCommercialAttribution:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_COMMERCIAL==='on',
 purchaseCollectiveDemand:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_COLLECTIVE==='on',
 purchaseCommunityPortal:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_COLLECTIVE==='on'&&env.BEAR_PURCHASE_COMMUNITY_PORTAL==='on',
 purchaseLiveExecution:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_LIVE_EXECUTION==='on'&&env.BEAR_PURCHASE_EXTERNAL_KILL!=='on',
 purchaseStandingAuthorisation:(env:Record<string,string|undefined>=process.env)=>env.BEAR_PURCHASE_INTELLIGENCE!=='off'&&env.BEAR_PURCHASE_LIVE_EXECUTION==='on'&&env.BEAR_PURCHASE_STANDING_AUTH==='on'&&env.BEAR_PURCHASE_EXTERNAL_KILL!=='on',
 // Bear's agent working on its own: picking up responsibilities from what she drops or says (rescheduling, chasing replies,
 // kits), and the background watchers that follow them up. OFF unless BEAR_AGENT_AUTO=on: Bear does that work only when she
 // asks for it on a job (Give it to Bear, Help me with this). Drop Bear still saves, sorts and remembers everything.
 agentAuto:(env:Record<string,string|undefined>=process.env)=>env.BEAR_AGENT_AUTO==='on',
 bearIdeasIntelligenceV2:()=>on('BEAR_IDEAS_V2'),                                        // one curated feed; recommendations live in Bear Ideas, not My Bear
};
