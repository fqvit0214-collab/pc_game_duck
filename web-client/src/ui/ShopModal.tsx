import {useEffect,useRef,useState} from 'react';
import {useGameStore} from '../store/useGameStore';
import {playSound,playTone} from '../utils/audio';
import {drawSample} from '../market/paint';
import {recordSample,visit} from '../market/observations';
import {
  useStage,edible,wearable,placeable,repeatable,startAction,beginPlace,goods,stands,
  type Product,type Print,type Kind,type Stand
} from '../market/session';

const greetings: Record<Stand, [string,string]> = {
  bakery:['捏捏看，刚出炉的！','上次的面包松软吗？这回试试脆皮。'],
  toyshop:['拧拧发条，看小鸭踏步。','带发条鸭和星星鸭一起跳舞吧。'],
  duckshop:['小夜灯可以先试亮。','来照镜子，试试搭一条围巾。'],
  arcade:['玩累了就歇一歇吧。','上次的爆米花香吗？再来一局吧！'],
  m2_tea:['听，杯里有冰块。','团子配冰茶，尝尝这一对？'],
  m2_swinghouse:['花瓣很轻，碰一碰吧。','回家轻点花朵，它会跟你打招呼。'],
  m3_barn:['玉米还热着呢。','磨坊的小麦卷也刚出炉。'],
  m3_mill:['向日葵开到窗边啦。','把向日葵摆到夜灯边试试。'],
  craft:['今晚带一点海色回家吧。','潮音铃和海灯，都是浅海的颜色。'],
  bakery5:['我把草莓藏在奶油上了。','隔壁的暖蜜水很配这块蛋糕。'],
  honey:['吹一吹再喝哦。','试过用它配枫糖松饼吗？'],
  inn:['暖暖胃再去泡汤吧。','喝一口牛奶，去雪松小屋挑条围巾吧。'],
  cabin:['试试这条雪莓色的围巾。','它和新芽帽的颜色很搭。'],
  gear:['灯里像藏着萤火虫。','和海灯并排摆，看看两道光。'],
  boil:['尝尝松饼的焦糖脆边。','带一份松饼去枫树屋读故事吧。'],
  tree:['翻开看看是谁寄来的信。','松鼠还在树下等回信。'],
  tickets:['给小鸭上一点发条。','把另一只发条鸭也带回家吧。'],
  balloon:['挑个颜色，让它飞起来。','今天想放飞哪一种颜色？'],
  dome:['换一片天空，摆个姿势吧。','换上新搭配，给相册再添一张。']
};

const tryText:Record<Kind,string>={
  hat:'试戴小帽',neck:'试戴围巾',bell:'试戴铃铛',drink:'摇一摇',eat:'捏一捏',
  lamp:'试亮夜灯',windup:'拧发条',plant:'轻碰花朵',spin:'转风车',bubble:'吹泡泡',
  balloon:'牵气球',read:'试读一页',photo:'换个姿势'
};
const category=(item:Product)=>edible(item)?'食物':wearable(item)?'穿戴':placeable(item)?'装饰':'玩乐';
const stories=[
  '松鼠寄来一封信，信里夹着半片枫叶。它在等谁呢？',
  '鸭鸭沿着小河走，在桥边捡到另外半片。两片合起来，正好是一颗心。',
  '鸭鸭把小小的心装进信封。下一个秋天，我们再一起看枫叶。'
];
const skies=['极光湖','晚霞','晴空'];
const poses=['微笑','招手','坐下'];
function Display({item,view,trial,pulse,page}:{item:Product;view:Print;trial:boolean;pulse:number;page:number}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const signature=JSON.stringify(view);
  useEffect(()=>{
    const ctx=canvas.current?.getContext('2d');
    if(!ctx)return;
    ctx.setTransform(2,0,0,2,0,0);
    const start=performance.now();
    let handle=0;
    const update=()=>{
      const ms=pulse?performance.now()-start:2600;
      drawSample(ctx,item,view,ms,trial,page);
      if(ms<2450)handle=requestAnimationFrame(update);
    };
    update();
    return ()=>cancelAnimationFrame(handle);
  },[item,signature,trial,pulse,page]);
  return <canvas ref={canvas} width="800" height="420" aria-label={item.name+'预览'}/>;
}

export function ShopModal(){
  const user=useGameStore(s=>s.user);
  const bag=useGameStore(s=>s.market);
  const shop=useGameStore(s=>s.shopTab);
  const busy=useGameStore(s=>s.marketBusy);
  const pending=useGameStore(s=>s.marketPending);
  const switchTab=useGameStore(s=>s.setShopTab);
  const setModal=useGameStore(s=>s.setActiveModal);
  const commit=useGameStore(s=>s.marketAction);
  const [chosen,choose]=useState('');
  const [bought,setBought]=useState('');
  const [trial,setTrial]=useState(false);
  const [pulse,setPulse]=useState(0);
  const [filter,setFilter]=useState('全部');
  const [pose,setPose]=useState(0);
  const [sky,setSky]=useState(0);
  const [print,setPrint]=useState(-1);
  const [book,setBook]=useState(false);
  const [query,setQuery]=useState('');
  const locator=useRef<HTMLButtonElement>(null);
  const lock=useRef(false);
  const inBag=shop==='bag';
  const stand=stands.find(s=>s[0]===shop);
  const inventory=goods.filter(p=>bag.counts[p.id]>0);
  const shelf=inBag?inventory.filter(p=>filter==='全部'||category(p)===filter):goods.filter(p=>p.stand===shop);
  const item=shelf.find(p=>p.id===chosen)??shelf[0];
  const qty=item?bag.counts[item.id]||0:0;
  const owned=qty>0;
  const receipt=!!item&&bought===item.id;
  const active=!!item&&wearable(item)&&bag.worn[item.kind]===item.id;
  const wantTrial=!!item&&wearable(item)&&trial;
  const printIndex=print<0?bag.prints.length-1:print;
  const photo=!!item&&item.kind==='photo';
  const showPrint=photo&&(inBag||receipt)&&owned;
  const view:Print=showPrint?bag.prints[printIndex]:{
    avatar:user.avatar_id,duck:user.duck_id,pose,sky,...bag.worn,...(wantTrial?{[item.kind]:item.id}:{})
  };
  const price=item?.price??0;
  const left=user.coins-price;
  const canBuy=item&&!inBag&&!receipt&&(!owned||repeatable(item));
  const max=qty>=20;
  function reset(){
    setBought('');setTrial(false);setPulse(0);setBook(false);setPrint(-1);
  }
  function select(id:string){
    if (id && !inBag) visit(shop);
    reset();choose(id);playSound('click_pop');
  }
  function close(){setModal(null);}
  useEffect(()=>{
    locator.current?.scrollIntoView({block:'nearest',inline:'nearest'});
  },[shop,query]);
  useEffect(()=>{
    if (item) recordSample('view',item,inBag?'bag':'shop');
  },[shop,item]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close();};
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  },[]);
  function preview(){
    if(!item||showPrint)return;
    if(!inBag)visit(shop);
    recordSample(wearable(item)?'tryOn':'sample',item,trial&&wearable(item)?'restore':'preview');
    if(photo)setPose((pose+1)%3);
    setTrial(item.kind==='lamp'||wearable(item)?!trial:true);
    setPulse(n=>n+1);
    if(useGameStore.getState().soundEnabled){
      playTone(item.kind==='bell'?1130:item.kind==='drink'?875:490,.15,'triangle',.065,item.kind==='drink'?440:700);
    }
  }
  async function purchase(){
    if(!canBuy||lock.current||busy||left<0||max)return;
    visit(item.stand);
    lock.current=true;
    try{
      const ok=await commit({type:'buy',item:item.id,price,stand:item.stand,pose,sky},bag.rev);
      if(!ok){setTrial(false);return;}
      setBought(item.id);setTrial(false);setPulse(0);
      if(edible(item))useStage.setState({quick:item.id});
    }finally{lock.current=false;}
  }
  function useButtons(p:Product){
    if(edible(p))return <>
      <button className="mk-primary" data-testid="eat-player" onClick={()=>startAction(p,'player')}>{p.kind==='drink'?'自己喝':'自己吃'}</button>
      <button data-testid="eat-duck" onClick={()=>startAction(p,'duck',receipt&&!inBag)}>喂鸭鸭</button>
      {receipt&&<button data-testid="to-go" onClick={close}>打包带走</button>}
    </>;
    if(wearable(p))return <button data-testid="wear" className="mk-primary" onClick={async()=>{
      if(await commit({type:'wear',item:p.id,on:!active})){playSound('click_pop');close();}
    }}>{active?'摘下':'戴上'}</button>;
    if(placeable(p))return <button data-testid="place" className="mk-primary" onClick={()=>{
      if(!bag.room[p.id]){beginPlace(p);return;}
      const s=useGameStore.getState();
      close();s.setSceneMode('home');if(s.decorateMode)s.toggleDecorateMode();
      useStage.setState({selected:p.id,preview:null,shake:{id:p.id,at:performance.now()}});
    }}>{bag.room[p.id]?'查看位置':'去布置'}</button>;
    if(p.kind==='read')return book?<>{[0,1,2].map(n=><button key={n} className={bag.page===n?'mk-primary':''} onClick={()=>void commit({type:'page',item:p.id,page:n})}>第 {n+1} 页</button>)}</>:
      <button className="mk-primary" data-testid="read" onClick={()=>{recordSample('read',p,String(bag.page+1));setBook(true);}}>读到第 {bag.page+1} 页 · 继续读</button>;
    if(p.kind==='photo')return showPrint?<button onClick={()=>setPrint((printIndex+1)%bag.prints.length)}>合影 {printIndex+1} / {bag.prints.length} · 下一张</button>:null;
    return <button className="mk-primary" data-testid="play" onClick={()=>startAction(p,'player')}>拿出来玩</button>;
  }
  const found=stands.filter(s=>(s[1]+s[6]).includes(query.trim())||goods.some(p=>p.stand===s[0]&&p.name.includes(query.trim())));
  const returning = shelf.some(p => bag.counts[p.id] || bag.used[p.id]);
  let welcome = shop==='bag'?'':greetings[shop][returning ? 1 : 0];
  if(shop==='bakery' && bag.worn.hat) welcome='今天的小帽真衬你！';
  if(shop==='tree' && bag.page>0) welcome=bag.page===1?'原来另一半枫叶在桥边！':'松鼠收到那颗小小的心了吗？';
  if(shop==='m3_mill' && bag.worn.hat) welcome='来看看和帽子相衬的向日葵。';
  return <div className="mk-shade" data-testid="modal-shop" onPointerDown={e=>{if(e.target===e.currentTarget)close()}}>
    <section className="mk-shop" role="dialog" aria-label="旅行商店" aria-modal="true">
      <header><div><b>{inBag?'我的背包':'小镇商店'}</b><span className="mk-vitals"> 饱食 {user.hunger}　心情 {user.mood}</span></div>
        <div className="mk-row">
          <strong className="mk-money"><img src="assets/items/item_gold_coin.png" alt="金币"/><span data-testid="shop-coins">{user.coins}</span></strong>
          <button data-testid="toggle-bag" disabled={busy} onClick={()=>{select('');setFilter('全部');switchTab(inBag?'bakery':'bag');setQuery('')}}>{inBag?'逛街':'背包'} {!inBag&&inventory.length||''}</button>
          <button data-testid="close-modal" aria-label="关闭" onClick={close}>×</button>
        </div>
      </header>
      <div className="mk-body">
        <aside>
          {inBag?['全部','食物','装饰','穿戴','玩乐'].map((f,i)=><button key={f} aria-pressed={filter===f} onClick={()=>{select('');setFilter(f);}}>{['🎒','🥐','🏠','🧣','🎈'][i]} {f}</button>):<>
            <input placeholder="搜店铺或商品" aria-label="搜店铺或商品" value={query} onChange={e=>setQuery(e.target.value)}/>
            {found.map(s=><button type="button" ref={s[0]===shop?locator:undefined} data-testid={'shop-tab-'+s[0]} key={s[0]} aria-pressed={shop===s[0]} disabled={busy}
              onClick={()=>{visit(s[0]);select('');switchTab(s[0]);setQuery('');}}>
              <span>{s[5]}</span>{s[1]}
            </button>)}
            {!found.length&&<small>换个词找找看</small>}
          </>}
        </aside>
        <div className="mk-content">
          <div className="mk-head">
            <div><h2>{inBag?filter:stand?.[1]}</h2> {!inBag&&<small>{stand?.[6]}</small>}</div>
            {shop==='duckshop'&&<button onClick={()=>setModal('duck')}>更换鸭鸭</button>}
            {shop==='arcade'&&<button onClick={()=>setModal('minigame')}>玩游戏赚金币</button>}
            {pending&&<button disabled={busy} onClick={()=>void commit()}>核对上次操作</button>}
            {welcome&&<small>{welcome}</small>}
          </div>
          {item?<div className="mk-layout">
            <div className="mk-list">
              {shelf.map(p=><button key={p.id} disabled={busy} className="mk-line" aria-pressed={p.id===item.id} data-testid={'shop-item-'+p.id} onClick={()=>select(p.id)}>
                <span className="mk-symbol" style={{background:p.color+'28'}}>{p.icon}</span>
                <span><strong>{p.name}</strong><small>{inBag?(bag.room[p.id]?'已摆放':wearable(p)&&bag.worn[p.kind]===p.id?'佩戴中':'持有 × '+bag.counts[p.id]):!repeatable(p)&&bag.counts[p.id]?'已拥有':p.price+' 金币'}</small></span>
              </button>)}
            </div>
            <article className="mk-detail">
              <button className="mk-scene" disabled={showPrint} aria-label="预览商品" onClick={preview}>
                <Display item={item} view={view} trial={trial||book} pulse={pulse} page={book?bag.page:0}/>
                {receipt && edible(item) && <span key={item.id} className="mk-delivery" aria-hidden="true">🛍️</span>}
              </button>
              <div className="mk-caption">
                <h3>{item.name} {receipt&&<small>✓ 已收入背包</small>}</h3>
                <p>{book?stories[bag.page]:trial&&item.kind==='read'?stories[0]:showPrint?skies[view.sky]+' · '+poses[view.pose]:item.desc}</p>
                {!book&&!showPrint&&<div className="mk-row">
                  <button data-testid="try-item" className="mk-try" onClick={preview}>{wantTrial?'还原造型':trial&&item.kind==='lamp'?'关掉样灯':tryText[item.kind]}</button>
                  {photo&&<button onClick={()=>setSky((sky+1)%3)}>换背景 · {skies[sky]}</button>}
                  {edible(item)&&<small>饱食 +{item.hunger}　心情 +{item.mood}</small>}
                </div>}
                <fieldset className="mk-row mk-bottom" disabled={busy||pending}>
                  {canBuy?<><button className="mk-primary" data-testid={'btn-buy-'+item.id} disabled={left<0||max} onClick={()=>void purchase()}>
                    {busy?'正在核对…':max?'背包已满':left<0?'还差 '+(-left)+' 金币':'花 '+price+' 金币购买'}
                  </button>
                  {left>=0&&!max?<small>买后剩 {left}</small>:left<0&&<button onClick={()=>setModal('minigame')}>赚金币</button>}
                  {owned&&<button onClick={()=>{choose(item.id);setFilter('全部');switchTab('bag');}}>使用已有</button>}</>:<>
                    {useButtons(item)}
                    {receipt&&!edible(item)&&<button onClick={close}>稍后使用</button>}
                    {receipt&&repeatable(item)&&<button onClick={()=>select(item.id)}>再选一份</button>}
                  </>}
                </fieldset>
              </div>
            </article>
          </div>:<div className="mk-empty"><strong>这里还没有物品</strong><button className="mk-primary" onClick={()=>{select('');switchTab('bakery');}}>去烘焙屋</button></div>}
        </div>
      </div>
    </section>
  </div>;
}
