import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as market from '../game-server/dist/market.js';
const require=createRequire(import.meta.url);
const ts=require('../web-client/node_modules/typescript');
const {create}=require('../web-client/node_modules/zustand');
const paths='../web-client/src/';
let time=0,calls=0,release;
const game={
  market:market.emptyBag(),marketBusy:false,marketPending:false,
  setActiveModal(){},activeModal:null,sceneMode:'town',currentMap:'town',soundEnabled:false,
  marketAction(intent){
    calls++;
    assert.equal(intent.type,'use');
    return new Promise(resolve=>{release=ok=>{
      assert(release,'each server acknowledgement can only be delivered once');
      release=undefined;
      if(ok)game.market.counts[intent.item]--;
      resolve(ok);
    }});
  }
};
const mocks={
  './observations':{finishAction(){},recordSample(){}},
  'zustand':{create},
  '../store/useGameStore':{useGameStore:{getState:()=>game}},
  '../constants/catalogV2':{FURNITURE_V2_MAP:{}},
  '../../../game-server/src/market':market,
  '../utils/audio':{playSound(){},playTone(){}}
};
function compile(file,options={}){
  const src=readFileSync(new URL(paths+file,import.meta.url),'utf8');
  const {outputText}=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exports={};
  runInNewContext(outputText,{exports,performance:{now:()=>time},require:id=>mocks[id],...options});
  return exports;
}
const {tick,pose,startAction,useStage,stopAction}=compile('market/session.ts');
const bread=market.products.get('bread_hot');
function begin(){
  game.market.counts[bread.id]=1;
  time=calls=0;
  startAction(bread,'duck');
}
for(const fps of [15,30,60]){
  begin();
  for(let i=0;i<fps*3;i++){
    time=i*1000/fps;
    const a=tick(time);
    if(a?.phase==='waiting'){
      assert.equal(a.frame,22);
      assert.equal(tick(time+2100).frame,22);
      release(true);
      await new Promise(resolve=>setImmediate(resolve));
    }
  }
  assert.equal(game.market.counts[bread.id],0);
  assert.equal(calls,1);
  assert.equal(useStage.getState().action,null);
}
begin();time=500;tick(time);tick(time,true);
assert.equal(game.market.counts[bread.id],1);
assert.equal(calls,0);
begin();time=1300;
assert.equal(tick(time).frame,22);
stopAction();release(true);await new Promise(resolve=>setImmediate(resolve));
assert.equal(useStage.getState().action,null);
assert.equal(game.market.counts[bread.id],0);
begin();time=760;tick(time);release(false);await new Promise(resolve=>setImmediate(resolve));
assert.equal(game.market.counts[bread.id],1);
assert.equal(useStage.getState().action,null);
assert.equal(pose(22).open,1);
assert.equal(pose(24).open,0);
assert.equal(pose(46).open,0);
assert.equal(pose(59).swallow,1);
console.log('PASS real action timeline 15/30/60, interruption, refusal, delay and skipped frames');
