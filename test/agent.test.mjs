import test from 'node:test'; import assert from 'node:assert';
import {resolveInput,diffWatch,TICKERS} from '../src/agent.mjs';
import {scoreToken} from '../src/verdict.mjs';
test('resolve ticker and mint',()=>{assert.equal(resolveInput('check BONK'),TICKERS.BONK);assert.equal(resolveInput(TICKERS.SOL),TICKERS.SOL);assert.equal(resolveInput('hello'),null)});
test('scoring deductions',()=>{assert.equal(scoreToken({mintAuthority:true,freezeAuthority:false,liquidityUsd:1000,top10HolderPct:60,poolAgeHours:0.5}).score,15)});
test('watch diff alerts',()=>{assert.ok(diffWatch({liquidityUsd:100000,mintAuthority:false,freezeAuthority:false,score:90},{liquidityUsd:50000,mintAuthority:true,freezeAuthority:false,score:70}).length>=3)});
