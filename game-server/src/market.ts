// Catalog and commands are shared by the offline renderer and the SQLite service.
export const stands = [
  ['bakery','烘焙屋','town',720,405,'🍞','小镇'],
  ['toyshop','玩具屋','town',1200,405,'🧸','小镇'],
  ['duckshop','鸭鸭工坊','town',1680,405,'🧢','小镇'],
  ['arcade','欢乐游乐场','town',1840,1135,'🎠','小镇'],
  ['m2_tea','花见茶亭','map2',1200,530,'🍵','春坡'],
  ['m2_swinghouse','花瓣秋千屋','map2',700,1280,'🌷','春坡'],
  ['m3_barn','红色谷仓','map3',400,500,'🌽','农场'],
  ['m3_mill','磨坊屋','map3',2000,570,'🌻','农场'],
  ['craft','贝壳工坊','map4',1790,1000,'🐚','海岸'],
  ['bakery5','蛋糕坊','map5',820,590,'🍰','甜点街'],
  ['honey','蜂蜜铺','map5',1580,640,'🍯','甜点街'],
  ['inn','温泉汤屋','map6',1200,430,'♨️','温泉谷'],
  ['cabin','雪松小屋','map6',400,960,'🌲','温泉谷'],
  ['gear','渔具屋','map7',500,755,'🐟','苇泽'],
  ['boil','枫糖坊','map8',545,1110,'🍁','枫林'],
  ['tree','枫树屋','map8',1200,1010,'📖','枫林'],
  ['tickets','奖券亭','map9',1900,1200,'🎟️','嘉年华'],
  ['balloon','气球摊','map9',500,1200,'🎈','嘉年华'],
  ['dome','极光观测站','map10',1200,410,'🌌','极光湖'],
] as const;
export type Stand = typeof stands[number][0];
export type Slot = 'hat' | 'neck' | 'bell';
export type Kind = Slot | 'eat' | 'drink' | 'lamp' | 'plant' | 'windup' | 'bubble' | 'spin' | 'balloon' | 'read' | 'photo';
function product(stand:Stand,id:string,name:string,kind:Kind,price:number,icon:string,color:string,desc:string,hunger=0,mood=0){
  return {stand,id,name,kind,price,icon,color,desc,hunger,mood};
}
export type Product = ReturnType<typeof product>;
export const goods = [
  product('bakery','bread_hot','现烤小餐包','eat',12,'🥐','#df8e35','柔软的黄油面包，轻轻一捏就弹回来。',10,5),
  product('bakery','honey_bread','蜂蜜小面包','eat',30,'🍞','#cb7729','带一层焦糖色的蜂蜜脆皮。',20,10),
  product('bakery','strawberry_parfait','甜心草莓冻','drink',45,'🍓','#ff658b','晃一晃，冰凉果冻随杯轻颤。',15,25),
  product('bakery','cream_puff','奶油小泡芙','eat',50,'🧁','#ffbe60','香甜的奶油夹心。',25,15),
  product('bakery','matcha_cookie','抹茶鸭鸭曲奇','eat',40,'🍪','#9fbf63','酥脆的抹茶饼，咬一口会掉渣。',18,18),
  product('toyshop','bubble_camera','彩虹泡泡机','bubble',60,'🫧','#67cedb','在身边吹起一阵彩虹泡泡。',0,35),
  product('toyshop','star_pinwheel','星光小风车','spin',55,'🎡','#f28362','握在手里，迎着风转。',0,32),
  product('toyshop','toy_duck','发条小鸭','windup',48,'🐥','#ffbf31','摆进小家，点一下让小鸭踏步。'),
  product('duckshop','lamp_warm','蜂蜜小夜灯','lamp',60,'🏮','#ffbb40','地面一格。放在脚边，轻点开关暖光。'),
  product('duckshop','hat_leaf','新芽小帽','hat',40,'🧢','#53ae86','鸭鸭专属，帽顶长出两片新叶。'),
  product('duckshop','lucky_bell','幸运小铃铛','bell',80,'🔔','#ffc54a','挂在鸭鸭胸前，轻轻摇响。',5,30),
  product('duckshop','sunflower_scarf','太阳花围巾','neck',100,'🧣','#f39332','鸭鸭的暖橙围巾，能和帽子搭配。',10,40),
  product('arcade','fair_pop','焦糖爆米花','eat',18,'🍿','#f1b947','在游乐场边看边吃的小点心。',8,9),
  product('arcade','fair_ball','星星气球','balloon',35,'🎈','#ffd15a','牵在手里，松手后缓缓上浮。'),
  product('m2_tea','petal_tea','樱花冰茶','drink',16,'🧋','#ef8fb0','摇动冰块，喝完凉得抖一抖。',7,10),
  product('m2_tea','sakura','樱花团子','eat',20,'🍡','#ffafc4','粉红色的春天，软糯可口。',14,6),
  product('m2_swinghouse','tulip','樱粉郁金香','plant',38,'🌷','#ff80aa','摆在窗边，轻碰花瓣看它摇晃。'),
  product('m3_barn','corn','奶香甜玉米','eat',15,'🌽','#ffcf47','刚收下来的甜玉米。',14,4),
  product('m3_mill','sunflower','向日葵盆栽','plant',36,'🌻','#ffc227','摇一摇，花朵朝着光转动。'),
  product('m3_mill','flour_roll','小麦卷','eat',14,'🥖','#e89f55','石磨麦香，今天刚出炉。',12,5),
  product('craft','shell_light','贝壳海灯','lamp',68,'🐚','#58d9e7','用一盏浅海蓝灯照亮客厅。'),
  product('craft','ocean_bell','潮音铃','bell',54,'🔔','#61d8e8','海蓝色的铃铛，跟着鸭鸭一起走。'),
  product('bakery5','cake','草莓小蛋糕','eat',25,'🍰','#f88a93','新鲜草莓配上蓬松蛋糕。',15,14),
  product('honey','honey_tea','暖蜜柚子水','drink',18,'🍯','#e9a326','吹一吹，等蜂蜜融化。',8,12),
  product('inn','milk','温泉热牛奶','drink',15,'🥛','#fff3d3','温温的牛奶，有轻薄的热气。',12,8),
  product('cabin','red_scarf','雪莓围巾','neck',55,'🧣','#de4352','给鸭鸭绕一圈厚厚的红围巾。'),
  product('gear','fish_light','萤火鱼灯','lamp',58,'🐠','#a5ee73','苇泽的绿色萤光，轻点亮起。'),
  product('boil','maple','枫糖松饼','eat',22,'🥞','#ac612f','酥边松饼，淋上琥珀色枫糖。',16,9),
  product('tree','story','小松鼠的信','read',32,'📖','#c98045','三页旅行绘本，记住你上次读到的地方。'),
  product('tickets','ticket_toy','星星发条鸭','windup',46,'🐣','#f491ae','嘉年华纪念版，会原地踏步。'),
  product('balloon','balloon_rose','莓果气球','balloon',26,'🎈','#f86695','牵着一朵轻盈的粉红云。'),
  product('balloon','balloon_sky','晴空气球','balloon',26,'🎈','#55bdf4','让一颗蓝气球飘向天空。'),
  product('dome','print','极光合影','photo',24,'📷','#9079e4','选背景和姿势，为你和鸭鸭留张纪念照。'),
  product('dome','night_hat','星夜小帽','hat',66,'🎩','#7b73d4','鸭鸭的紫色晚安帽。'),
];
export const products = new Map(goods.map(p=>[p.id,p]));
export function closestStand(map:string, x:number, y:number) {
  let best:typeof stands[number]|undefined;
  let distance=146;
  for (const entry of stands) {
    if (entry[2] !== map) continue;
    const d=Math.hypot(x-entry[3],y-entry[4]);
    if(d<distance){best=entry;distance=d;}
  }
  return best;
}
export const hotDrink = (p:Product) => p.id==='milk'||p.id==='honey_tea';
export const crispy = (p:Product) => ['matcha_cookie','honey_bread','fair_pop','maple'].includes(p.id);
export const edible = (p:Product)=>p.kind==='eat'||p.kind==='drink';
export const wearable = (p:Product):p is Product & {kind:Slot}=>p.kind==='hat'||p.kind==='neck'||p.kind==='bell';
export const placeable = (p:Product)=>['lamp','plant','windup'].includes(p.kind);
export const repeatable = (p:Product)=>edible(p)||p.kind==='photo';
export type Wallet = {coins:number;hunger:number;mood:number};
export type Spot = {x:number;y:number;turn:number};
export type Print = {avatar:string;duck:string;pose:number;sky:number;hat?:string;neck?:string;bell?:string};
export interface Bag {
  version:1;
  rev:number;
  counts:Record<string,number>;
  worn:Partial<Record<Slot,string>>;
  room:Record<string,Spot>;
  lit:Record<string,boolean>;
  used:Record<string,number>;
  prints:Print[];
  page:number;
}
export function emptyBag():Bag {
  return {version:1,rev:0,counts:{},worn:{},room:{},lit:{},used:{},prints:[],page:0};
}
export type Intent =
  | {type:'buy';item:string;stand:Stand;price:number;pose?:number;sky?:number}
  | {type:'use';item:string;target:'player'|'duck'}
  | {type:'wear';item:string;on:boolean}
  | {type:'place';item:string;spot:Spot}
  | {type:'store';item:string}
  | {type:'power';item:string;on:boolean}
  | {type:'page';item:string;page:number};
export type Order = {id:string;rev:number;intent:Intent};
export type Customer = Wallet & {avatar_id:string;duck_id:string};
export type Receipt = {ok:boolean;message:string;bag:Bag;wallet:Wallet};
export const columns = Array.from({length:13},(_,i)=>100+i*75);
export const rows = [385,455,525,595,665];
export function roomError(room:Bag['room'],item:string,spot:Spot){
  if(!spot||!columns.includes(spot.x)||!rows.includes(spot.y)||![0,1,2,3].includes(spot.turn))return '请选择地板上的格子';
  if(spot.x===550 || (spot.y===665&&Math.abs(spot.x-550)<=75))return '请给门口和走道留出空间';
  if(Object.entries(room).some(([key,s])=>key!==item&&s.x===spot.x&&s.y===spot.y))return '这里已有摆件';
  return '';
}

export function transact(user:Customer, current:Bag, order:Order):Receipt {
  const wallet:Wallet={coins:user.coins,mood:user.mood,hunger:user.hunger};
  const fail=(message:string):Receipt=>({ok:false,bag:current,wallet,message});
  const op=order.intent;
  const item=products.get(op?.item);
  if(!item)return fail('货架上找不到这件商品');
  if(order.rev!==current.rev)return fail('背包或房间有变化，已刷新，请重新选择');
  const bag=structuredClone(current);
  const {id,name,kind}=item;
  const count=bag.counts[id]??0;
  const reward=()=>{
    wallet.hunger=Math.min(100,wallet.hunger+item.hunger);
    wallet.mood=Math.min(100,wallet.mood+item.mood);
  };
  if(op.type!=='buy'&&!count)return fail('请先买下这件商品');
  let message=name;
  switch(op.type){
    case 'buy': {
      if(op.price!==item.price||op.stand!==item.stand)return fail('货架报价有变，请刷新后再买');
      if(count&&!repeatable(item))return fail('已经拥有，去背包里使用吧');
      if(count>=20)return fail('这一格满了，最多存放 20 份');
      if(wallet.coins<item.price)return fail('还差 '+(item.price-wallet.coins)+' 金币');
      if(kind==='photo'){
        const pose=op.pose??0,sky=op.sky??0;
        if(![0,1,2].includes(pose)||![0,1,2].includes(sky))return fail('请重新构图');
        bag.prints.push({avatar:user.avatar_id,duck:user.duck_id,pose,sky,...bag.worn});
      }
      wallet.coins-=item.price;
      bag.counts[id]=count+1;
      message=kind==='photo'?'合影已收入背包相册':name+' 已收入背包';
      break;
    }
    case 'use':
      if(edible(item)){
        if(op.target!=='player'&&op.target!=='duck')return fail('请选择用餐伙伴');
        bag.counts[id]--;
        reward();
      } else if(['bubble','spin','balloon'].includes(kind)){
        if(!bag.used[id])reward();
      } else return fail('这件商品有专属用法');
      bag.used[id]=(bag.used[id]??0)+1;
      break;
    case 'wear':
      if(!wearable(item)||typeof op.on!=='boolean')return fail('请选择配饰');
      if(op.on){
        bag.worn[item.kind]=id;
        if(!bag.used[id])reward();
        bag.used[id]=(bag.used[id]??0)+1;
      } else if(bag.worn[item.kind]===id)delete bag.worn[item.kind];
      else return fail('这件配饰已经取下');
      message=op.on?'戴好啦！':'已放回背包';
      break;
    case 'place': {
      if(!placeable(item))return fail('请选择摆件');
      const error=roomError(bag.room,id,op.spot);
      if(error)return fail(error);
      const {x,y,turn}=op.spot;
      bag.room[id]={x,y,turn};
      message='摆好啦，点一下试试';
      break;
    }
    case 'power':
      if(kind!=='lamp'||!bag.room[id]||typeof op.on!=='boolean')return fail('请先把灯放好');
      bag.lit[id]=op.on;
      message=op.on?'灯亮了':'灯已关闭';
      break;
    case 'store':
      if(!bag.room[id])return fail('已经收好了');
      delete bag.room[id];
      message='已收回背包';
      break;
    case 'page':
      if(kind!=='read'||![0,1,2].includes(op.page))return fail('页码无效');
      bag.page=op.page;
      break;
    default:return fail('请重新选择操作');
  }
  bag.rev++;
  return {ok:true,bag,wallet,message};
}
