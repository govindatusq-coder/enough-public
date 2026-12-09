
-- ===== 20261108120000_bear_inbound_email =====
-- Load Bear 2.0: Forward-to-Bear (inbound email). Additive and backward compatible: two new tables,
-- nothing existing is changed. Used only by the server with the service-role key; owners can read
-- their own route. Message keys are stored as hashes; no subject, sender or body is ever stored here.
--
-- Rollback (safe at any time; forwarding simply stops):
--   drop table if exists public.bear_inbound_messages;
--   drop table if exists public.bear_inbound_routes;

create table if not exists public.bear_inbound_routes (
 token text primary key check (token ~ '^[a-z2-7]{26}$'),
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 revoked_at timestamptz
);
create unique index if not exists bear_inbound_routes_one_live on public.bear_inbound_routes(user_id) where revoked_at is null;
alter table public.bear_inbound_routes enable row level security;
drop policy if exists own_route_read on public.bear_inbound_routes;
create policy own_route_read on public.bear_inbound_routes for select to authenticated using (user_id = auth.uid());
revoke all on public.bear_inbound_routes from anon;
grant select on public.bear_inbound_routes to authenticated;

create table if not exists public.bear_inbound_messages (
 user_id uuid not null references auth.users(id) on delete cascade,
 message_key text not null check (char_length(message_key) <= 128),
 status text not null check (status in ('processing','done','ignored')),
 created_at timestamptz not null default now(),
 primary key (user_id, message_key)
);
alter table public.bear_inbound_messages enable row level security;
revoke all on public.bear_inbound_messages from anon, authenticated;
-- Housekeeping: idempotency keys are only needed while a provider might retry (about a day).
create index if not exists bear_inbound_messages_created on public.bear_inbound_messages(created_at);

-- ===== 20261109120000_bear_responsibility_events =====
-- Responsibility Engine: append-only lifecycle event log. Additive; nothing existing changes.
-- Owners can read and insert their own events; nobody (except the service role) can update or delete,
-- so the history can't be rewritten from the app. Bodies hold minimal metadata, never notice text.
--
-- Rollback: drop table if exists public.bear_responsibility_events;
create table if not exists public.bear_responsibility_events (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 responsibility_id uuid not null,
 event_type text not null,
 at timestamptz not null,
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=16384),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists bear_responsibility_events_resp on public.bear_responsibility_events(user_id,responsibility_id,at);
alter table public.bear_responsibility_events enable row level security;
drop policy if exists own_events_read on public.bear_responsibility_events;
create policy own_events_read on public.bear_responsibility_events for select to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
drop policy if exists own_events_insert on public.bear_responsibility_events;
create policy own_events_insert on public.bear_responsibility_events for insert to authenticated
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert on public.bear_responsibility_events to authenticated;
revoke update,delete on public.bear_responsibility_events from authenticated;
revoke all on public.bear_responsibility_events from anon;

-- ===== 20261109130000_bear_enterprise =====
-- Enterprise API (v1): tenants, hashed API keys, tenant members and idempotency records. Additive.
-- Server-only (service role). No policies grant access to app users: RLS is on with no policies, so these
-- tables are invisible to authenticated and anonymous clients.
-- Rollback: drop table if exists public.bear_api_idempotency, public.bear_tenant_members, public.bear_tenant_keys, public.bear_tenants;
create table if not exists public.bear_tenants (
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(name) between 1 and 120),
 brand jsonb not null default '{}'::jsonb check (octet_length(brand::text)<=4096),
 features text[] not null default '{}',
 status text not null default 'active' check (status in ('active','suspended')),
 created_at timestamptz not null default now()
);
create table if not exists public.bear_tenant_keys (
 key_hash text primary key check (char_length(key_hash)=64),
 tenant_id uuid not null references public.bear_tenants(id) on delete cascade,
 label text,
 created_at timestamptz not null default now(),
 revoked_at timestamptz
);
create table if not exists public.bear_tenant_members (
 tenant_id uuid not null references public.bear_tenants(id) on delete cascade,
 external_id text not null check (char_length(external_id) between 1 and 128),
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'active' check (status in ('active','deprovisioned')),
 created_at timestamptz not null default now(),
 primary key (tenant_id, external_id),
 unique (user_id)
);
create table if not exists public.bear_api_idempotency (
 tenant_id uuid not null references public.bear_tenants(id) on delete cascade,
 key_hash text not null,
 status integer not null,
 body jsonb not null,
 created_at timestamptz not null default now(),
 primary key (tenant_id, key_hash)
);
alter table public.bear_tenants enable row level security;
alter table public.bear_tenant_keys enable row level security;
alter table public.bear_tenant_members enable row level security;
alter table public.bear_api_idempotency enable row level security;
revoke all on public.bear_tenants, public.bear_tenant_keys, public.bear_tenant_members, public.bear_api_idempotency from anon, authenticated;

-- ===== 20261110120000_bear_study_responses =====
-- Research study survey answers (opt-in). Additive. Owner-only, like every bear_* table. Answers are numbers
-- only (no free text). The researcher export runs with the service role and pseudonymises participants.
-- Rollback: drop table if exists public.bear_study_responses;
create table if not exists public.bear_study_responses (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 phase text not null check (phase in ('baseline','weekly','end')),
 instrument text not null check (instrument in ('tlx','sus','weekly','context')),
 week integer not null check (week between 0 and 6),
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=8192),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists bear_study_responses_user on public.bear_study_responses(user_id,phase,week);
alter table public.bear_study_responses enable row level security;
drop policy if exists own_rows on public.bear_study_responses;
create policy own_rows on public.bear_study_responses to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,delete on public.bear_study_responses to authenticated;
revoke update on public.bear_study_responses from authenticated;
revoke all on public.bear_study_responses from anon;

-- ===== 20261111120000_bear_connected_accounts =====
-- Connected accounts (Outlook calendar). Additive. One row per person per provider. The body holds the access and refresh
-- tokens ENCRYPTED (AES-256-GCM, key in an environment variable the database never sees), so a database leak alone
-- exposes no usable token. Owner-only; the owner can delete the row to disconnect.
-- Rollback: drop table if exists public.bear_connected_accounts;
create table if not exists public.bear_connected_accounts (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 provider text not null check (provider in ('microsoft')),
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=8192),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (user_id,provider)
);
alter table public.bear_connected_accounts enable row level security;
drop policy if exists own_rows on public.bear_connected_accounts;
create policy own_rows on public.bear_connected_accounts to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_connected_accounts to authenticated;
revoke all on public.bear_connected_accounts from anon;

-- ===== 20261112120000_bear_delete_my_data =====
-- Load Bear: let a signed-in person delete ALL of their own Load Bear data in one call. Additive: creates one function.
-- It runs as the function owner (so it can also remove the append-only event log, which people cannot delete row by row), but only
-- ever touches rows where user_id = the caller (auth.uid()). It skips any table that doesn't exist yet, so it works whichever
-- earlier migrations have been applied. Stored files are removed by the app (with the person's own session) before this runs.
-- Rollback: drop function if exists public.bear_delete_my_data();
create or replace function public.bear_delete_my_data() returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); t text;
begin
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'not allowed'; end if;
 foreach t in array array['responsibility_events','connected_accounts','study_responses','push_subscriptions','reminder_interactions','reminders','wins','completions','value_ledger',
   'behaviour_events','suggestions','recurring_expectations','bills','task_dependencies','tasks','projects','user_corrections','ai_inferences','extractions','source_documents','captures','people','areas',
   'inbound_messages','inbound_routes','profiles'] loop
  if to_regclass('public.bear_'||t) is not null then execute format('delete from public.%I where user_id=$1','bear_'||t) using uid; end if;
 end loop;
end $$;
revoke all on function public.bear_delete_my_data() from public,anon;
grant execute on function public.bear_delete_my_data() to authenticated;

-- ===== 20261112121000_bear_job_runs =====
-- Background job visibility and a run lock. One row per run of a scheduled job. The unique (job, run_key) means two runs started in the
-- same window cannot both proceed (the second sees the row and exits), and the table answers "did the reminder job run, and did it fail?".
-- Service role only: no policy and no grants for signed-in users. Holds counts only, never anything about a family.
-- Rollback: drop table if exists public.bear_job_runs;
create table if not exists public.bear_job_runs (
 job text not null,
 run_key text not null,
 started_at timestamptz not null default now(),
 finished_at timestamptz,
 status text not null default 'running' check (status in ('running','ok','failed','skipped')),
 delivered integer not null default 0,
 failed integer not null default 0,
 note text,
 primary key (job,run_key)
);
alter table public.bear_job_runs enable row level security;
revoke all on public.bear_job_runs from anon,authenticated;

-- ===== 20261129120000_bear_agent_runtime =====
-- Load Bear agent runtime (Load_Bear_Agent_Architecture). Additive and backward compatible: new tables only, nothing
-- existing changes. The app works before this is applied (the agent keeps its state on the task itself); once applied, these
-- tables index that state for watchers, evidence audit and the all-or-nothing approval of staged triage batches.
--
-- Rollback (safe at any time; the app falls back to the state kept on each task):
--   drop function if exists public.bear_commit_staged_batch(uuid,text,uuid[]);
--   drop trigger if exists bear_shares_private_guard on public.bear_shares; drop function if exists public.bear_private_share_guard();
--   drop table if exists public.bear_calendar_events, public.bear_intake_items, public.bear_mandates, public.bear_watches,
--     public.bear_evidence_records, public.bear_staged_actions, public.bear_goals, public.bear_workflow_contracts;

-- 1. The 20 canonical workflow contracts: one shared definition; tasks store only workflow_key + overrides.
create table if not exists public.bear_workflow_contracts (
 key text primary key check (key in ('S','P','K','R','O','Q','C','B','F','W','M','D','T','A','I','H','L','Y','X','V')),
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=16384),
 updated_at timestamptz not null default now()
);
alter table public.bear_workflow_contracts enable row level security;
drop policy if exists read_contracts on public.bear_workflow_contracts;
create policy read_contracts on public.bear_workflow_contracts for select to authenticated using (true);
grant select on public.bear_workflow_contracts to authenticated;
revoke all on public.bear_workflow_contracts from anon;
insert into public.bear_workflow_contracts(key,body)
 select e->>'key', e from jsonb_array_elements($wf$[{"key":"S","name":"Source or buy","identify":"Normalise item, quantity, brand and exclusions","verifyDependencies":"Check permitted shop, live availability, total cost and collection or delivery slot","autonomousPreparation":"Prepare a basket with alternatives labelled separately","authority":"Place only within a valid shopping mandate covering merchant, ceiling, substitutions and destination","successEvidence":"Checkout receipt proves ordered; fulfilment evidence proves supplied; recipient confirms location if needed","replan":"Price, lead time or substitution changes: reprice and recheck mandate; reserve no alternative automatically","failureExposure":"Wrong goods, duplicate spend, inaccessible delivery","requiredAdapter":"Merchant catalogue and basket; order-status feed","episodePrompt":"Do we already have it, and where must it end up?","simulation":"Compare actual SKU, total cost, live branch stock and delivery versus collection.","counterfactual":"Supplier misses cutoff → refresh nearby stock and permitted substitutes."},{"key":"P","name":"Plan physical work","identify":"Extract the job, place, due window and owner","verifyDependencies":"Identify materials, access and dependencies from the capture","autonomousPreparation":"Sequence work and prepare a checklist or handoff","authority":"Human or service performs and confirms each physical job","successEvidence":"Named performer confirms result or a trusted inspection records it; scheduling alone is insufficient","replan":"Access, weather or resources change: retain finished steps, replan outstanding ones","failureExposure":"Premature closure; unsafe assumption about physical condition","requiredAdapter":"Local checklist; optional consented handoff","episodePrompt":"Who can physically do this, with what access and materials?","simulation":"Sequence feasible jobs; prepare handoff; track a named performer.","counterfactual":"Access denied → reschedule only dependent work."},{"key":"K","name":"Assemble or move a kit","identify":"Extract required objects, quantities and destination","verifyDependencies":"Record known current locations, who has each item and departure cutoff","autonomousPreparation":"Group missing, packed and transfer-needed items; prepare transfer requests","authority":"Owner packs, transports or verifies the objects; message only under a sharing mandate","successEvidence":"Confirm each required item at its point of use by the needed time","replan":"Location or departure changes: reopen affected transfers and recompute last feasible action","failureExposure":"Item bought or packed at the wrong house; missing personal equipment","requiredAdapter":"Local inventory; authorised location updates","episodePrompt":"Where are all the pieces now and where must they be together?","simulation":"Build object-location-custodian records and work backwards from departure.","counterfactual":"Item at other home → start transfer while alternatives remain."},{"key":"R","name":"Maintain a reference list","identify":"Capture entries with qualifiers and exact source","verifyDependencies":"Resolve identity, scope and access; distinguish observed from inferred","autonomousPreparation":"Save, deduplicate and index the facts privately for retrieval","authority":"No external action follows from a reference entry alone","successEvidence":"Saved entries match source and intended audience; source date retained","replan":"Contradiction: preserve provenance and mark stale fact rather than overwriting silently","failureExposure":"False attribution or exposure of personal facts","requiredAdapter":"Local records store","episodePrompt":"Will I want this fact again, in whose words and in which context?","simulation":"Store faithfully with provenance and audience; saving may finish the episode.","counterfactual":"Conflicting fact → retain source history and flag uncertainty."},{"key":"O","name":"Explore options","identify":"Extract desired outcome and decision criteria","verifyDependencies":"Find candidate options using authorised sources or supplied material","autonomousPreparation":"Compare cost, fit, access, availability and decisive unknowns","authority":"User chooses; reserving, contacting or paying requires a distinct authorised step","successEvidence":"Shortlist is complete when criteria and unresolved facts are visible; choice remains open","replan":"Option expires or constraints change: rerank only feasible options","failureExposure":"Outdated options or implied suitability","requiredAdapter":"Search or supplied sources; comparison store","episodePrompt":"Which option actually fits our time, money and access constraints?","simulation":"Search direct sources; eliminate infeasible candidates; recommend one viable route plus fallback.","counterfactual":"Cheapest option fails closing-time constraint → rerank by feasibility."},{"key":"Q","name":"Prepare a discussion","identify":"Capture each question in the speaker’s words","verifyDependencies":"Bind to the intended person, event and any source notes","autonomousPreparation":"Build a private, retrievable agenda; flag unanswered questions","authority":"User or professional supplies judgements; send only with correct recipient scope","successEvidence":"Agenda available at the encounter; answers closed only on recorded response","replan":"Encounter moves: retain questions and update cue; reopened issue returns to agenda","failureExposure":"Mistaking a drafted question for advice or consent","requiredAdapter":"Local agenda; optional calendar link","episodePrompt":"What might I forget to ask when I finally reach this person?","simulation":"Prepare a private, encounter-specific agenda and retrieve at the chosen cue.","counterfactual":"Appointment moves → preserve questions and update the cue."},{"key":"C","name":"Correspond or call","identify":"Extract intended recipient, purpose and requested answer","verifyDependencies":"Verify channel, audience, facts and existing thread","autonomousPreparation":"Draft specific message or call notes and attach only authorised material","authority":"Send under a recipient/purpose mandate; calls require a supported channel; otherwise return prepared draft","successEvidence":"Sent receipt proves dispatch; explicit reply or outcome required if user needs resolution","replan":"Bounce, no reply or changed recipient: hold, retry safely or offer fallback before cutoff","failureExposure":"Misdelivery, unwanted disclosure, false claims of resolution","requiredAdapter":"Approved messaging channel; delivery/reply events","episodePrompt":"Who needs to know precisely what, and do I need an answer?","simulation":"Retrieve thread, draft or send under scope, then distinguish delivery from response.","counterfactual":"Message bounces → verify address; contact via authorised fallback only."},{"key":"B","name":"Book or change an arrangement","identify":"Extract slot, attendees, location and desired change","verifyDependencies":"Check live availability, hours, cost, access, travel and collisions","autonomousPreparation":"Prepare feasible slot and review cancellation consequences","authority":"Book or change only within mandate; preserve old booking until replacement strategy is agreed","successEvidence":"Provider reference, confirmed slot and calendar match; attendance separately observed","replan":"Slot lost or fee changed: refresh; ambiguous commit: reconcile before retry","failureExposure":"Double booking, lost deposit, disrupted care","requiredAdapter":"Availability, booking and calendar adapters","episodePrompt":"What else breaks if this slot moves, and what would I lose?","simulation":"Check availability, transport and dependencies; retain working arrangement until replacement is feasible.","counterfactual":"Slot disappears → refresh; uncertain commit → reconcile with provider."},{"key":"F","name":"Prepare a form or evidence bundle","identify":"Identify issuer, subject and exact request","verifyDependencies":"Match required fields and attachments to current source records; mark missing facts","autonomousPreparation":"Prefill verifiable fields, assemble evidence and show declarations separately","authority":"Submit only with valid authority and permitted channel; human signs or attests where required","successEvidence":"Receipt proves lodged; separately track acceptance, decision and required next action","replan":"Missing attachment, rejection or changed form: retain draft, request only unresolved input","failureExposure":"False declarations, wrong subject, sensitive records exposure","requiredAdapter":"Document vault; form or portal adapter","episodePrompt":"What exact evidence does this issuer need for this person?","simulation":"Research current issuer checklist; prefill supported fields and identify required attestation.","counterfactual":"Issuer requests revision → preserve prior receipt; reopen disputed fields."},{"key":"W","name":"Monitor an open loop","identify":"Identify what was promised, by whom and by when","verifyDependencies":"Bind to authoritative thread, receipt or case ID and its last observed state","autonomousPreparation":"Schedule a check at a useful time; summarise overdue or contradictory responses","authority":"Follow up within channel mandate; another party accepts, decides or delivers","successEvidence":"Expected outcome appears in authoritative evidence; elapsed time alone cannot close it","replan":"Timeout, rejection or revised ETA: keep open, record reason and next owner","failureExposure":"Silently abandoned case or mistaken acceptance","requiredAdapter":"Durable timer; status or reply adapter","episodePrompt":"What am I waiting for and when will waiting cost me my fallback?","simulation":"Attach watcher to thread or case reference; wake before useful alternative expires.","counterfactual":"No reply → follow up or pursue eligible backup before cutoff."},{"key":"M","name":"Reconcile amounts or obligations","identify":"Extract amount, payee, due date and reference","verifyDependencies":"Match to statement, invoice or agreement; flag missing or duplicate lines","autonomousPreparation":"Calculate balances and draft reconciliation from authorised records","authority":"Movement of money requires separate payee/amount mandate and supported rail; dispute/sign-off by authorised person","successEvidence":"Matched ledger and exception list; payment requires settled or confirmed receipt","replan":"Changed amount, duplicate debit or missing credit: suspend settlement and reconcile","failureExposure":"Financial loss, duplicate payment or disclosure","requiredAdapter":"Protected ledger; payment-status adapter if available","episodePrompt":"Which amounts are real, already accounted for or still disputed?","simulation":"Match statements and references; distinguish projected, pending and settled.","counterfactual":"Duplicate or conflicting charge → flag variance; retain original evidence."},{"key":"D","name":"Coordinate ownership or coverage","identify":"Extract responsibility, person and interval","verifyDependencies":"Check availability, authority to act and who owns follow-up","autonomousPreparation":"Prepare scoped request and record proposed coverage separately from acceptance","authority":"Contact only authorised recipients; named person must accept; performer confirms delivery","successEvidence":"Acceptance establishes ownership; outcome still requires evidence; uncovered intervals stay visible","replan":"Decline, changed roster or no answer: restore gap and seek agreed backup","failureExposure":"Uncovered dependent, inappropriate contact or assumed consent","requiredAdapter":"Roster/calendar and consented messaging","episodePrompt":"Who has agreed to do which part, and who still has to chase?","simulation":"Request scoped coverage, track intervals and transfer follow-up to accepted owner.","counterfactual":"Partial acceptance → keep uncovered interval open and seek backup."},{"key":"T","name":"Plan dates and routes","identify":"Capture anchors, sequence and time zones","verifyDependencies":"Check live timing, travel buffers, dependencies and calendar permissions","autonomousPreparation":"Produce a feasible run sheet and flag collisions or missing times","authority":"Write scoped calendar updates if permitted; external commitments use booking workflow","successEvidence":"Feasible schedule saved; actual attendance or arrival remains separate","replan":"Delay or venue move: invalidate downstream legs and recompute buffers","failureExposure":"Missed cutoff or impossible travel chain","requiredAdapter":"Calendar; map or timetable source","episodePrompt":"Can everyone actually get there in time, including travel and handoffs?","simulation":"Check direct schedules, authorised calendar and realistic transition times.","counterfactual":"Venue moves → recompute affected legs; retain valid commitments."},{"key":"A","name":"Create or revise an artefact","identify":"Extract requested deliverable, audience and source material","verifyDependencies":"Check available assets, version, scope and permissions","autonomousPreparation":"Draft, edit or assemble output; check against brief and keep a reviewable version","authority":"Publishing, external distribution or consequential sign-off requires scoped approval","successEvidence":"Versioned artefact passes requested checks; publish receipt required only for release","replan":"Changed brief or concurrent edit: retain version history and rebase the draft","failureExposure":"Confidentiality, authorship, copyright or stale publication","requiredAdapter":"Authorised document editor or local file generator","episodePrompt":"Who needs this output and what evidence makes it ready?","simulation":"Draft against the brief; version, check facts and separate private draft from release.","counterfactual":"New brief arrives → update affected section and review before release."},{"key":"I","name":"Inspect or verify a real-world state","identify":"Extract observation needed, object, place and time","verifyDependencies":"Retrieve prior facts, identify evidence gap and acceptable observer","autonomousPreparation":"Prepare inspection prompt; reconcile dated reports or photos provided","authority":"A qualified or physically present person verifies condition when necessary","successEvidence":"Dated observation linked to the right object or setting; unresolved exceptions remain open","replan":"Conflicting reports or stale inspection: mark uncertain and request fresh evidence","failureExposure":"False assurance from inferred or outdated condition","requiredAdapter":"Evidence store; optional user-submitted observation","episodePrompt":"What would convince me that the physical condition is actually resolved?","simulation":"Request a dated observation from the right observer and reconcile evidence.","counterfactual":"Old photo or conflicting reports → keep status unknown pending fresh evidence."},{"key":"H","name":"Change a digital service","identify":"Identify exact service, account, setting and desired end state","verifyDependencies":"Read current state, dependencies, reversibility and data impact","autonomousPreparation":"Prepare minimal change and show consequences","authority":"Mutate only via scoped adapter/mandate; destructive or access changes require explicit authority","successEvidence":"Read back target state and log provider reference; retain rollback where available","replan":"Expired access or uncertain write: reconcile first, then retry or escalate","failureExposure":"Loss of access, lost data or unintended persistent change","requiredAdapter":"Service read/write API; audit log","episodePrompt":"Which service and people could be affected if this changes?","simulation":"Read current state, prepare minimal change, commit within scope and read back.","counterfactual":"Concurrent changes → re-read before writing; stop on changed authority."},{"key":"L","name":"Plan meals or activities","identify":"Capture preferences, participants, dates and resources","verifyDependencies":"Check stated constraints, availability and relevant source information","autonomousPreparation":"Produce a usable menu, routine or activity plan; preserve alternatives","authority":"User or helper carries out activities; no inferred dietary or clinical assurance","successEvidence":"Plan available for its occasion; actual preparation or participation separately confirmed","replan":"Participant, stock, energy or schedule changes: revise affected entries only","failureExposure":"Unsuitable assumption or plan that exceeds available time/resources","requiredAdapter":"Local planner; optional authorised reference search","episodePrompt":"What can we actually make or do with today's time and resources?","simulation":"Prepare a feasible plan respecting stated preferences and existing supplies.","counterfactual":"Roster or participant changes → revise affected meal or activity only."},{"key":"Y","name":"Settle a bill","identify":"Extract payee, amount, due date, reference and requested payment action","verifyDependencies":"Reconcile against bill, outstanding balance, direct debit and prior payments","autonomousPreparation":"Prepare one payment instruction with verified destination and amount","authority":"Execute only with valid payee/amount authority and supported financial rail; verify status before retry","successEvidence":"Settlement evidence matched to the bill; a draft, reminder or payment schedule is not settlement","replan":"Changed bank details, balance or ambiguous write: freeze payment and reconcile independently","failureExposure":"Misdirected or duplicate payment; financial loss","requiredAdapter":"Protected billing and payment adapters","episodePrompt":"Is this bill actually unpaid, and are these payment details verified?","simulation":"Match bill and prior payments; validate payee, amount and mandate; reconcile settlement.","counterfactual":"Timeout after debit → lookup original reference; avoid a second payment."},{"key":"X","name":"Cancel, return or exchange","identify":"Identify original transaction, booking, account or item and desired reversal","verifyDependencies":"Check cutoff, refund terms, fees, downstream effects and whether a replacement is needed","autonomousPreparation":"Draft cancellation/return, compute consequences and retain original references","authority":"Commit only within cancellation mandate. User or carrier physically returns goods where required","successEvidence":"Provider acknowledgement plus refund/exchange evidence where promised; physical lodgement alone is intermediate","replan":"Fee changes, denied return or receipt missing: retain claim and escalate before deadline","failureExposure":"Loss of service, forfeited fees, unrecovered refund","requiredAdapter":"Provider manage-order/booking adapter; refund or carrier feed","episodePrompt":"Can we still reverse this and what will it cost or disrupt?","simulation":"Research actual return terms and deadlines; prepare reversal; track acceptance and refund.","counterfactual":"Label issued without lodgement → arrange physical handoff while window remains."},{"key":"V","name":"File or retrieve digital material","identify":"Resolve exact record, version, authorised repository and purpose","verifyDependencies":"Read permitted source; validate subject, file integrity, duplicates and audience","autonomousPreparation":"Index, export or file within approved storage; retain source pointer and version","authority":"Sharing, deleting originals or changing access requires separate scope; physical originals remain with their custodian","successEvidence":"Destination readback matches source and access policy. A scan alone is not a certified original","replan":"Conflicting version, missing access or failed upload: retain local draft and reconcile before retry","failureExposure":"Private data exposure or loss of authoritative record","requiredAdapter":"Document store with access controls and integrity checks","episodePrompt":"Which version belongs where, and who may see it?","simulation":"Match identity and access, transfer authorised material, then verify destination readback.","counterfactual":"Failed transfer → keep source intact and reconcile destination first."}]$wf$::jsonb) e
 on conflict (key) do update set body=excluded.body, updated_at=now();

-- 2. Goals: one per responsibility (id = the task's id), the DAG of linked sub-workflows in the body.
create table if not exists public.bear_goals (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 task_id uuid not null,
 workflow_key text references public.bear_workflow_contracts(key),
 route_key text,
 status text not null check (status in ('open','verified','reported','awaiting','closed')),
 risk_tier text check (risk_tier in ('Lower','Moderate','Heightened')),
 audience text not null default 'private' check (audience in ('private','household','external')),
 next_escalation timestamptz,
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=262144),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.bear_goals enable row level security;
drop policy if exists own_rows on public.bear_goals;
create policy own_rows on public.bear_goals to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_goals to authenticated;
revoke all on public.bear_goals from anon;
create index if not exists bear_goals_escalation on public.bear_goals(user_id,status,next_escalation);

-- 3. Staged actions: what triage read, with the critic's conflict flags, waiting for one Approve.
create table if not exists public.bear_staged_actions (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 batch_id uuid not null,
 task_id uuid,
 status text not null check (status in ('staged','committed','dropped')),
 idempotency_key text not null check (char_length(idempotency_key)<=128),
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=32768),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (user_id,idempotency_key)
);
alter table public.bear_staged_actions enable row level security;
drop policy if exists own_rows on public.bear_staged_actions;
create policy own_rows on public.bear_staged_actions to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_staged_actions to authenticated;
revoke all on public.bear_staged_actions from anon;
create index if not exists bear_staged_batch on public.bear_staged_actions(user_id,batch_id,status);

-- 4. Evidence records: append-only. Owners read and add; nobody (but the service role) rewrites what happened.
create table if not exists public.bear_evidence_records (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 goal_id uuid not null,
 node_id text not null,
 kind text not null check (kind in ('internal_record','receipt','calendar_readback','recipient_acceptance','observer_confirmation','provider_confirmation','user_report','link_opened','message_sent','checkout_launched')),
 subject text not null,
 simulated boolean not null default false,
 at timestamptz not null,
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=8192),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.bear_evidence_records add column if not exists updated_at timestamptz not null default now();
alter table public.bear_evidence_records enable row level security;
drop policy if exists own_read on public.bear_evidence_records;drop policy if exists own_insert on public.bear_evidence_records;drop policy if exists own_erase on public.bear_evidence_records;
create policy own_read on public.bear_evidence_records for select to authenticated using ((select auth.uid())=user_id);
create policy own_insert on public.bear_evidence_records for insert to authenticated
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
-- Deleting is allowed only so "Delete my data" can remove everything; nothing can be edited after the fact.
create policy own_erase on public.bear_evidence_records for delete to authenticated using ((select auth.uid())=user_id);
grant select,insert,delete on public.bear_evidence_records to authenticated;
revoke all on public.bear_evidence_records from anon;
create index if not exists bear_evidence_goal on public.bear_evidence_records(user_id,goal_id);

-- 5. Watches: durable "check at" times. The daily job finds due ones across people by next_check_at.
create table if not exists public.bear_watches (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 task_id uuid not null,
 kind text not null,
 status text not null check (status in ('active','done','escalated','expired')),
 next_check_at timestamptz not null,
 latest_safe_escalation timestamptz,
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=8192),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.bear_watches enable row level security;
drop policy if exists own_rows on public.bear_watches;
create policy own_rows on public.bear_watches to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_watches to authenticated;
revoke all on public.bear_watches from anon;
create index if not exists bear_watches_due on public.bear_watches(status,next_check_at);

-- 6. Mandates: standing permissions. Only ever from the person herself (source = 'user'); text in a notice is never one.
create table if not exists public.bear_mandates (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 workflow_key text not null references public.bear_workflow_contracts(key),
 source text not null check (source='user'),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=8192),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.bear_mandates enable row level security;
drop policy if exists own_rows on public.bear_mandates;
create policy own_rows on public.bear_mandates to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_mandates to authenticated;
revoke all on public.bear_mandates from anon;

-- 7. Intake items: every capture source (voice, PDF, photo, forwarded email, text) before extraction.
create table if not exists public.bear_intake_items (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 source text not null check (source in ('voice','pdf','photo','forwarded_email','text')),
 status text not null check (status in ('received','extracting','staged','done','failed')),
 capture_id uuid,
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=16384),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.bear_intake_items enable row level security;
drop policy if exists own_rows on public.bear_intake_items;
create policy own_rows on public.bear_intake_items to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intake_items to authenticated;
revoke all on public.bear_intake_items from anon;

-- 8. Calendar events Bear read back from a provider (proof a single occurrence changed; never a whole series by default).
create table if not exists public.bear_calendar_events (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 provider text not null,
 external_id text not null,
 occurrence_date date,
 series_id text,
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=16384),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (user_id,provider,external_id)
);
alter table public.bear_calendar_events enable row level security;
drop policy if exists own_rows on public.bear_calendar_events;
create policy own_rows on public.bear_calendar_events to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_calendar_events to authenticated;
revoke all on public.bear_calendar_events from anon;

-- 9. Tier 0 privacy in the database too: a share that points at a private responsibility (a GP agenda) is refused unless the
-- person promoted it herself. The app's mandate guard checks first; this is the backstop.
create or replace function public.bear_private_share_guard() returns trigger language plpgsql security definer set search_path=public as $$
declare aud text;
begin
 if new.body ? 'taskId' then
  select t.body #>> '{agent,facts,audience,value}' into aud from public.bear_tasks t where t.id=(new.body->>'taskId')::uuid and t.user_id=new.sender_id;
  if aud='private' and coalesce(new.body->>'promoted','false')<>'true' then
   raise exception 'private responsibility: share only what the owner chose' using errcode='42501';
  end if;
 end if;
 return new;
end $$;
do $$ begin
 if to_regclass('public.bear_shares') is not null then
  drop trigger if exists bear_shares_private_guard on public.bear_shares;
  create trigger bear_shares_private_guard before insert or update on public.bear_shares for each row execute function public.bear_private_share_guard();
 end if;
end $$;

-- 10. Approve a staged batch atomically: every staged action committed, the ones she removed dropped (with their tasks),
-- in one transaction. Idempotent: the same key twice returns the first result and changes nothing.
create or replace function public.bear_commit_staged_batch(p_batch uuid, p_key text, p_drop uuid[] default '{}') returns jsonb
language plpgsql security invoker set search_path=public as $$
declare uid uuid:=(select auth.uid()); n_commit int; n_drop int;
begin
 if uid is null then raise exception 'not signed in' using errcode='42501'; end if;
 if exists (select 1 from public.bear_staged_actions where user_id=uid and batch_id=p_batch and status<>'staged' and body->>'commitKey'=p_key) then
  return jsonb_build_object('already',true);
 end if;
 update public.bear_staged_actions set status='dropped', updated_at=now(), body=body||jsonb_build_object('commitKey',p_key)
  where user_id=uid and batch_id=p_batch and status='staged' and id=any(p_drop);
 get diagnostics n_drop=row_count;
 update public.bear_tasks t set status='dropped', updated_at=now(), body=t.body||jsonb_build_object('status','dropped')
  from public.bear_staged_actions s where s.user_id=uid and s.batch_id=p_batch and s.id=any(p_drop) and t.id=s.task_id and t.user_id=uid;
 update public.bear_staged_actions set status='committed', updated_at=now(), body=body||jsonb_build_object('commitKey',p_key)
  where user_id=uid and batch_id=p_batch and status='staged';
 get diagnostics n_commit=row_count;
 return jsonb_build_object('already',false,'committed',n_commit,'dropped',n_drop);
end $$;
grant execute on function public.bear_commit_staged_batch(uuid,text,uuid[]) to authenticated;

-- 11. "Delete my data" now covers the agent tables too (same function as migration 20261112120000, with them added).
create or replace function public.bear_delete_my_data() returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); t text;
begin
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'not allowed'; end if;
 foreach t in array array['evidence_records','staged_actions','watches','goals','mandates','intake_items','calendar_events','responsibility_events','connected_accounts','study_responses','push_subscriptions','reminder_interactions','reminders','wins','completions','value_ledger',
   'behaviour_events','suggestions','recurring_expectations','bills','task_dependencies','tasks','projects','user_corrections','ai_inferences','extractions','source_documents','captures','people','areas',
   'inbound_messages','inbound_routes','profiles'] loop
  if to_regclass('public.bear_'||t) is not null then execute format('delete from public.%I where user_id=$1','bear_'||t) using uid; end if;
 end loop;
end $$;
revoke all on function public.bear_delete_my_data() from public,anon;
grant execute on function public.bear_delete_my_data() to authenticated;

-- ===== 20261209120000_bear_google_calendar =====
-- Proactive Help: Google Calendar (read only) can be connected as well as Outlook. Additive: the provider list grows from
-- ('microsoft') to ('microsoft','google'); nothing existing changes. Tokens stay encrypted in the body, as for Outlook.
--
-- Rollback (Google connections must be removed first):
--   delete from public.bear_connected_accounts where provider='google';
--   alter table public.bear_connected_accounts drop constraint if exists bear_connected_accounts_provider_check;
--   alter table public.bear_connected_accounts add constraint bear_connected_accounts_provider_check check (provider in ('microsoft'));
alter table public.bear_connected_accounts drop constraint if exists bear_connected_accounts_provider_check;
alter table public.bear_connected_accounts add constraint bear_connected_accounts_provider_check check (provider in ('microsoft','google'));
