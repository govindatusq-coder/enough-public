-- Load Bear unified intelligence (lib/bear/intel). Additive and backward compatible: new tables, one new function, and
-- bear_delete_my_data() extended to cover the new tables. Nothing existing changes shape. The app does not depend on this
-- yet: in shadow mode the engine keeps its reading on each task (bear_tasks.body.intel). Apply only after review.
--
-- Reused rather than duplicated: responsibilities = bear_tasks; dependencies = bear_task_dependencies; goals/DAG =
-- bear_goals; standing mandates = bear_mandates; evidence = bear_evidence_records; audit = bear_responsibility_events;
-- notifications = bear_reminders and push.
--
-- Public knowledge (sources, claims, organisations, catalogue, policies, workflows) is readable by signed-in people and
-- written only by the service role. Household data is owner-only (row-level security on user_id). Evaluation data is
-- service-role only. Tested against PGlite with stub auth (scripts/intel/migration-check.mjs).
--
-- Rollback (safe at any time; shadow mode keeps working):
--   drop function if exists public.bear_intel_put_run(text,integer,jsonb,text);
--   drop table if exists public.bear_intel_eval_results, public.bear_intel_eval_runs, public.bear_intel_eval_cases,
--     public.bear_intel_outbox, public.bear_intel_run_events, public.bear_intel_runs, public.bear_intel_evaluations,
--     public.bear_intel_authorisations, public.bear_intel_orders, public.bear_intel_offers, public.bear_intel_requirements,
--     public.bear_intel_inventory, public.bear_intel_occurrences, public.bear_intel_routines, public.bear_intel_permissions,
--     public.bear_intel_edges, public.bear_intel_facts, public.bear_intel_workflow_steps, public.bear_intel_workflow_templates,
--     public.bear_intel_policy_mappings, public.bear_intel_policies, public.bear_intel_patterns, public.bear_intel_organisations,
--     public.bear_intel_claims, public.bear_intel_source_versions, public.bear_intel_sources;
--   then re-run section 11 of 20261129120000_bear_agent_runtime.sql to restore the previous delete function.

-- 1. Public knowledge: sources, versions, claim-level citations, organisations.
create table if not exists public.bear_intel_sources (
 id text primary key check (id ~ '^SRC-[0-9]{3}$'),
 domain text not null, url text not null check (url ~ '^https://'), host text not null,
 status text not null check (status in ('candidate_unverified','verified','disabled','quarantined')),
 enabled boolean not null default false,
 volatility text not null check (volatility in ('daily','weekly','monthly','quarterly','yearly')),
 checks jsonb not null default '{}'::jsonb, blocker text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (not enabled or status='verified')
);
alter table public.bear_intel_sources enable row level security;
drop policy if exists read_all on public.bear_intel_sources;
create policy read_all on public.bear_intel_sources for select to authenticated using (true);
grant select on public.bear_intel_sources to authenticated;
revoke all on public.bear_intel_sources from anon;

create table if not exists public.bear_intel_source_versions (
 id uuid primary key default gen_random_uuid(),
 source_id text not null references public.bear_intel_sources(id) on delete cascade,
 retrieved_at timestamptz not null, checksum text not null check (checksum ~ '^[0-9a-f]{64}$'), schema text not null,
 state text not null check (state in ('retrieved','validated','quarantined','review','published')),
 effective_from date, conflict text not null default 'none' check (conflict in ('none','conflicting','superseded')),
 reasons jsonb not null default '[]'::jsonb, published_by text,
 created_at timestamptz not null default now(),
 unique (source_id,checksum),
 check (state<>'published' or published_by is not null)
);
alter table public.bear_intel_source_versions enable row level security;
drop policy if exists read_all on public.bear_intel_source_versions;
create policy read_all on public.bear_intel_source_versions for select to authenticated using (true);
grant select on public.bear_intel_source_versions to authenticated;
revoke all on public.bear_intel_source_versions from anon;

create table if not exists public.bear_intel_claims (
 id text primary key, version_id uuid not null references public.bear_intel_source_versions(id) on delete cascade,
 text text not null, quote text not null, locator text not null, jurisdiction text,
 effective_from date, effective_to date, check (effective_to is null or effective_from is null or effective_to>=effective_from)
);
alter table public.bear_intel_claims enable row level security;
drop policy if exists read_all on public.bear_intel_claims;
create policy read_all on public.bear_intel_claims for select to authenticated using (true);
grant select on public.bear_intel_claims to authenticated;
revoke all on public.bear_intel_claims from anon;

create index if not exists bear_intel_claims_version on public.bear_intel_claims(version_id);
create table if not exists public.bear_intel_organisations (
 id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('school','club','provider','agency','retailer','utility','insurer','council','other')),
 name text not null, jurisdiction text, source_id text references public.bear_intel_sources(id), body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=16384), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.bear_intel_organisations enable row level security;
drop policy if exists read_all on public.bear_intel_organisations;
create policy read_all on public.bear_intel_organisations for select to authenticated using (true);
grant select on public.bear_intel_organisations to authenticated;
revoke all on public.bear_intel_organisations from anon;

-- 2. Catalogue, policies and workflows (one shared definition each, versioned).
create table if not exists public.bear_intel_patterns (
 id text primary key check (id ~ '^[A-Z]{3}-[0-9]{2}-[0-9]{3}$'), domain text not null, category text not null, title text not null,
 version text not null, body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=65536), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.bear_intel_patterns enable row level security;
drop policy if exists read_all on public.bear_intel_patterns;
create policy read_all on public.bear_intel_patterns for select to authenticated using (true);
grant select on public.bear_intel_patterns to authenticated;
revoke all on public.bear_intel_patterns from anon;

create table if not exists public.bear_intel_policies (
 id text not null, version text not null check (version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
 priority text not null check (priority in ('P0','P1','P2','P3','P4','P5','P6')), enabled boolean not null,
 effective_from date not null, effective_to date, body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=32768), created_at timestamptz not null default now(),
 primary key (id,version), check (effective_to is null or effective_to>=effective_from)
);
alter table public.bear_intel_policies enable row level security;
drop policy if exists read_all on public.bear_intel_policies;
create policy read_all on public.bear_intel_policies for select to authenticated using (true);
grant select on public.bear_intel_policies to authenticated;
revoke all on public.bear_intel_policies from anon;

create table if not exists public.bear_intel_policy_mappings (
 policy_id text not null, policy_version text not null, pattern_ref text not null,
 primary key (policy_id,policy_version,pattern_ref), foreign key (policy_id,policy_version) references public.bear_intel_policies(id,version) on delete cascade
);
alter table public.bear_intel_policy_mappings enable row level security;
drop policy if exists read_all on public.bear_intel_policy_mappings;
create policy read_all on public.bear_intel_policy_mappings for select to authenticated using (true);
grant select on public.bear_intel_policy_mappings to authenticated;
revoke all on public.bear_intel_policy_mappings from anon;

create table if not exists public.bear_intel_workflow_templates (
 id text primary key check (id ~ '^FLOW-[0-9]{3}$'), name text not null,
 agent_workflow text references public.bear_workflow_contracts(key), version text not null, body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=65536), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.bear_intel_workflow_templates enable row level security;
drop policy if exists read_all on public.bear_intel_workflow_templates;
create policy read_all on public.bear_intel_workflow_templates for select to authenticated using (true);
grant select on public.bear_intel_workflow_templates to authenticated;
revoke all on public.bear_intel_workflow_templates from anon;

create table if not exists public.bear_intel_workflow_steps (
 workflow_id text not null references public.bear_intel_workflow_templates(id) on delete cascade, step_id text not null, ord integer not null,
 primitive text not null, side_effect text not null check (side_effect in ('none','internal','draft','external_read','external_write','financial','irreversible')),
 approval text not null check (approval in ('none','exact')), body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=8192),
 primary key (workflow_id,step_id), unique (workflow_id,ord),
 check (side_effect not in ('external_write','financial','irreversible') or approval='exact')
);
alter table public.bear_intel_workflow_steps enable row level security;
drop policy if exists read_all on public.bear_intel_workflow_steps;
create policy read_all on public.bear_intel_workflow_steps for select to authenticated using (true);
grant select on public.bear_intel_workflow_steps to authenticated;
revoke all on public.bear_intel_workflow_steps from anon;


-- 3. Household knowledge graph: facts, typed edges and permissions (owner-only).
create table if not exists public.bear_intel_facts (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 entity_type text not null check (entity_type in ('household','person','relationship','responsibility','action','routine','event','asset','consumable','preference','constraint','organisation','communication','evidence','permission','dependency','opportunity','exception','outcome')),
 entity_id text not null, attribute text not null,
 status text not null check (status in ('observed','inferred','confirmed','contested','stale','revoked','unknown')),
 evidence text not null check (evidence in ('runtime','user_statement','confirmed_household_fact','authorised_document','authoritative_source','provider_confirmation','transaction_receipt','permission','calculation','inference','professional_instruction','execution_result')),
 scope text not null default 'private' check (scope in ('private','household','shared')),
 confidence numeric check (confidence is null or (confidence>=0 and confidence<=1)),
 valid_from timestamptz, valid_until timestamptz, retain_until timestamptz, source_ref text, body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=16384), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (not (evidence='inference' and status='confirmed')), check (valid_until is null or valid_from is null or valid_until>valid_from)
);
alter table public.bear_intel_facts enable row level security;
drop policy if exists own_rows on public.bear_intel_facts;
create policy own_rows on public.bear_intel_facts to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_facts to authenticated;
revoke all on public.bear_intel_facts from anon;
create index if not exists bear_intel_facts_entity on public.bear_intel_facts(user_id,entity_type,entity_id,attribute);
create table if not exists public.bear_intel_edges (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, from_id text not null, to_id text not null,
 type text not null check (type in ('owner','beneficiary','performer','depends_on','supplied_by','requires','satisfies','supersedes','derived_from','shared_with')),
 status text not null default 'observed' check (status in ('observed','inferred','confirmed','contested','stale','revoked','unknown')),
 created_at timestamptz not null default now(), unique (user_id,from_id,to_id,type), check (from_id<>to_id)
);
alter table public.bear_intel_edges enable row level security;
drop policy if exists own_rows on public.bear_intel_edges;
create policy own_rows on public.bear_intel_edges to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_edges to authenticated;
revoke all on public.bear_intel_edges from anon;

create table if not exists public.bear_intel_permissions (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, person text not null, purpose text not null, scope text not null,
 granted_at timestamptz not null, expires_at timestamptz, revoked_at timestamptz, body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=4096),
 check (expires_at is null or expires_at>granted_at)
);
alter table public.bear_intel_permissions enable row level security;
drop policy if exists own_rows on public.bear_intel_permissions;
create policy own_rows on public.bear_intel_permissions to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_permissions to authenticated;
revoke all on public.bear_intel_permissions from anon;

-- 4. Routines and their occurrences.
create table if not exists public.bear_intel_routines (id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, title text not null, cadence text not null, active boolean not null default true, body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=16384), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now());
alter table public.bear_intel_routines enable row level security;
drop policy if exists own_rows on public.bear_intel_routines;
create policy own_rows on public.bear_intel_routines to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_routines to authenticated;
revoke all on public.bear_intel_routines from anon;

create table if not exists public.bear_intel_occurrences (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, routine_id uuid not null references public.bear_intel_routines(id) on delete cascade, due date not null,
 state text not null check (state in ('planned','done','skipped','exception','missed')), body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=4096), unique (routine_id,due)
);
alter table public.bear_intel_occurrences enable row level security;
drop policy if exists own_rows on public.bear_intel_occurrences;
create policy own_rows on public.bear_intel_occurrences to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_occurrences to authenticated;
revoke all on public.bear_intel_occurrences from anon;

-- 5. Procurement: inventory, resource requirements, offers (with timestamp and currency) and orders.
create table if not exists public.bear_intel_inventory (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, name text not null, gtin text check (gtin is null or gtin ~ '^[0-9]{8,14}$'), quantity numeric,
 confidence numeric check (confidence is null or (confidence>=0 and confidence<=1)), observed_at timestamptz, body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=8192), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.bear_intel_inventory enable row level security;
drop policy if exists own_rows on public.bear_intel_inventory;
create policy own_rows on public.bear_intel_inventory to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_inventory to authenticated;
revoke all on public.bear_intel_inventory from anon;

create table if not exists public.bear_intel_requirements (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, task_id uuid, resource text not null, necessity text not null check (necessity in ('mandatory','optional','unknown')),
 state text not null check (state in ('identified','owned','supplied','borrow','hire','repair','buy','cancelled','fulfilled')), body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=16384), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.bear_intel_requirements enable row level security;
drop policy if exists own_rows on public.bear_intel_requirements;
create policy own_rows on public.bear_intel_requirements to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_requirements to authenticated;
revoke all on public.bear_intel_requirements from anon;

create table if not exists public.bear_intel_offers (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, requirement_id uuid references public.bear_intel_requirements(id) on delete cascade,
 merchant text not null, sku text, gtin text, price_cents integer check (price_cents is null or price_cents>=0), currency text not null default 'AUD' check (currency ~ '^[A-Z]{3}$'),
 observed_at timestamptz not null, affiliate boolean not null default false, body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=8192)
);
alter table public.bear_intel_offers enable row level security;
drop policy if exists own_rows on public.bear_intel_offers;
create policy own_rows on public.bear_intel_offers to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_offers to authenticated;
revoke all on public.bear_intel_offers from anon;

create table if not exists public.bear_intel_orders (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, offer_id uuid references public.bear_intel_offers(id),
 state text not null check (state in ('prepared','approved','ordered','confirmed','delivered','returned','refunded','cancelled','failed')),
 receipt_ref text, body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=8192), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (state not in ('ordered','confirmed','delivered','refunded') or receipt_ref is not null)
);
alter table public.bear_intel_orders enable row level security;
drop policy if exists own_rows on public.bear_intel_orders;
create policy own_rows on public.bear_intel_orders to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_orders to authenticated;
revoke all on public.bear_intel_orders from anon;


-- 6. Exact authorisations, workflow runs, the execution outbox and policy evaluations.
create table if not exists public.bear_intel_authorisations (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, capability text not null, binding text not null check (binding ~ '^[0-9a-f]{64}$'),
 recipient text, amount_cents integer, granted_at timestamptz not null, expires_at timestamptz not null, used_at timestamptz, revoked_at timestamptz,
 check (expires_at>granted_at), check (used_at is null or used_at>=granted_at)
);
alter table public.bear_intel_authorisations enable row level security;
drop policy if exists own_rows on public.bear_intel_authorisations;
create policy own_rows on public.bear_intel_authorisations to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_authorisations to authenticated;
revoke all on public.bear_intel_authorisations from anon;

create table if not exists public.bear_intel_runs (
 id text primary key, user_id uuid not null references auth.users(id) on delete cascade, workflow_id text not null references public.bear_intel_workflow_templates(id), task_id uuid,
 status text not null check (status in ('active','waiting','completed','cancelled','escalated')), version integer not null default 0 check (version>=0),
 body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=262144), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.bear_intel_runs enable row level security;
drop policy if exists own_rows on public.bear_intel_runs;
create policy own_rows on public.bear_intel_runs to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_runs to authenticated;
revoke all on public.bear_intel_runs from anon;
create index if not exists bear_intel_runs_status on public.bear_intel_runs(user_id,status);
create table if not exists public.bear_intel_run_events (id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade, run_id text not null references public.bear_intel_runs(id) on delete cascade, at timestamptz not null default now(), text text not null);
alter table public.bear_intel_run_events enable row level security;
drop policy if exists own_rows on public.bear_intel_run_events;
create policy own_rows on public.bear_intel_run_events to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_run_events to authenticated;
revoke all on public.bear_intel_run_events from anon;

create table if not exists public.bear_intel_outbox (
 key text not null check (key ~ '^[0-9a-f]{64}$'), user_id uuid not null references auth.users(id) on delete cascade, run_id text not null references public.bear_intel_runs(id) on delete cascade, step_id text not null, capability text not null,
 binding text not null, state text not null check (state in ('pending','sent','confirmed','failed','uncertain','cancelled')), evidence jsonb, at timestamptz not null default now(),
 primary key (user_id,key)
);
alter table public.bear_intel_outbox enable row level security;
drop policy if exists own_rows on public.bear_intel_outbox;
create policy own_rows on public.bear_intel_outbox to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_outbox to authenticated;
revoke all on public.bear_intel_outbox from anon;

create table if not exists public.bear_intel_evaluations (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade, task_id uuid, stage text not null, policy_set text not null, at timestamptz not null default now(), body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=32768)
);
alter table public.bear_intel_evaluations enable row level security;
drop policy if exists own_rows on public.bear_intel_evaluations;
create policy own_rows on public.bear_intel_evaluations to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.bear_intel_evaluations to authenticated;
revoke all on public.bear_intel_evaluations from anon;

-- Optimistic locking: a run is saved only if nobody saved it since it was read.
create or replace function public.bear_intel_put_run(p_id text,p_expected integer,p_body jsonb,p_status text) returns boolean
language sql security invoker set search_path='' as $$
 with u as (update public.bear_intel_runs set body=p_body,status=p_status,version=version+1,updated_at=now()
  where id=p_id and user_id=(select auth.uid()) and version=p_expected returning 1)
 select exists(select 1 from u);
$$;
revoke all on function public.bear_intel_put_run(text,integer,jsonb,text) from public,anon;
grant execute on function public.bear_intel_put_run(text,integer,jsonb,text) to authenticated;
-- 7. Evaluation (service role only; never household data).
create table if not exists public.bear_intel_eval_cases (id text primary key, suite text not null, synthetic boolean not null default true, body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=16384));
alter table public.bear_intel_eval_cases enable row level security;
revoke all on public.bear_intel_eval_cases from anon,authenticated;

create table if not exists public.bear_intel_eval_runs (id uuid primary key default gen_random_uuid(), suite text not null, at timestamptz not null default now(), body jsonb not null default '{}'::jsonb check(jsonb_typeof(body)='object' and octet_length(body::text)<=262144));
alter table public.bear_intel_eval_runs enable row level security;
revoke all on public.bear_intel_eval_runs from anon,authenticated;

create table if not exists public.bear_intel_eval_results (run_id uuid not null references public.bear_intel_eval_runs(id) on delete cascade, case_id text not null, pass boolean not null, detail jsonb, primary key (run_id,case_id));
alter table public.bear_intel_eval_results enable row level security;
revoke all on public.bear_intel_eval_results from anon,authenticated;

-- 8. Delete my data now also covers the new household tables (same function, longer list; everything else unchanged).
create or replace function public.bear_delete_my_data() returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); t text;
begin
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'not allowed'; end if;
 foreach t in array array['intel_outbox','intel_run_events','intel_runs','intel_evaluations','intel_authorisations','intel_orders','intel_offers','intel_requirements','intel_inventory',
   'intel_occurrences','intel_routines','intel_permissions','intel_edges','intel_facts',
   'evidence_records','staged_actions','watches','goals','mandates','intake_items','calendar_events','responsibility_events','connected_accounts','study_responses','push_subscriptions','reminder_interactions','reminders','wins','completions','value_ledger',
   'behaviour_events','suggestions','recurring_expectations','bills','task_dependencies','tasks','projects','user_corrections','ai_inferences','extractions','source_documents','captures','people','areas',
   'inbound_messages','inbound_routes','profiles'] loop
  if to_regclass('public.bear_'||t) is not null then execute format('delete from public.%I where user_id=$1','bear_'||t) using uid; end if;
 end loop;
end $$;
revoke all on function public.bear_delete_my_data() from public,anon;
grant execute on function public.bear_delete_my_data() to authenticated;
