// The offline player and SQLite transaction use identical prices and inventory checks.
import catalog from './lookbook.json' with { type:'json' };

import { WAIST_ITEMS, isWaist } from './waist.js';

export type Pool='duck'|'avatar'|'waist';
export type WardrobeOperation =
  | {action:'draw'; pool:Pool; count:1|10; payout?:'coins'|'points'}
  | {action:'equipWaist'; id:string|null}
  | {action:'exchange'; skin:string}
  | {action:'refund'}
  | {action:'read'};
export interface Collection { owned:string[]; points:number; pity:number; equippedWaist?:string|null }
export interface WardrobeRequest {
  id:string;
  operation:WardrobeOperation;
  legacy:string[];
  pity:number;
}
export interface Draw { id:string; isNew:boolean; credit:number }
export interface WardrobeResult extends Collection { coins:number; draws:Draw[] }
export type WardrobeReply = ({ok:true}&WardrobeResult) | {ok:false;error:string};

type Rarity=keyof typeof catalog.gacha_config.duplicate_refund;
const rates=catalog.gacha_config;
const skins:Record<string,Rarity> = {
  ...catalog.skins as Record<string,Rarity>,
  ...Object.fromEntries(WAIST_ITEMS.map(item => [item.id,item.rarity])),
};
const ids=Object.keys(skins);
export function price(skin:string){
  return Object.hasOwn(skins,skin) ? rates.duplicate_refund[skins[skin]]*3 : 0;
}
export function applyOperation(account:Collection,coins:number,request:WardrobeRequest):WardrobeReply{
  const owned=new Set(account.owned);
  const legacy=Array.isArray(request.legacy)?request.legacy:[];
  for(const skin of legacy.slice(0,200)){
    // Legacy imports only cover the original 200 skins. Waist items come from receipts.
    if(typeof skin==='string' && Object.hasOwn(catalog.skins,skin))owned.add(skin);
  }
  let {pity,points}=account;
  const draws:Draw[]=[];
  const op=request.operation;
  let equippedWaist = isWaist(account.equippedWaist) && owned.has(account.equippedWaist)
    ? account.equippedWaist : null;
  if(op.action==='equipWaist'){
    if(op.id !== null && (!isWaist(op.id) || !owned.has(op.id))){
      return {ok:false,error:'请先收集这件腰饰'};
    }
    equippedWaist = op.id;
  }else if(op.action==='exchange'){
    if(typeof op.skin!=='string')return {ok:false,error:'请选择一件装扮'};
    const cost=price(op.skin);
    if(!cost || owned.has(op.skin))return {ok:false,error:'这件装扮已拥有或已下架'};
    if(points<cost)return {ok:false,error:'心愿值不足'};
    points-=cost;
    owned.add(op.skin);
  }else if(op.action==='refund'){
    if(!points)return {ok:false,error:'没有可转回的心愿值'};
    coins+=points;
    points=0;
  }else if(op.action==='draw'){
    if(!['avatar','duck','waist'].includes(op.pool) || ![1,10].includes(op.count))return {ok:false,error:'请选择扭蛋池'};
    const cost=op.count===10?rates.ten_cost:rates.single_cost;
    if(coins<cost)return {ok:false,error:'金币不足'};
    coins-=cost;
    let high=false;
    for(let i=0;i<op.count;i++){
      const r=Math.random();
      pity++;
      let rarity:Rarity;
      if(pity>=rates.pity_ssr_pulls)rarity=r<.25?'UR':'SSR';
      else if(i===9&&!high)rarity=r<.08?'UR':r<.3?'SSR':'SR';
      else rarity=r<.02?'UR':r<.09?'SSR':r<.25?'SR':r<.55?'R':'N';
      if(rarity==='UR'||rarity==='SSR')pity=0;
      if(rarity!=='N'&&rarity!=='R')high=true;
      const options=ids.filter(k=>k.startsWith(op.pool+'_') && skins[k]===rarity);
      if(!options.length)return {ok:false,error:'该奖池暂未开放'};
      const id=options[Math.floor(Math.random()*options.length)];
      const isNew=!owned.has(id);
      const credit=isNew?0:rates.duplicate_refund[rarity];
      if(op.payout==='coins')coins+=credit;
      else points+=credit;
      owned.add(id);
      draws.push({id,isNew,credit});
    }
  }else if(op.action!=='read')return {ok:false,error:'未知兑换方式'};
  return {ok:true,owned:[...owned],coins,points,pity,draws,equippedWaist};
}
