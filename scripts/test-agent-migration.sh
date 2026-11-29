#!/usr/bin/env bash
# Applies the agent-runtime migration to a throwaway local Postgres (with stand-ins for Supabase's auth schema) and checks
# owner-only access, the append-only evidence log, user-only mandates, the Tier 0 share guard and the atomic, idempotent
# bear_commit_staged_batch. Usage: PGHOST=/tmp PGPORT=55432 PGUSER=postgres scripts/test-agent-migration.sh
set -euo pipefail
DB=bear_agent_test_$$
psql -q -c "create database $DB" >/dev/null
trap 'psql -q -c "drop database if exists $DB" >/dev/null' EXIT
q(){ psql -q -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
q <<'SQL'
do $$ begin if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; end $$;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
grant usage on schema auth to authenticated; grant usage on schema public to authenticated;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name,'/') $$;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b');
SQL
q -f supabase/migrations/20261023120000_load_bear.sql >/dev/null
q -f supabase/migrations/20261116120000_bear_shares.sql >/dev/null
q -f supabase/migrations/20261129120000_bear_agent_runtime.sql >/dev/null
q -f supabase/migrations/20261129120000_bear_agent_runtime.sql >/dev/null   # safe to run twice
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
as(){ echo "set role authenticated; select set_config('request.jwt.claim.sub','$1',false);"; }
fail(){ echo "FAIL - $1"; exit 1; }
ok(){ echo "ok - $1"; }
[ "$(q -Atc 'select count(*) from bear_workflow_contracts')" = 20 ] && ok "20 workflow contracts seeded" || fail contracts
# Owner-only rows
q -c "$(as $A) insert into bear_goals(id,user_id,task_id,status,body) values ('10000000-0000-0000-0000-000000000001','$A','10000000-0000-0000-0000-000000000001','open','{}');" >/dev/null
[ "$(q -Atc "$(as $B) select count(*) from bear_goals" | tail -1)" = 0 ] && ok "another person can't see her goals" || fail rls
q -c "$(as $B) insert into bear_goals(id,user_id,task_id,status,body) values ('10000000-0000-0000-0000-000000000002','$A','x','open','{}');" >/dev/null 2>&1 && fail "wrote as someone else" || ok "can't write rows for someone else"
# Evidence is append-only
q -c "$(as $A) insert into bear_evidence_records(id,user_id,goal_id,node_id,kind,subject,at,body) values ('20000000-0000-0000-0000-000000000001','$A','10000000-0000-0000-0000-000000000001','send','user_report','sent',now(),'{}');" >/dev/null
q -c "$(as $A) update bear_evidence_records set kind='receipt';" >/dev/null 2>&1 || true; q -Atc "select kind from bear_evidence_records" | grep -q user_report && ok "evidence can't be rewritten" || fail evidence
q -c "$(as $B) delete from bear_evidence_records;" >/dev/null; [ "$(q -Atc "select count(*) from bear_evidence_records")" = 1 ] && ok "nobody else can delete it" || fail erase-other
q -c "$(as $A) delete from bear_evidence_records;" >/dev/null; [ "$(q -Atc "select count(*) from bear_evidence_records")" = 0 ] && ok "she can erase her own (Delete my data)" || fail erase-own
# Mandates only from her
q -c "$(as $A) insert into bear_mandates(id,user_id,workflow_key,source,expires_at,body) values ('30000000-0000-0000-0000-000000000001','$A','S','third_party_text',now()+interval '1 day','{}');" >/dev/null 2>&1 && fail "third-party mandate accepted" || ok "a mandate from incoming text is refused"
# Tier 0: a share of a private task is refused unless promoted
q -c "insert into bear_tasks(id,user_id,project_id,status,kind,body) values ('40000000-0000-0000-0000-000000000001','$A','40000000-0000-0000-0000-000000000009','open','custom','{\"agent\":{\"facts\":{\"audience\":{\"value\":\"private\"}}}}');" >/dev/null
q -c "$(as $A) insert into bear_shares(id,sender_id,token_hash,mode,status,body) values ('50000000-0000-0000-0000-000000000001','$A',repeat('a',64),'info','invited','{\"taskId\":\"40000000-0000-0000-0000-000000000001\"}');" >/dev/null 2>&1 && fail "private task shared" || ok "a private GP agenda can't be shared by itself"
q -c "$(as $A) insert into bear_shares(id,sender_id,token_hash,mode,status,body) values ('50000000-0000-0000-0000-000000000002','$A',repeat('b',64),'info','invited','{\"taskId\":\"40000000-0000-0000-0000-000000000001\",\"promoted\":\"true\"}');" >/dev/null && ok "…only when she promotes it herself"
# Atomic, idempotent commit
q -c "insert into bear_tasks(id,user_id,project_id,status,kind,body) values ('60000000-0000-0000-0000-000000000001','$A','60000000-0000-0000-0000-000000000009','open','custom','{}'),('60000000-0000-0000-0000-000000000002','$A','60000000-0000-0000-0000-000000000009','open','custom','{}');" >/dev/null
q -c "insert into bear_staged_actions(id,user_id,batch_id,task_id,status,idempotency_key,body) values ('70000000-0000-0000-0000-000000000001','$A','80000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001','staged','k1','{}'),('70000000-0000-0000-0000-000000000002','$A','80000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000002','staged','k2','{}');" >/dev/null
R1=$(q -Atc "$(as $A) select bear_commit_staged_batch('80000000-0000-0000-0000-000000000001','c1',array['70000000-0000-0000-0000-000000000002']::uuid[])" | tail -1)
echo "$R1" | grep -q '"committed": 1' && echo "$R1" | grep -q '"dropped": 1' && ok "approve commits the batch and drops what she removed, in one go" || fail "commit $R1"
[ "$(q -Atc "select status from bear_tasks where id='60000000-0000-0000-0000-000000000002'")" = dropped ] && ok "the removed item's task is dropped with it" || fail drop
R2=$(q -Atc "$(as $A) select bear_commit_staged_batch('80000000-0000-0000-0000-000000000001','c1')" | tail -1)
echo "$R2" | grep -q '"already": true' && ok "approving twice changes nothing" || fail "idempotent $R2"
R3=$(q -Atc "$(as $B) select bear_commit_staged_batch('80000000-0000-0000-0000-000000000001','c9')" | tail -1)
echo "$R3" | grep -q '"committed": 0' && ok "someone else can't commit her batch" || fail "other $R3"
q -c "$(as $A) select set_config('request.jwt.claims','{}',false); select bear_delete_my_data();" >/dev/null
[ "$(q -Atc "select (select count(*) from bear_goals where user_id='$A')+(select count(*) from bear_staged_actions where user_id='$A')+(select count(*) from bear_tasks where user_id='$A')")" = 0 ] && ok "Delete my data removes her agent rows too" || fail erase
echo "all ok"
