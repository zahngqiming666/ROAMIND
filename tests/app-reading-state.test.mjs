import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadingState} from '../web/app-motion.js';

test('returning from a detail restores the collection position without carrying reading state across identities',()=>{
 const state=createReadingState();assert.equal(state.enter('a','#moments',0).top,0);state.enter('a','#moment/one',837);assert.equal(state.enter('a','#moments',0).top,837);assert.equal(state.enter('b','#moments',837).top,0);assert.equal(state.enter('a','#moments',0).top,0);
});
test('refresh keeps the current position and reading state has a bounded lifetime without storing private text',()=>{
 const state=createReadingState();state.enter('a','#journeys',0);assert.equal(state.enter('a','#journeys',155).top,155);for(let n=0;n<120;n++)state.enter('a','#moment/'+n,n);assert.equal(state.enter('a','#journeys',0).top,0);state.clear();assert.equal(state.enter('a','#moment/119',0).top,0);
});
