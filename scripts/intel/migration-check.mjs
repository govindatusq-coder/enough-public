// Applies every migration, in order, to an in-memory Postgres (PGlite) with a stub of Supabase's auth schema, then checks
// the intelligence tables: row-level security keeps households apart, anonymous sessions are refused, public knowledge is
// read-only, evaluation data is service-only, the constraints hold, optimistic locking works and "delete my data" reaches
// the new tables. It never touches a real database.
//
// PGlite is not a dependency of the app. Install it somewhere outside the repo and point at it:
//   npm i --prefix /tmp/pg @electric-sql/pglite && PGLITE=/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js node scripts/intel/migration-check.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const where = process.env.PGLITE;
if (!where) { console.log('migration-check: set PGLITE to the PGlite entry file (see the header). Skipped.'); process.exit(0); }
const { PGlite } = await import(pathToFileURL(where).href);
const db = new PGlite();
const dir = 'supabase/migrations';

await db.exec(`
 create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
 create schema auth; create table auth.users (id uuid primary key, email text);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
 create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true),''),'{}')::jsonb $$;
 create function auth.role() returns text language sql stable as $$ select current_user::text $$;
 grant usage on schema auth to anon, authenticated, service_role; grant usage on schema public to anon, authenticated, service_role;
 grant execute on all functions in schema auth to anon, authenticated, service_role;
 -- Supabase Storage, which the Load Bear base migration uses for uploaded documents.
 create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
 create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text); alter table storage.objects enable row level security;
 create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name,'/') $$;
`);

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
// The two October files extend the older Enough app's schema, which predates this folder; Load Bear starts at 20261023.
for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql') && x >= '20261023').sort()) {
  try { await db.exec(readFileSync(join(dir, f), 'utf8')); console.log('applied', f); }
  catch (e) { fails++; console.log('FAIL applying', f, '-', e.message); }
}
// Re-applying must be harmless (every statement is "if not exists" or "or replace").
try { await db.exec(readFileSync(join(dir, '20261212120000_bear_intel.sql'), 'utf8')); ok(true, 'intel migration is re-runnable'); }
catch (e) { ok(false, `intel migration is re-runnable: ${e.message}`); }

const A = '00000000-0000-4000-8000-00000000000a', B = '00000000-0000-4000-8000-00000000000b';
await db.exec(`insert into auth.users values ('${A}','a@example.test'),('${B}','b@example.test');
 grant select,insert,update,delete on all tables in schema public to service_role;`);
async function as(role, uid, sql, anon = false) {
  await db.exec(`reset role; select set_config('test.uid','${uid ?? ''}',false), set_config('test.jwt','${JSON.stringify({ is_anonymous: anon })}',false); set role ${role};`);
  try { return { rows: (await db.query(sql)).rows }; } catch (e) { return { error: e.message }; } finally { await db.exec('reset role'); }
}
const fact = (id, uid, extra = '') => `insert into public.bear_intel_facts (id,user_id,entity_type,entity_id,attribute,status,evidence${extra ? ',' + extra.split('=')[0] : ''}) values ('${id}','${uid}','person','p1','allergy','confirmed','user_statement'${extra ? ",'" + extra.split('=')[1] + "'" : ''})`;

ok(!(await as('authenticated', A, fact('10000000-0000-4000-8000-000000000001', A))).error, 'owner can add a household fact');
ok(!!(await as('authenticated', A, fact('10000000-0000-4000-8000-000000000002', B))).error, 'cannot write a fact into another household');
ok((await as('authenticated', B, 'select * from public.bear_intel_facts')).rows?.length === 0, 'another household cannot read it');
ok((await as('authenticated', A, 'select * from public.bear_intel_facts')).rows?.length === 1, 'owner can read it');
ok(!!(await as('authenticated', A, fact('10000000-0000-4000-8000-000000000003', A), true)).error, 'anonymous session refused');
ok(!!(await as('anon', null, 'select * from public.bear_intel_facts')).error, 'anon role has no access');
ok(!!(await as('authenticated', A, `insert into public.bear_intel_facts (id,user_id,entity_type,entity_id,attribute,status,evidence) values ('10000000-0000-4000-8000-000000000004','${A}','person','p1','x','confirmed','inference')`)).error, 'an inference can never be stored as confirmed');

// Public knowledge: readable, not writable, by signed-in people. Service role writes it.
ok(!(await as('service_role', null, `insert into public.bear_intel_sources (id,domain,url,host,status,volatility,blocker) values ('SRC-001','CORE','https://example.gov.au/x','example.gov.au','candidate_unverified','monthly','Not verified')`)).error, 'service role can register a source');
ok((await as('authenticated', A, 'select * from public.bear_intel_sources')).rows?.length === 1, 'signed-in people can read sources');
ok(!!(await as('authenticated', A, `update public.bear_intel_sources set enabled=true`)).error || (await as('service_role', null, 'select enabled from public.bear_intel_sources')).rows[0].enabled === false, 'signed-in people cannot change sources');
ok(!!(await as('service_role', null, `update public.bear_intel_sources set enabled=true where id='SRC-001'`)).error, 'a source cannot be enabled until verified');
ok(!!(await as('service_role', null, `insert into public.bear_intel_sources (id,domain,url,host,status,volatility) values ('SRC-002','CORE','http://example.gov.au','example.gov.au','candidate_unverified','monthly')`)).error, 'non-https source refused');
ok(!!(await as('authenticated', A, 'select * from public.bear_intel_eval_cases')).error, 'evaluation data is service-only');

// Workflows: an external step without exact approval is refused; runs lock optimistically; the outbox is idempotent.
await as('service_role', null, `insert into public.bear_intel_workflow_templates (id,name,agent_workflow,version) values ('FLOW-001','Test','O','1.0.0')`);
ok(!!(await as('service_role', null, `insert into public.bear_intel_workflow_steps (workflow_id,step_id,ord,primitive,side_effect,approval) values ('FLOW-001','s1',1,'send','external_write','none')`)).error, 'external step without exact approval refused');
ok(!(await as('authenticated', A, `insert into public.bear_intel_runs (id,user_id,workflow_id,status) values ('run-1','${A}','FLOW-001','active')`)).error, 'owner can start a run');
const put = (v) => as('authenticated', A, `select public.bear_intel_put_run('run-1',${v},'{"x":1}'::jsonb,'waiting') as ok`);
ok((await put(0)).rows?.[0]?.ok === true, 'save with the expected version succeeds');
ok((await put(0)).rows?.[0]?.ok === false, 'stale save is refused (optimistic lock)');
ok((await as('authenticated', B, `select public.bear_intel_put_run('run-1',1,'{}'::jsonb,'active') as ok`)).rows?.[0]?.ok === false, 'another household cannot save the run');
const key = 'a'.repeat(64);
const box = () => as('authenticated', A, `insert into public.bear_intel_outbox (key,user_id,run_id,step_id,capability,binding,state) values ('${key}','${A}','run-1','s1','send','${'b'.repeat(64)}','pending')`);
ok(!(await box()).error, 'outbox entry recorded');
ok(!!(await box()).error, 'the same idempotency key cannot be recorded twice');
ok(!!(await as('authenticated', A, `insert into public.bear_intel_orders (id,user_id,state) values ('20000000-0000-4000-8000-000000000001','${A}','ordered')`)).error, 'an order cannot be marked ordered without a receipt');

// Delete my data reaches the new tables and leaves the other household alone.
await as('authenticated', B, fact('10000000-0000-4000-8000-000000000009', B));
const del = await as('authenticated', A, 'select public.bear_delete_my_data()');
ok(!del.error, `delete my data runs${del.error ? ': ' + del.error : ''}`);
const left = await as('service_role', null, `select (select count(*) from public.bear_intel_facts where user_id='${A}')::int a, (select count(*) from public.bear_intel_runs where user_id='${A}')::int r, (select count(*) from public.bear_intel_outbox where user_id='${A}')::int o, (select count(*) from public.bear_intel_facts where user_id='${B}')::int b`);
const L = left.rows?.[0] ?? {};
ok(L.a === 0 && L.r === 0 && L.o === 0, 'delete my data cleared facts, runs and outbox');
ok(L.b === 1, "the other household's data is untouched");

console.log(fails ? `\n${fails} failure(s)` : '\nall migration checks passed');
process.exit(fails ? 1 : 0);
