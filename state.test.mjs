import {test} from 'node:test';import assert from 'node:assert/strict';import crypto from 'node:crypto';import {empty,seal,unseal,loadState,config,reserve} from './state.mjs';const k=crypto.randomBytes(32).toString('base64url');
test('encrypted state roundtrip',()=>{const d=empty();d.forecasts.a={forecast:42};const e=seal(d,k);assert(!e.includes('forecast'));assert.deepEqual(loadState(e,k),d)});
test('wrong key rejected',()=>assert.throws(()=>loadState(seal(empty(),k),crypto.randomBytes(32).toString('base64url'))));
test('tamper rejected',()=>{const b=Buffer.from(seal(empty(),k),'base64url');b[30]^=1;assert.throws(()=>loadState(b.toString('base64url'),k))});
test('outbox roundtrip',()=>assert.deepEqual(unseal(seal([{title:'test'}],k),k),[{title:'test'}]));
test('duplicate blocked',()=>{const d=empty(),r={pair:'EUR/USD',eventKey:'e1'};assert(reserve(d,r));assert.equal(reserve(d,r),null);assert.equal(reserve(d,{...r,eventKey:'e2'}),null)});
test('bad config rejected without parser contents',()=>assert.throws(()=>config('invalid-secret'),{message:'Invalid configuration JSON'}));