import {drawHumanAvatar,drawCallDuck,type HomeTransform} from '../game/v2CanvasRenderer';
import {resolveAvatarVisualSkin,resolveDuckVisualSkin} from '../constants/catalogV2';
import {products,pose,edible,smooth,useStage,rows,columns,blocked,dropZones,hotDrink,crispy,shiver,type Product,type Bag,type Performance,type Print} from './session';
type C=CanvasRenderingContext2D;
function ellipse(c:C,x:number,y:number,w:number,h:number,color:string,tilt=0){
  c.fillStyle=color;
  c.beginPath();c.ellipse(x,y,w,h,tilt,0,Math.PI*2);c.fill();
}
function icon(c:C,text:string,x:number,y:number,size:number){
  c.font=size+'px "Segoe UI Emoji",sans-serif';
  c.textBaseline='middle';c.textAlign='center';
  c.fillText(text,x,y);
}
export function dress(c:C,worn:Bag['worn'],f=0){
  const hat=products.get(worn.hat??''),neck=products.get(worn.neck??''),bell=products.get(worn.bell??'');
  if(neck){
    ellipse(c,7,0,12,3.1,neck.color);
    ellipse(c,1,5,3.3,6,neck.color,.56);
    ellipse(c,15,1,2.4,2.4,'#fff5c0');
  }
  if(bell){
    ellipse(c,14,5,3.3,3.3,bell.color);
    ellipse(c,15,6.5,.8,1.4,'#864224');
  }
  if(hat){
    c.save();c.translate(8,-22);c.rotate(Math.sin(f)*pose(f).swallow*.14);
    ellipse(c,0,-2,12,6,hat.color);
    ellipse(c,2,.5,15,2.2,hat.color);
    if(hat.id==='night_hat')icon(c,'⭐',1,-9,10);
    else {
      ellipse(c,-3,-10,5,2,'#87bd59',.5);
      ellipse(c,4,-10,5,2,'#a3cd52',-.6);
    }
    ellipse(c,0,-7,2,2,'#ffda78');
    c.restore();
  }
}
function drawAction(c:C,action:Performance,light:string){
  const {frame:f,item,target}=action;
  const {reach:lift,hold}=pose(f);
  const reach=item.kind==='drink'?smooth(f,2,21)*(1-smooth(f,45,55)):lift;
  const duck=target==='duck';
  const y=duck?5-12*reach:7-16*reach;
  const x=duck?20+4*reach:0;
  c.save();c.translate(x+shiver(item,f),y);
  if(edible(item)){
    if(item.kind==='drink'&&f<54){
      c.save();c.rotate(-.72*reach);
      c.fillStyle='#fff';c.fillRect(-5,-6,10,13);
      c.fillStyle=item.color;c.fillRect(-4,6,8,-11+10*smooth(f,22,46));
      if(hotDrink(item)){
        for(let i=0;i<3;i++){
          const rise=(f+6*i)%18;
          ellipse(c,-3+i*3+Math.sin(rise*.35),-7-.5*rise,1,1.4,'#ffffffba');
        }
      }else if(f<41)for(const offset of [-2,2])ellipse(c,offset,Math.sin(f*.5+offset)+6*smooth(f,22,46)-2,1.6,1.5,'#ddfcff');
      c.restore();
    }else if(f<46){
      c.save();
      if(f>=24){
        c.beginPath();
        c.rect(-14,-14,28,28);c.arc(0,-6,4,0,Math.PI*2);
        c.clip('evenodd');
      }
      if(f>=24)c.scale(.84,.84);
      if(item.id==='bread_hot'||item.id==='honey_bread'){
        ellipse(c,0,0,8,5.4,item.color);
        ellipse(c,3,0,.8,2.4,'#ffeab7',.45);
        ellipse(c,-3,0,.8,2.4,'#ffeab7',.45);
      }else icon(c,item.icon,0,0,16);
      c.restore();
    }
    if(item.kind==='eat'&&f>25&&f<38){
      const a=(f-25)/13;
      for(const sign of [-1,1])ellipse(c,sign*(3+a*7),1+a*a*12,1.2,.85,light||'#c68537');
      if(crispy(item))for(const sign of [-1,1])ellipse(c,sign*(1+a*11),-1+a*a*8,.75,.8,light||item.color);
    }
    if(f<54){
      for(const sign of [-1,1]){
        c.strokeStyle=duck?'#fff8de':'#ffcfab';c.lineWidth=duck?4.5:4;
        c.lineCap='round';c.beginPath();
        c.moveTo((duck?-x:0)+sign*10,-y+2);
        c.lineTo(sign*7,2+5*(1-hold));c.stroke();
      }
    }
  }else{
    c.save();
    if(item.kind==='spin')c.rotate(f*.23);
    if(item.kind==='balloon')c.translate(8,-15-smooth(f,38,70)*42);
    icon(c,item.icon,0,0,21);
    c.restore();
    if(item.kind==='bubble')for(let i=0;i<8;i++){
      const a=(f+i*8)%40;
      ellipse(c,14*Math.sin(i)+12,-a,2+i%4,2+i%4,'#bcf3f9ad');
    }
  }
  c.restore();
}
function souvenir(c:C,item:Product,on:boolean,t:number,turn:number){
  const col=item.color;
  c.save();
  if(on&&item.kind==='lamp'){
    const light=c.createRadialGradient(0,-24,3,0,-24,121);
    light.addColorStop(0,col+'b0');light.addColorStop(1,col+'00');
    c.fillStyle=light;c.fillRect(-122,-147,244,244);
  }
  ellipse(c,0,1,25,6,'#54291934');
  c.rotate(Math.sin(t*19)*.19*Math.max(0,1-t));
  if(item.kind==='lamp'){
    ellipse(c,0,-5,17,5,'#704333');
    c.fillStyle='#9c6145';c.fillRect(-3,-30,6,25);
    ellipse(c,0,-31,22,19,on?'#fff4ae':col);
    ellipse(c,0,-17,21,6,on?col:'#a67146');
    ellipse(c,-7,-38,5,3,'#ffffffaa',-.55);
    ellipse(c,0,-50,5,3,'#986043');
    const angle=turn*Math.PI/2;
    ellipse(c,12*Math.sin(angle),-30+6*Math.cos(angle),3,3,'#774424');
  }else{
    c.scale(turn===1||turn===2?-1:1,1);
    icon(c,item.icon,0,-22-(item.kind==='windup'&&t<1?Math.abs(Math.sin(t*12))*12:0),44);
    if(item.kind==='plant'){
      c.fillStyle='#bf6347';c.beginPath();c.roundRect(-13,-15,26,17,5);c.fill();
      ellipse(c,0,-14,15,3,'#e89367');
    }
  }
  c.restore();
}
export function paintHome(c:C,tf:HomeTransform,bag:Bag,player:{x:number;y:number},duck:{x:number;y:number;dir:number;waddle:number},action:Performance|null){
  const stage=useStage.getState(),preview=stage.preview;
  const rect=c.canvas.getBoundingClientRect();
  const now=performance.now();
  c.save();
  c.translate(tf.offX,tf.offY);
  c.scale(tf.scale,tf.scale);
  let light='';
  if(action)action.lamp=undefined;
  let nearest=151;
  for(const [id,spot] of Object.entries(bag.room)){
    if(id===preview?.item.id)continue;
    const item=products.get(id);
    if(!item)continue;
    const t=stage.shake?.id===id?(now-stage.shake.at)/1000:2;
    const lit=bag.lit[id];
    const target=action?.target==='player'?player:duck;
    const dist=Math.hypot(target.x-spot.x,target.y-spot.y);
    if(item.kind==='lamp'&&lit&&dist<nearest){
      light=item.color;nearest=dist;
      if(action)action.lamp=id;
    }
    c.save();c.translate(spot.x,spot.y);
    if(id===stage.selected)ellipse(c,0,0,33,11,'#ffedabbb');
    souvenir(c,item,lit,t,spot.turn);
    c.restore();
  }
  if(preview){
    for(const x of columns)for(const y of rows){
      const invalid=blocked(preview.item.id,{x,y,turn:0});
      c.fillStyle=invalid?'#91413342':'#e0ffd964';
      c.strokeStyle=invalid?'#a5584a66':'#fffbe7c8';
      c.lineWidth=1.2;c.beginPath();c.roundRect(x-34,y-53,68,64,12);c.fill();c.stroke();
    }
    const spot=preview.spot;
    c.save();c.translate(spot.x,spot.y);
    c.lineWidth=4;c.strokeStyle=blocked(preview.item.id,spot)?'#d34432':'#27895b';
    c.beginPath();c.roundRect(-34,-53,68,64,12);c.stroke();
    c.globalAlpha=.81;
    souvenir(c,preview.item,!!bag.lit[preview.item.id],2,spot.turn);
    c.restore();
  }
  for(const who of ['duck','player'] as const){
    const loc=who==='duck'?duck:player;
    dropZones[who].x=rect.left+tf.offX+loc.x*tf.scale;
    dropZones[who].y=rect.top+tf.offY+loc.y*tf.scale;
    c.save();c.translate(loc.x,loc.y);
    if(who==='duck'){
      c.scale(duck.dir*1.12,1.12);
      dress(c,bag.worn,action?.frame);
      if(light)ellipse(c,15,-11,1,1,light);
    }else c.scale(1.15,1.15);
    if(action?.target===who)drawAction(c,action,light);
    c.restore();
  }
  c.restore();
}

export function drawSample(c:C,item:Product,look:Print,elapsed:number,trial:boolean,page:number){
  const {avatar,duck,pose:stance,sky,...worn}=look;
  const t=elapsed/1000;
  const spring=Math.exp(-5*t)*Math.sin(15*t);
  const photo=item.kind==='photo';
  const cover=item.kind==='read';
  const skies=[['#244a78','#6fd6cf'],['#ffa891','#ffeed5'],['#6ea7de','#fdf5cf']];
  const [a,b]=photo?skies[sky]:item.kind==='lamp'&&trial?['#424578','#e88271']:['#a6d9cc','#fff6d7'];
  const wash=c.createLinearGradient(0,0,0,185);
  wash.addColorStop(0,a);wash.addColorStop(1,b);
  c.fillStyle=wash;c.fillRect(0,0,400,210);
  ellipse(c,324,44,24,24,'#fff4bb');
  for(let i=0;i<14;i++){
    const x=(i*93)%395,y=9+(i*11)%68;
    ellipse(c,x,y,2.2,2.2,'#ffffffbc');
  }
  ellipse(c,65,179,218,91,'#82baa6');
  ellipse(c,360,186,223,94,'#68a491');
  ellipse(c,197,201,321,81,'#d2df99');
  c.fillStyle='#efc693';c.fillRect(0,168,400,42);
  c.fillStyle='#ce945a';c.fillRect(0,183,400,4);
  c.fillStyle='#ffe9c6';c.fillRect(0,167,400,3);
  if(cover){
    c.save();c.translate(200,100);
    if(!trial){
      c.fillStyle='#904c2f';c.beginPath();c.roundRect(-62,-75,124,152,10);c.fill();
      c.fillStyle='#ffddac';c.fillRect(-53,-74,4,150);
      icon(c,'🐿️',4,-18,62);
      icon(c,'💌',7,36,36);
      c.restore();
      return;
    }
    c.scale(.5+.5*Math.min(1,t*3),1);
    c.fillStyle='#8f5137';c.beginPath();c.roundRect(-138,-68,276,143,10);c.fill();
    for(const sign of [-1,1]){
      c.fillStyle='#fff9e1';c.beginPath();c.roundRect(sign===1?1:-131,-64,130,133,9);c.fill();
    }
    icon(c,['🐿️','🦆','📮'][page],-66,-8,60);
    icon(c,['💌','🍁','🌈'][page],66,-8,57);
    c.restore();
    return;
  }
  if(photo){
    drawHumanAvatar(c,150,111,resolveAvatarVisualSkin(avatar),{scale:2.4,act:['idle','wave','sit'][stance],expr:['happy','wink','love'][stance],timeSec:.82});
  }
  const isWear=['hat','neck','bell'].includes(item.kind);
  const x=photo?250:isWear?190:115;
  const y=photo?135:124;
  const size=photo?2.25:isWear?2.96:2.6;
  const skin=resolveDuckVisualSkin(duck);
  c.save();c.translate(x,y);
  if(isWear&&trial)c.scale(Math.cos(Math.min(t*1.65,1)*2*Math.PI),1);
  drawCallDuck(c,0,0,worn.hat?{...skin,hat:'none'}:skin,{scale:size,expr:photo?['happy','starry','love'][stance]:trial?'starry':'happy',act:photo&&stance===1?'flap':'idle',timeSec:.82});
  c.scale(size,size);dress(c,worn);c.restore();
  if(photo||isWear)return;
  c.save();c.translate(273,137);
  if(['lamp','plant','windup'].includes(item.kind)){
    c.scale(1.64,1.64);c.translate(0,16);souvenir(c,item,trial,t,0);
  }else{
    ellipse(c,0,26,66,12,'#98684545');
    ellipse(c,0,20,57,12,'#fff9e5');
    if(edible(item)){
      c.translate(0,-11);
      c.scale(1+.18*spring,1-.46*spring);
      if(item.kind==='drink'){
        c.rotate(spring*.85);
        c.fillStyle='#fffcef';c.beginPath();c.roundRect(-27,-44,54,76,10);c.fill();
        c.fillStyle=item.color;c.beginPath();c.roundRect(-23,-33+12*spring,46,61-12*spring,7);c.fill();
        if(hotDrink(item)){
          for(let i=0;i<3;i++){
            const rise=(t*30+8*i)%24;
            ellipse(c,-10+10*i+3*Math.sin(rise*.3),-48-rise,3,6,'#ffffffbd');
          }
        }else for(const sign of [-1,1]){
          c.fillStyle='#d9fcffbd';c.beginPath();c.roundRect(sign*12-8,-34+sign*20*spring,16,16,4);c.fill();
        }
        icon(c,item.icon,0,6,27);
      }else icon(c,item.icon,0,0,75);
    }else{
      c.translate(-18,-31);c.scale(2.65,2.65);
      drawAction(c,{frame:Math.min(69,t*31),target:'player',item,phase:'playing',start:0,map:'',scene:''},'');
    }
  }
  c.restore();
}
