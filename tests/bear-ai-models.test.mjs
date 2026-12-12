// The model map: one place decides which AI service and model does each kind of job, every default can be overridden by a
// setting, the older per-feature settings still work, and an unknown service turns AI off instead of guessing.
import test from 'node:test';
import assert from 'node:assert/strict';
import {modelFor,providerId,providerKey,providerName} from '../lib/bear/ai/models.ts';

test('defaults by role',()=>{
 const env={ANTHROPIC_API_KEY:'k'};
 assert.equal(providerId(env),'anthropic');assert.equal(providerKey(env),'k');
 assert.equal(modelFor('main',env),'claude-opus-5-5');assert.equal(modelFor('cheap',env),'claude-haiku-5-5');
 assert.equal(modelFor('search',env),'claude-sonnet-5-5');assert.equal(modelFor('research',env),'claude-opus-5-5');
});
test('settings override each role; the older per-feature settings still win for their feature',()=>{
 const env={BEAR_MODEL:'m1',BEAR_CHEAP_MODEL:'c1',BEAR_SEARCH_MODEL:'s1',BEAR_COACH_MODEL:'coach'};
 assert.equal(modelFor('main',env),'m1');assert.equal(modelFor('search',env),'s1');
 assert.equal(modelFor('research',env),'m1','research follows the main model unless set');
 assert.equal(modelFor('research',{...env,BEAR_RESEARCH_MODEL:'r1'}),'r1');
 assert.equal(modelFor('cheap',env),'c1');assert.equal(modelFor('cheap',env,'BEAR_COACH_MODEL'),'coach');
 assert.equal(modelFor('cheap',env,'BEAR_SIGNUP_MODEL'),'c1');
 assert.equal(modelFor('main',{BEAR_MODEL:'  '}),'claude-opus-5-5','a blank setting is ignored');
});
test('an unsupported service turns AI off rather than sending content somewhere unexpected',()=>{
 const env={BEAR_PROVIDER:'someother',ANTHROPIC_API_KEY:'k'};
 assert.equal(providerId(env),null);assert.equal(providerKey(env),null);assert.equal(providerName(env),'none');
 assert.equal(providerId({BEAR_PROVIDER:' Anthropic '}),'anthropic');
 assert.equal(providerKey({}),null,'no key, no AI');
});
