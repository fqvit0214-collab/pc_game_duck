import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const ts=require('../web-client/node_modules/typescript');
const src=readFileSync(new URL('../web-client/src/store/useGameStore.ts',import.meta.url),'utf8');
const source=src.slice(src.indexOf('const waistKey ='),src.indexOf('const initialV2 ='));
const storage=new Map();
let reject=false;
const key='duck_town_v2_save_v1';
const state={
  localStorage:{
    getItem:k=>storage.get(k)??null,
    removeItem:k=>storage.delete(k),
    setItem:(k,v)=>{if(reject)throw new Error('quota');storage.set(k,v);}
  },
  V2_SAVE_KEY:key,
  isWaist:k=>k==='waistA',normalizeOutingDucks:id=>[id],
  createDefaultHomeState:()=>({placements:[]}),
  getDefaultHomePlacements:()=>[{id:'knit_rug'}],
  createInitialV2Save:()=>({ownedDucks:['duck_001'],ownedAvatars:['avatar_001'],ownedFurniture:['knit_rug']}),
  window:{dispatchEvent:()=>{}},Event
};
runInNewContext(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,state);
const legacy={coins:90,ownedWaist:['waistA','waistA'],equippedWaist:'waistA',ownedDucks:['duck_001','duck_009'],
  ownedAvatars:['avatar_001','avatar_015'],ownedFurniture:['knit_rug','desk'],home:{placements:[{id:'desk',x:310,y:402}]}};
storage.set(key,JSON.stringify(legacy));
assert.equal(state.loadV2Save('local_study051_1A'),null);
state.commitWardrobe('local_study051_1A',{...legacy,owner:'local_study051_1A',coins:28});
assert.equal(storage.get(key),JSON.stringify(legacy));
assert.equal(state.loadV2Save('local_study051_1A').coins,28);
assert.equal(state.loadV2Save('local_study051_1B'),null);
const first=state.loadV2Save('local-test');
assert.equal(storage.get(key+'.backup'),JSON.stringify(legacy));
assert.equal(first.ownedWaist.length,1);
const payload={...first,owner:'local-test',market:{rev:1,counts:{bread_hot:1}}};
state.commitWardrobe(payload.owner,payload);
const second=state.loadV2Save(payload.owner);
state.commitWardrobe(payload.owner,second);
assert.equal(JSON.stringify(second),JSON.stringify(state.loadV2Save(payload.owner)));
assert.equal(second.home.placements[0].x,310);
assert.equal(second.coins,90);
assert.equal(second.market.counts.bread_hot,1);
assert.equal(state.loadV2Save('other-player'),null);
reject=true;
const saved=storage.get(key+'.local-test');
assert.equal(state.persistV2SaveFromState({...second,initialized:true,user:{id:payload.owner,coins:78}}),false);
assert.equal(storage.get(key+'.local-test'),saved);
console.log('PASS legacy save, owner isolation, two migrations, quota rollback');
