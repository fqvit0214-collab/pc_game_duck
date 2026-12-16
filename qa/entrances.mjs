import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
import * as market from '../game-server/dist/market.js';
const require = createRequire(import.meta.url);
const ts = require('../web-client/node_modules/typescript');
const maps = require('../evidence/map-anchors.json').maps;

function load(file, deps = {}, context = {}) {
  const src = readFileSync(new URL('../web-client/src/' + file, import.meta.url),'utf8');
  const {outputText} = ts.transpileModule(src,{fileName:file,compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX
  }});
  const exports = {};
  runInNewContext(outputText,{exports,...context,require(id) {
    assert(Object.hasOwn(deps,id),id);
    return deps[id];
  }});
  return exports;
}
const nav=load('game/pathfinding.ts',{'../constants/catalog':load('constants/catalog.ts')});
const store={sceneMode:'town',activeModal:null,market:market.emptyBag(),setActiveModal(modal,id){
  this.activeModal=modal; this.shopTab=id;
}};
let key;
const game=fn=>fn(store);
game.getState=()=>store;
const stage=()=>({quick:''});
const {MarketControls}=load('market/Controls.tsx',{
  react:{useEffect:fn=>fn(),useState:value=>[value,()=>{}]},
  'react/jsx-runtime':require('../web-client/node_modules/react/jsx-runtime'),
  '../store/useGameStore':{useGameStore:game},'../game/preferences':{useView:fn=>fn({album:false})},
  './session':{...market,useStage:stage},'./market.css':{}
},{window:{addEventListener:(event,handler)=>{if(event==='keydown')key=handler;}},HTMLInputElement:class{}});
function walk(start,dest){
  const route=nav.findSmoothPath(start.x,start.y,dest.x,dest.y);
  assert(route.length>0);
  let prev=start;
  for(const p of route){
    const steps=Math.ceil(Math.hypot(p.x-prev.x,p.y-prev.y)/2);
    for(let i=1;i<=steps;i++){
      const x=prev.x+(p.x-prev.x)*i/steps, y=prev.y+(p.y-prev.y)*i/steps;
      assert(nav.isWalkableWorld(x,y),store.currentMap+' blocked at '+x+','+y);
    }
    prev=p;
  }
  assert.equal(prev.x,dest.x);
  assert.equal(prev.y,dest.y);
  return prev;
}
const buildings=maps.flatMap(m=>m.buildings.map(b=>[m.id,b.id]));
const stations=maps.flatMap(m=>m.stations.filter(s=>[
  '贝壳工坊','蜂蜜铺','蛋糕坊门口','温泉汤屋','雪松小屋','渔具屋','糖坊熬制','枫树屋','奖券亭','气球摊','观测站'
].includes(s.title)).map(s=>[m.id,m.id==='map5' && s.id==='bakery'?'bakery5':s.id]));
assert.deepEqual([...buildings,...stations].sort(),market.stands.map(s=>[s[2],s[0]]).sort());
for(const [id,name,map,x,y] of market.stands){
  const def=maps.find(m=>m.id===map);
  store.currentMap=map;
  nav.rebuildWorldObstacles(def.obstacles,def.ground);
  const target=nav.snapToWalkableWorld(x,y);
  store.localPos=walk(def.spawn,target);
  const button=MarketControls().props.children[0];
  assert.equal(button?.props['data-stand'],id,name);
  for(const [letter,repeat] of [['E',false],['F',true],['f',false]]){
    key({key:letter,repeat,target:{}});
    assert.equal(store.activeModal,letter==='f'?'shop':null);
  }
  assert.equal(store.shopTab,id);
  store.activeModal=null;
  store.localPos=walk(target,def.spawn);
  const far=MarketControls().props.children[0];
  assert.notEqual(far?.props['data-stand'],id);
  store.localPos=walk(def.spawn,target);
  MarketControls().props.children[0].props.onClick();
  assert.equal(store.activeModal,'shop');
  assert.equal(store.shopTab,id);
  assert(market.goods.some(p=>p.stand===store.shopTab));
  store.activeModal=null;
  console.log(map,name,target.x,target.y,'F + click');
}
console.log('PASS 19 storefronts, 57 sampled routes, shortcut and return by pointer');
