import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
import * as market from '../game-server/dist/market.js';
const require=createRequire(import.meta.url);
const ts=require('../web-client/node_modules/typescript');
const THREE=require('../web-client/node_modules/three');
function compile(path,deps,extra=''){
  const src=readFileSync(new URL('../web-client/src/market/'+path+'.ts',import.meta.url),'utf8');
  const {outputText}=ts.transpileModule(src+extra,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exports={};
  runInNewContext(outputText,{exports,require:id=>deps[id]});
  return exports;
}
const session=compile('session',{'zustand':require('../web-client/node_modules/zustand'),
  '../../../game-server/src/market':market,'./observations':{},'../store/useGameStore':{},'../utils/audio':{},'../constants/catalogV2':{}});
const {makeProp,discard}=compile('props3d',{three:THREE,'./session':session,'../store/useGameStore':{}},'\nexport {makeProp,discard};');
let cases=0;
for(const item of market.goods.filter(i=>market.edible(i)||['spin','balloon','bubble'].includes(i.kind))){
  const {group,animate}=makeProp({item});
  const held=group.children[0];
  let allocated=0,released=0;
  group.traverse(o=>{
    if(!o.isMesh)return;
    allocated+=2;
    o.geometry.addEventListener('dispose',()=>released++);
    o.material.addEventListener('dispose',()=>released++);
  });
  assert(allocated>0);
  for(let f=0;f<72;f++){
    for(const run of animate)run(f);
    group.updateMatrixWorld();
    group.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite),item.id+' '+f));
    if(item.kind==='eat'){
      assert.equal(held.children[0].visible,f<24);
      assert.equal(held.children[1].visible,f>=24&&f<46);
    }
    if(item.kind==='drink'){
      assert.equal(held.visible,f<53);
      if(f===46)assert(held.children[0].scale.y<.08);
    }
  }
  discard(group);
  assert.equal(released,allocated);
  assert.equal(group.children.length,0);
  cases++;
}
console.log('PASS',cases,'held props x 72 frames: mesh transforms, bite and cup visibility, geometry/material disposal');
