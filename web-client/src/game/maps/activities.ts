import { recipes, fishNames, symbols, shells, shellName, stamp, type Passport } from './passport';

type Response = { text:string; kind?:string; duration?:number };
function doAction(text:string,kind='nod',duration=1500): Response {
  return {text,kind,duration};
}
function refuse(text:string):Response {return {text};}

function coast(p:Passport,id:string,storm:boolean) {
  if(id==='basket'){
    p.basket=true;
    return doAction('拾贝篮带好啦！鸭鸭会帮你找五种贝壳。');
  }
  if(id==='castle'){
    p.sand=p.sand%3+1;
    return doAction(['打好沙堡地基','两座小塔建好啦','小旗升起，沙堡完工！'][p.sand-1],'bounce');
  }
  if(id==='tower')return doAction('站在塔前，长按左键拖动，看看海上日落。','photo',0);
  if(!p.basket)return refuse('先找救生员领一只拾贝篮。');
  if(id.startsWith('shell')||id==='shelter'){
    if(storm&&id!=='shelter')return refuse('雷暴中，请去伞下翻漂流篮。');
    if(!storm&&id==='shelter')return doAction('撑开海风伞，和鸭鸭拍张照吧！','photo',0);
    if(p.shells.length>=5)return refuse('已经收齐五种花纹啦，去贝壳工坊吧！');
    if(p.shells.includes(id))return refuse('这枚贝壳已经捡过啦。');
    const item = id === 'shelter' ? shells.find(s => !p.shells.includes(s.id))?.id : id;
    if (!item || !shells.some(s => s.id === item)) return refuse('看看海边其他地方吧。');
    p.shells.push(item);
    return doAction('鸭鸭啄出了一枚'+shellName(item)+'！ '+p.shells.length+' / 5','dig',1400);
  }
  if(id==='surf')return storm?refuse('雷暴中，鸭鸭先留在岸上。'):doAction('跟着浪花游一圈，等鸭鸭叼回贝壳！','wave',4800);
  if(p.shells.length<5)return refuse('贝壳还差 '+(5-p.shells.length)+' 枚。');
  if(!p.wave&&!storm)return refuse('带着贝壳到浅滩追一次浪吧！');
  stamp(p,'map4');
  return doAction('匠人串好了五色贝壳，在落日下合影吧！','photo',0);
}

function bakery(p:Passport,id:string,now:number) {
  if(id.startsWith('bounce'))return doAction('鸭队，跟着跳！','bounce',3100);
  const cake=recipes[p.orders%3];
  if(id==='order'){
    if(p.baking!=='idle')return refuse('已有一份'+cake+'的订单在制作中。');
    p.baking='order';
    return doAction('绵绵点了一份'+cake+'，请到东边领蜂蜜。');
  }
  if(p.baking==='idle')return refuse('请先到订单板接单。');
  if(id==='honey'||id==='shop'){
    if(p.baking!=='order')return refuse('这份蜂蜜已经领过了。');
    p.baking='mixed';return doAction('蜂蜜和配料齐了，去西边的烤箱。');
  }
  if(id==='oven'||id==='bakery'){
    if(p.baking==='mixed'){
      p.baking='oven';p.bakedAt=now+30000;
      return doAction('烤箱启动，30 秒后回来取货。','guard',3200);
    }
    if(p.baking==='oven'){
      if(now<p.bakedAt)return refuse('还需烘烤 '+Math.ceil((p.bakedAt-now)/1000)+' 秒。');
      p.baking='ready';return doAction('叮咚！'+cake+'出炉，去喷泉送餐吧。','bounce',1600);
    }
    return refuse(p.baking==='ready'?'甜点在手，去喷泉吧。':'还需要一罐蜂蜜。');
  }
  if(id==='pack')return doAction(p.baking==='ready'?cake+'包好了，丝带打个蝴蝶结。':'出炉后可以在这里打包。');
  if(p.baking!=='ready')return refuse('等烤好甜点再来交付吧。');
  p.baking='idle';p.orders++;p.bakedAt=0;
  stamp(p,'map5');
  return doAction('送出'+cake+'！完成第 '+p.orders+' 单。','serve',2400);
}

function snow(p:Passport,id:string,storm:boolean) {
  if(id==='sculpt'||id==='manager')return doAction('先堆雪人，再挑一处木阶泡汤，最后去汤屋。');
  if(id==='snow'){
    if(p.snow===3)return doAction('雪人戴着红围巾，来合影吧！','photo',0);
    p.snow++;
    return doAction(['滚好了圆滚滚的雪球！','装好胡萝卜鼻子！','围好红围巾，雪人完成！'][p.snow-1],'bounce');
  }
  if(id==='inn'){
    if(!p.rested||p.snow<3)return refuse('先堆好雪人，再休息十秒钟。');
    stamp(p,'map6');return doAction('暖汤之旅完成，来一张雪景合影吧。','photo',0);
  }
  if(p.snow<3)return refuse('先和雪雕师一起堆好雪人。');
  if(storm&&id.startsWith('bath'))return refuse('雷暴中，请移步小屋炉边。');
  return doAction(id.startsWith('bath')?'鸭鸭下水啦！停留 10 秒完成泡汤。':'围着炉火取暖，停留 10 秒。','rest',10000);
}

function marsh(p:Passport,id:string,storm:boolean) {
  if(id.startsWith('lamp')){
    if(!p.lamps.includes(id))p.lamps.push(id);
    return doAction('桥灯亮了 '+p.lamps.length+' / 6 盏。','shine');
  }
  if(id==='gear'){
    if(!storm)return doAction('东、中、西三个钓台，各有一种鱼。');
    p.silhouette=true;
    return doAction('屋里找到了鱼影图，去给守萤人看看。');
  }
  if(id==='fisher'||id==='flute')return doAction(id==='flute'?'吹响苇笛，萤火虫在水上跳舞。':'抛竿后等第二圈水纹亮起再收竿。','shine');
  if(id.startsWith('fish')){
    if(storm)return refuse('雷暴时收竿，到渔具屋辨认鱼影吧。');
    if(p.lamps.length<2)return refuse('先点亮至少两盏桥灯。');
    return doAction('看浮漂，第二道水纹出现时收竿！','fishing',3850);
  }
  if(id==='keeper'){
    if(!p.silhouette&&!p.fish.length)return refuse('先钓到鱼，或雷暴时在渔具屋找鱼影。');
    p.identified=true;
    return doAction('辨认成功！去北边的观萤塔盖章。','shine');
  }
  if(!p.identified)return refuse('守萤人可以帮你辨认鱼种。');
  stamp(p,'map7');return doAction('萤灯亮起，夜钓图鉴已记录 '+p.fish.length+' 种鱼。','photo',0);
}
function forest(p:Passport,id:string,now:number) {
  if(id==='leaf')return doAction('看见露出来的小尾巴了吗？','hide',3400);
  if(id==='mushroom'||id==='swing')return doAction('跟着枫叶飞！',id==='swing'?'swing':'bounce',3200);
  if(id==='trail'||id==='witch'){
    p.trail=true;return doAction('树根周围有四只桶，任选两只接糖汁。');
  }
  if(!p.trail)return refuse('先看看松鼠留下的路标。');
  if(id.startsWith('tap')){
    if(p.buckets.includes(id))return refuse('这只桶已经收过了。');
    if(!p.filling[id]){
      if(p.buckets.length+Object.keys(p.filling).length>=2)return refuse('两只桶已够用。');
      p.filling[id]=now+10000;
      return doAction('糖汁开始滴落，10 秒后收取。');
    }
    if(now<p.filling[id])return refuse('糖桶还没满，还需 '+Math.ceil((p.filling[id]-now)/1000)+' 秒。');
    delete p.filling[id];p.buckets.push(id);
    return doAction('接到枫糖汁 '+p.buckets.length+' / 2 桶。','dig');
  }
  if(id==='boil'){
    if(p.buckets.length<2)return refuse('要从两只不同的糖桶收取糖汁。');
    if(!p.syrupAt){
      p.syrupAt=now+30000;
      return doAction('开始熬糖，30 秒后回来吧！');
    }
    if(now<p.syrupAt)return refuse('糖浆还在冒泡，先和鸭鸭玩吧。');
    if(p.sugar)return refuse('带枫糖去树屋分给大家吧。');
    p.sugar=true;return doAction('枫糖块出锅了！','serve');
  }
  if(!p.sugar)return refuse('树屋的朋友们正等着枫糖呢。');
  stamp(p,'map8');return doAction('鸭鸭把枫糖分给了大家。','photo',0);
}
function cloud(p:Passport,id:string,storm:boolean) {
  if(id==='host'){p.ticket=true;return doAction('收好票根，木马和摩天轮各坐一遍。');}
  if(id==='bounce2')return doAction('跳上云端！','bounce',3000);
  if(id==='artist'||id==='balloon'){p.balloon=p.balloon%8+1;return doAction('新气球会跟着你，点气球摊可换色。');}
  if(id==='overlook')return doAction('来一张云海合影吧！','photo',0);
  if(!p.ticket)return refuse('请先找主持人领票根。');
  if(id==='tickets'){
    if(p.rides.length<2)return refuse('票根上的两种印记还没集齐。');
    stamp(p,'map9');return doAction('领取云朵邮戳！','photo',0);
  }
  if(storm)return refuse('雷暴中暂停发车，云桥与回镇通道开放。');
  return doAction('出发啦！可长按左键看风景，移动即可下车。',id,id==='wheel'?10000:7000);
}

function lake(p:Passport,id:string,storm:boolean) {
  if(id==='stars'||id==='scholar'){
    p.stars=true;return doAction('水晶各有一声，按你喜欢的顺序点亮它们。','shine');
  }
  const missing=symbols.filter((s,i)=>!p.notes.includes('tone'+i));
  if(!p.stars)return refuse('先去星屑坪学习水晶音。');
  if(id.startsWith('tone')){
    if(!p.notes.includes(id))p.notes.push(id);
    return doAction('「'+symbols[Number(id.slice(4))]+'」 共鸣 · '+p.notes.length+' / 8','chime',1100);
  }
  if(missing.length)return refuse('尚未响起的图形：'+missing.join('、'));
  if(id==='guard'||id==='cave')return doAction('所有水晶已经点亮，去放灯吧！');
  if(storm&&id!=='dome')return refuse('雷暴来啦，去观测站投影合奏。');
  if(!storm&&id!=='lantern')return refuse('八音齐了，去湖心放灯！');
  return doAction(storm?'穹顶开始投影。':'灯火顺着琴声漂向湖心。','concert',4900);
}

export function perform(map:string,p:Passport,id:string,storm:boolean,now:number):Response {
  switch(map){
    case 'map4':return coast(p,id,storm);
    case 'map5':return bakery(p,id,now);
    case 'map6':return snow(p,id,storm);
    case 'map7':return marsh(p,id,storm);
    case 'map8':return forest(p,id,now);
    case 'map9':return cloud(p,id,storm);
    case 'map10':return lake(p,id,storm);
    default:return refuse('请重新打开地图');
  }
}
