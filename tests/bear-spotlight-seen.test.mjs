// First-visit walk-throughs are remembered per account (on the profile), not per phone: a new account sees them again.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile,profilePatchSchema} from '../lib/bear/services/profile.ts';

test('a walk-through marked seen is kept on that account only, and other answers are untouched',async()=>{
 const backend=new MemoryBackend();const a=backend.for(globalThis.crypto.randomUUID()),b=backend.for(globalThis.crypto.randomUUID());
 await ensureProfile(a);await ensureProfile(b);
 await saveProfile(a,profilePatchSchema.parse({spotSeen:'drop-bear'}));await saveProfile(a,profilePatchSchema.parse({spotSeen:'lighten-load'}));
 const pa=await ensureProfile(a),pb=await ensureProfile(b);
 assert.ok(pa.spotsSeen['drop-bear']&&pa.spotsSeen['lighten-load']);assert.equal(pa.spotSeen,undefined,'the patch field itself isn’t stored');
 assert.ok(!pb.spotsSeen,'another account still sees them');
 assert.throws(()=>profilePatchSchema.parse({spotSeen:'<script>'}));
});
