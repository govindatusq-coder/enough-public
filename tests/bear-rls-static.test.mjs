// Every Load Bear table keeps people apart in the database itself: row-level security is on, and every policy that lets a
// signed-in person read or write rows ties them to that person (auth.uid()). A table with RLS on and no policy is
// server-only. Reference data that is the same for everyone is listed by name. A new table that misses this fails here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

const dir=new URL('../supabase/migrations/',import.meta.url);
const sql=readdirSync(dir).filter(f=>f.endsWith('.sql')).sort().map(f=>readFileSync(new URL(f,dir),'utf8')).join('\n').replace(/--[^\n]*/g,'');
const SHARED_REFERENCE=new Set(['bear_workflow_contracts',   // the same workflow definitions for everyone; no personal data
 // Unified intelligence public knowledge (20261212120000): sources, citations, catalogue, policies and workflow templates.
 // Read-only for signed-in people, written only by the service role; never household data.
 'bear_intel_sources','bear_intel_source_versions','bear_intel_claims','bear_intel_organisations','bear_intel_patterns','bear_intel_policies',
 'bear_intel_policy_mappings','bear_intel_workflow_templates','bear_intel_workflow_steps']);

const tables=[...new Set([...sql.matchAll(/create table (?:if not exists )?public\.(bear_[a-z_]+)/gi)].map(m=>m[1]))];
// A policy statement runs to the next semicolon.
const policies=[...sql.matchAll(/create policy\s+\w+\s+on\s+public\.(bear_[a-z_]+)([^;]*);/gi)].map(m=>({table:m[1],body:m[2]}));

test('there are Load Bear tables to check',()=>{assert.ok(tables.length>=30,`found ${tables.length}`);});
test('row-level security is on for every Load Bear table',()=>{
 const missing=tables.filter(t=>!new RegExp(`alter table (?:if exists )?public\\.${t}\\s+enable row level security`,'i').test(sql));
 assert.deepEqual(missing,[]);
});
test('every policy on a Load Bear table ties rows to the signed-in person (or is listed reference data)',()=>{
 const loose=policies.filter(p=>!SHARED_REFERENCE.has(p.table)&&!/auth\.uid\(\)/i.test(p.body)).map(p=>p.table);
 assert.deepEqual(loose,[]);
});
