// Synthetic sessions stay in this in-memory Map. They are never added to a player profile.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import * as market from '../game-server/dist/market.js';
const require=createRequire(import.meta.url);
const ts=require('../web-client/node_modules/typescript');
const src=readFileSync(new URL('../web-client/src/market/observations.ts',import.meta.url),'utf8');
const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const db=new Map();
const localStorage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
const start=new Date(2026,0,1,14).getTime();
const day=86400000;
let now=start;
function load(code){
  const exports={};
  runInNewContext(js,{exports,localStorage,URLSearchParams,crypto:{randomUUID},location:{search:'?trial='+code},
    Date:class extends Date {static now(){return now}},window:{addEventListener(){}},require:()=>market});
  return exports;
}
const ordinary=load('');
ordinary.startVisit(300);
ordinary.visit('bakery');
assert.equal(db.size,0);
const item=market.products.get('bread_hot');
const op={type:'buy',item:item.id};
for(const n of [1,2,3,4,5]){
  now=start;
  const first=load(n+'A');
  first.startVisit(100);
  first.browseCatalog();
  first.visit('bakery');
  assert.equal(first.entries(n+'A').length,1);
  first.visit('bakery');
  first.recordOrder(op,100,88,false);
  first.recordSample('sample',item);
  first.visit('');
  first.visit('bakery');
  first.visit('');
  assert.equal(first.report(n).week.used,'待观察');
  first.recordOrder({type:'use',item:item.id,target:'duck'},88,88,false);
  assert.equal(first.report(n).week.used,'是');
  now=start+179000;
  first.finishAction({item,scene:'home',target:'player',lamp:'lamp_warm'});
  first.finishAction({item,scene:'home',target:'duck'});
  assert.equal(first.report(n).dinner,null);
  now=start+(n===5?181:180)*1000;
  first.finishAction({item,scene:'home',target:'duck',lamp:'lamp_warm'});
  assert(!first.report(n).complete);
  first.writeNotes(n,{...first.report(n).host,a:'独立完成'});
  assert.equal(first.report(n).passed,n!==5);
  const second=load(n+'B');
  second.startVisit(100);
  second.finishAction({item,target:'duck',scene:'town'},'hat_leaf');
  assert.equal(second.report(n).picnic,null);
  second.finishAction({item,target:'duck',scene:'town',atCounter:true},'hat_leaf');
  assert.equal(second.report(n).picnic,1);
  now=start+day;
  const again=load(n+'A');
  again.startVisit(88);
  again.visit('toyshop');
  again.recordWallet(88,128);
  if(n===1)again.visit('bakery');
  assert.equal(again.report(n,start+7*day-1).week.returned,'待观察');
  now=start+7*day;
  const w=again.report(n).week;
  assert.equal(w.returned,n===1?'是':'否');
  assert.equal(w.income,40);
  assert.equal(w.net,28);
  assert.equal(w.balance,128);
  assert.equal(w.days,2);
  now++;
  again.visit('bakery');
  again.recordWallet(128,70);
  assert.equal(again.report(n).week.net,28);
  assert.equal(again.report(n).week.returned,n===1?'是':'否');
}
const study=load('1A');
assert.equal(study.slots.map(n=>study.report(n)).filter(r=>r.passed).length,4);
study.writeNotes(4,{...study.report(4).host,a:'求助后完成'});
assert.equal(study.report(4).passed,false);
const base={session:'a',shop:'duckshop',item:'hat_leaf'};
const buy={...base,kind:'buy',time:start,before:100,coins:60};
for(const kind of ['view','tryOn','tryPlace','fail','remove','move']){
  assert.equal(study.measure([buy,{...base,kind,time:start+10}],now).used,'否');
}
for(const kind of ['wear','use','read','place','album']){
  assert.equal(study.measure([buy,{...base,kind,time:start+10}],now).used,'是');
  assert.equal(study.measure([buy,{...base,kind,time:start+day}],now).used,'否');
}
console.log('PASS sandboxed trial logs, two isolated rounds, 180/181, assistance, use vs preview, mature 7-day cohorts and cutoffs');
