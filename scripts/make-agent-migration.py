import json
import os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'
wf=open(R+'lib/bear/agent/data/workflows.json').read().strip()
assert '$wf$' not in wf
own=lambda t:f"""alter table public.{t} enable row level security;
drop policy if exists own_rows on public.{t};
create policy own_rows on public.{t} to authenticated
 using ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false))
 with check ((select auth.uid())=user_id and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false));
grant select,insert,update,delete on public.{t} to authenticated;
revoke all on public.{t} from anon;
"""
body=lambda n:f"body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<={n})"
sql=f"""-- Load Bear agent runtime (Load_Bear_Agent_Architecture). Additive and backward compatible: new tables only, nothing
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
 {body(16384)},
 updated_at timestamptz not null default now()
);
alter table public.bear_workflow_contracts enable row level security;
drop policy if exists read_contracts on public.bear_workflow_contracts;
create policy read_contracts on public.bear_workflow_contracts for select to authenticated using (true);
grant select on public.bear_workflow_contracts to authenticated;
revoke all on public.bear_workflow_contracts from anon;
insert into public.bear_workflow_contracts(key,body)
 select e->>'key', e from jsonb_array_elements($wf${wf}$wf$::jsonb) e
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
 {body(262144)},
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
{own('bear_goals')}create index if not exists bear_goals_escalation on public.bear_goals(user_id,status,next_escalation);

-- 3. Staged actions: what triage read, with the critic's conflict flags, waiting for one Approve.
create table if not exists public.bear_staged_actions (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 batch_id uuid not null,
 task_id uuid,
 status text not null check (status in ('staged','committed','dropped')),
 idempotency_key text not null check (char_length(idempotency_key)<=128),
 {body(32768)},
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (user_id,idempotency_key)
);
{own('bear_staged_actions')}create index if not exists bear_staged_batch on public.bear_staged_actions(user_id,batch_id,status);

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
 {body(8192)},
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
 {body(8192)},
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
{own('bear_watches')}create index if not exists bear_watches_due on public.bear_watches(status,next_check_at);

-- 6. Mandates: standing permissions. Only ever from the person herself (source = 'user'); text in a notice is never one.
create table if not exists public.bear_mandates (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 workflow_key text not null references public.bear_workflow_contracts(key),
 source text not null check (source='user'),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 {body(8192)},
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
{own('bear_mandates')}
-- 7. Intake items: every capture source (voice, PDF, photo, forwarded email, text) before extraction.
create table if not exists public.bear_intake_items (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 source text not null check (source in ('voice','pdf','photo','forwarded_email','text')),
 status text not null check (status in ('received','extracting','staged','done','failed')),
 capture_id uuid,
 {body(16384)},
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
{own('bear_intake_items')}
-- 8. Calendar events Bear read back from a provider (proof a single occurrence changed; never a whole series by default).
create table if not exists public.bear_calendar_events (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 provider text not null,
 external_id text not null,
 occurrence_date date,
 series_id text,
 {body(16384)},
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (user_id,provider,external_id)
);
{own('bear_calendar_events')}
-- 9. Tier 0 privacy in the database too: a share that points at a private responsibility (a GP agenda) is refused unless the
-- person promoted it herself. The app's mandate guard checks first; this is the backstop.
create or replace function public.bear_private_share_guard() returns trigger language plpgsql security definer set search_path=public as $$
declare aud text;
begin
 if new.body ? 'taskId' then
  select t.body #>> '{{agent,facts,audience,value}}' into aud from public.bear_tasks t where t.id=(new.body->>'taskId')::uuid and t.user_id=new.sender_id;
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
create or replace function public.bear_commit_staged_batch(p_batch uuid, p_key text, p_drop uuid[] default '{{}}') returns jsonb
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
"""+open(R+'supabase/migrations/20261112120000_bear_delete_my_data.sql').read().split('-- Rollback: drop function if exists public.bear_delete_my_data();\n',1)[1]+""""""
open(R+'supabase/migrations/20261129120000_bear_agent_runtime.sql','w').write(sql)
p=R+'supabase/APPLY_PENDING.sql';s=open(p).read()
mark='\n-- ===== 20261129120000_bear_agent_runtime =====\n'
if mark in s:s=s[:s.index(mark)]
open(p,'w').write(s+mark+sql)
print(len(sql))
