// Unified intelligence: five generated tests for every one of the 1,008 responsibility pattern slots.
//  1 identity   – id, domain, category and title are exactly the seed's, and the slot is enriched
//  2 profile    – its category profile and its own entry pass validation (no empty or invented fields)
//  3 natural    – each of its natural examples finds it among the top three
//  4 shorthand  – its abbreviated example (as people actually type) finds it among the top three
//  5 negative   – its near-miss example does not put it first
// The examples were written with the catalogue, so 3–5 are a self-check, not an independent measure. The independent
// measure is evaluation/intel/holdout-independent.jsonl (scripts/intel/eval-holdout.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {assemble,index,retrieve,validateCategory,validateEntry} from '../lib/bear/intel/catalogue.ts';

const D='lib/bear/intel/data';const J=f=>JSON.parse(readFileSync(`${D}/${f}`,'utf8'));
const seeds=JSON.parse(readFileSync('lib/bear/intel/seeds/patterns.json','utf8'));
const workflowIds=new Set(J('workflows.json').map(w=>w.id));
const cats=readdirSync(D).filter(f=>/^catalogue\..+\.json$/.test(f)).map(J);
const categories=cats.flatMap(c=>c.categories),entries=cats.flatMap(c=>c.patterns);
const catById=new Map(categories.map(c=>[c.id,c])),entById=new Map(entries.map(e=>[e.id,e]));
const all=assemble(seeds,categories,entries);const ix=index(all);
const top3=(t,id)=>retrieve(ix,t,3).some(h=>h.id===id);

test('catalogue covers 1,008 slots in 84 categories across 7 domains', ()=>{
 assert.equal(seeds.length, 1008);assert.equal(new Set(seeds.map(s=>s.id.slice(0,6))).size, 84);
 assert.equal(categories.length, 84);assert.equal(entries.length, 1008);
});
for(const p of all){
 const seed=seeds.find(s=>s.id===p.id);
 test(`${p.id} 1 identity`, ()=>{
  assert.equal(p.title, seed.title);assert.equal(p.domain, seed.domain);assert.equal(p.category, seed.category);assert.equal(p.enriched, true);
 });
 test(`${p.id} 2 profile`, ()=>{
  const c=catById.get(p.categoryId);assert.ok(c,'category profile');assert.deepEqual(validateCategory(c,workflowIds), []);
  assert.deepEqual(validateEntry(entById.get(p.id),seed,workflowIds), []);assert.ok(workflowIds.has(p.procedure.workflow));
 });
 test(`${p.id} 3 natural`, ()=>{assert.equal(p.examples.natural.length, 3);for(const t of p.examples.natural)assert.ok(top3(t,p.id),t);});
 test(`${p.id} 4 shorthand`, ()=>{assert.ok(p.examples.abbreviated.length>=1);for(const t of p.examples.abbreviated)assert.ok(top3(t,p.id),t);});
 test(`${p.id} 5 negative`, ()=>{assert.ok(p.examples.negative.length>=1);for(const t of p.examples.negative)assert.notEqual(retrieve(ix,t,1)[0]?.id, p.id, t);});
}
