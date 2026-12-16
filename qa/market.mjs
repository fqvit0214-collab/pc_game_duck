import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {stands,goods,edible,wearable,placeable,products,emptyBag,transact} from '../game-server/dist/market.js';
process.env.DUCK_TOWN_DB_PATH=resolve('qa/market-test.sqlite');
const db=await import('../game-server/dist/db.js');
const checked=[];
const purchase=p=>({type:'buy',item:p.id,stand:p.stand,price:p.price,pose:1,sky:2});
const slot={x:475,y:595,turn:1};
const route=(name,initial=300)=>{
  const owner=db.createGuestUser(name);
  if(initial!==owner.coins)db.adjustUserCoins(owner.id,initial-owner.coins,0);
  const snapshot=()=>db.marketRequest(owner.id);
  const send=order=>db.marketRequest(owner.id,order);
  const order=intent=>({id:randomUUID(),rev:snapshot().bag.rev,intent});
  const go=(intent,ok=true)=>{
    const start=snapshot();
    const request=order(intent);
    const receipt=send(request);
    assert.equal(receipt.ok,ok,receipt.message);
    assert.equal(receipt.bag.rev,start.bag.rev+Number(ok));
    assert.deepEqual(receipt,send(request),'same order must not apply twice');
    assert.deepEqual(snapshot().bag,receipt.bag);
    assert.deepEqual(snapshot().wallet,receipt.wallet);
    if(!ok)assert.deepEqual(snapshot(),start,'no partial mutations');
    return receipt;
  };
  return {owner,order,snapshot,send,go};
};
try{
  assert.equal(stands.length,new Set(stands.map(s=>s[0])).size);
  assert.equal(new Set(stands.map(s=>s[2])).size,10);
  assert.equal(products.size,goods.length);
  for(const [id,name,map] of stands){
    const shelf=goods.filter(p=>p.stand===id);
    assert(shelf.length>0);
    for(const p of shelf){
      const {snapshot,go,owner}=route('旅客');
      const item=p.id;
      const start=snapshot();
      const after=go(purchase(p));
      assert.equal(after.wallet.coins,start.wallet.coins-p.price);
      assert.equal(after.wallet.mood,start.wallet.mood);
      assert.equal(after.bag.counts[item],1);
      if(edible(p)){
        go({type:'use',item,target:'duck'});
        assert.equal(snapshot().bag.counts[item],0);
        go({type:'use',item,target:'duck'},false);
        go(purchase(p));
        go({type:'use',item,target:'player'});
      }else if(wearable(p)){
        go(purchase(p),false);
        go({type:'wear',item,on:true});
        assert.equal(snapshot().bag.worn[p.kind],item);
        go({type:'wear',item,on:false});
      }else if(placeable(p)){
        go({type:'place',item,spot:{...slot,x:550}},false);
        go({type:'place',item,spot:slot});
        if(p.kind==='lamp'){
          go({type:'power',item,on:true});
          assert.equal(snapshot().bag.lit[item],true);
        }
        go({type:'place',item,spot:{...slot,x:400,turn:3}});
        go({type:'store',item});
        assert.equal(snapshot().bag.room[item],undefined);
        assert.equal(snapshot().bag.counts[item],1);
      }else if(p.kind==='photo'){
        assert.equal(snapshot().bag.prints[0].sky,2);
        assert.equal(snapshot().bag.prints[0].avatar,owner.avatar_id);
      }else if(p.kind==='read'){
        go({type:'page',item,page:2});
        assert.equal(snapshot().bag.page,2);
      }else{
        go({type:'use',item,target:'player'});
        go({type:'use',item,target:'player'});
        assert.equal(snapshot().bag.used[item],2);
      }
      checked.push(item);
    }
    console.log(map,name,shelf.length);
  }
  const bread=purchase(products.get('bread_hot')),lamp=purchase(products.get('lamp_warm')),cap=purchase(products.get('hat_leaf'));
  const a=route('暖灯',100);
  assert.equal(a.snapshot().wallet.coins,100);
  const first=a.order(bread),conflict=a.order(cap);
  assert.equal(a.send(first).wallet.coins,88);
  assert.equal(a.send(conflict).ok,false);
  assert.equal(a.go(lamp).wallet.coins,28);
  assert.equal(a.send(first).wallet.coins,28);
  assert.throws(()=>a.send({...first,intent:cap}));
  assert.match(a.go(cap,false).message,/12/);
  a.go({type:'place',item:lamp.item,spot:slot});
  a.go({type:'power',item:lamp.item,on:true});
  a.go({type:'use',item:bread.item,target:'duck'});
  const b=route('新帽',100);
  b.go(cap);
  b.go({type:'wear',item:cap.item,on:true});
  b.go(bread);
  assert.equal(b.go({type:'use',item:bread.item,target:'player'}).wallet.coins,48);
  const f=route('背包');
  f.go({...bread,price:2},false);
  for(let i=0;i<20;i++)f.go(bread);
  f.go(bread,false);
  const h=route('冲突');
  h.go(lamp);
  h.go(purchase(products.get('tulip')));
  h.go({type:'place',item:lamp.item,spot:slot});
  h.go({type:'place',item:'tulip',spot:slot},false);
  const stale=h.order({type:'store',item:lamp.item});
  h.go({type:'power',item:lamp.item,on:true});
  assert.equal(h.send(stale).ok,false);
  assert.deepEqual(h.snapshot().bag.room.lamp_warm,slot);
  const dbCopy=await import('../game-server/dist/db.js?other');
  assert.deepEqual(dbCopy.marketRequest(a.owner.id),a.snapshot());
  assert.deepEqual(dbCopy.marketRequest(b.owner.id),b.snapshot());
  dbCopy.closeDatabase();
  for(const hz of [15,30,60]){
    let count=0,rev=0,bag=emptyBag(),wallet={coins:100,hunger:25,mood:30,avatar_id:'a',duck_id:'d'};
    const paid=transact(wallet,bag,{intent:bread,id:'buy',rev:rev++});
    bag=paid.bag;
    let before=-1;
    for(let i=0;i<=hz*3;i++){
      const f=i*30/hz;
      if(before<22&&f>=22){
        const consume=transact({...wallet,...paid.wallet},bag,{id:'eat',rev:rev++,intent:{type:'use',item:bread.item,target:'duck'}});
        bag=consume.bag;
        count++;
      }
      before=f;
    }
    assert.equal(count,1);assert.equal(bag.counts.bread_hot,0);
  }
  console.log('PASS',checked.length,'products',stands.length,'stores | 2 routes | storage, conflict, retry, prices, limit');
}finally{
  db.closeDatabase();
}
