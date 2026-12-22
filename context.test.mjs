import test from 'node:test';import assert from 'node:assert/strict';import {parsePolicy,describe} from './context.mjs';import {parseTreasury} from './macro.mjs';
const now=Date.parse('2026-12-22T12:00:00Z');
test('policy observations only with valid fresh dates',()=>{const x=parsePolicy('REF_AREA,TIME_PERIOD,OBS_VALUE\nUS,2026-12-17,4\nXM,2026-12-17,2\nJP,2026-11-01,1\nGB,2026-12-23,3',now);assert.deepEqual(x,{USD:{'2026-12-17':4},EUR:{'2026-12-17':2}});assert.equal(describe('EUR/USD',{}, {},null,x,now).policy,'決済通貨の政策金利が高い')});
test('no fabricated context on missing data',()=>{const x=describe('USD/JPY',{}, {},null,{},now);assert.equal(x.policy,'未確認');assert.equal(x.trend,'未確認');assert.equal(x.relative,'未確認')});
test('US Treasury 2-year CSV parsing',()=>assert.deepEqual(parseTreasury('Date,1 Yr,2 Yr\n12/17/2026,3.9,4.01\n12/18/2026,3.9,N/A'),{'2026-12-17':4.01}));
