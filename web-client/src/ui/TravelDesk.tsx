import { PairRoster } from './PairDesk';
import { getAnyAvatarDisplay } from '../constants/catalogV2';
import { useEffect,useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import { usePrefs,useView,hours,endPhoto,characters } from '../game/preferences';
import { localActivity,requestGuide } from '../game/maps/guide';
import { getMapDef } from '../game/maps/mapConfigs';
import { WAIST_BY_ID } from '../../../game-server/src/waist';
import { album,choosePrint,earn,gifts,remember,useAlbum,persistAlbum,getImage,retryImages,type Moment } from '../game/maps/album';
import { symbols,readBook,useBook,dayKey } from '../game/maps/passport';
import { tripStage,useDiary } from '../game/maps/diary';
import { playTone } from '../utils/audio';
import { ShellString } from './ShellString';
import './travel.css';

export function TravelSettings(){
  const p=usePrefs();
  const toggles=[
    ['hdr','HDR 光影'],['skylight','天空环境光'],['bounce','局部间接光'],['reflection','水面倒影'],['clouds','云层'],
    ['dynamic','动态效果'],['comfort','舒适模式'],['tips','鸭鸭提示'],['story','旅程解锁'],
    ['bloom','柔光'],['grain','颗粒'],['distortion','镜头畸变'],['vignette','暗角'],
    ['seasonal','春日试点'],['duet','双人同行'],['wishlist','心愿兑换']
  ] as const;
  return <section className="travel-options">
    <div className="travel-select">
      <label>光照时段 <select aria-label="光照时段" data-testid="time-of-day" value={p.time}
        onChange={e=>usePrefs.setState({time:e.target.value as typeof p.time})}>
        {Object.entries(hours).map(([v,l])=><option key={v} value={v}>{l}</option>)}
      </select></label>
      <label>领队性格 <select aria-label="领队性格" data-testid="personality" value={p.personality}
        onChange={e=>usePrefs.setState({personality:e.target.value as typeof p.personality})}>
        {characters.map(c=><option key={c}>{c}</option>)}
      </select></label>
    </div>
    <div className="toggle-grid">
      {toggles.map(([k,name])=><label key={k}><input type="checkbox" checked={p[k]}
        data-testid={'option-'+k} disabled={p.comfort && ['grain','distortion','bloom'].includes(k)}
        onChange={()=>{
          usePrefs.setState({[k]:!p[k]});
          if(k==='wishlist' && !p.wishlist)void useGameStore.getState().trade({action:'read'});
        }}/>{name}</label>)}
    </div>
    <div className="travel-select">
      <label>视野 {p.fov}° <input aria-label="第一人称视野" type="range" min={65} max={75} value={p.fov}
        onChange={e=>usePrefs.setState({fov:+e.target.value})}/></label>
      <label>灵敏度 {p.sensitivity.toFixed(1)} <input aria-label="灵敏度" type="range" min=".4" max="2" step=".1" value={p.sensitivity}
        onChange={e=>usePrefs.setState({sensitivity:+e.target.value})}/></label>
    </div>
    <p>V 切换视角 · P 取景 · M 回忆录 · Esc 返回。舒适模式关闭晃动、强闪、颗粒和畸变。</p>
  </section>;
}

function Print({item,full=false}:{item:Moment;full?:boolean}){
  const user=useGameStore(s=>s.user.id);
  const photo=item.photo?.startsWith(user+'/') ? item.photo : undefined;
  const [result,setResult]=useState<{photo:string;full:boolean;url:string}>();
  const url=photo && result?.photo===photo && result.full===full ? result.url : '';
  const pending=photo && (result?.photo!==photo || result.full!==full);
  useEffect(()=>{
    if(!photo)return;
    let current=true;
    let src='';
    setResult(undefined);
    void getImage(photo,full).then(blob=>{
      if(!current)return;
      if(blob instanceof Blob)src=URL.createObjectURL(blob);
      setResult({photo,full,url:src});
    });
    return ()=>{current=false;if(src)URL.revokeObjectURL(src)};
  },[photo,full]);
  const index=item.id==='gift-town'?0:Number(item.id.split('map')[1])-1;
  return url && photo ? <img key={url} alt={item.title} src={url}
    onError={()=>setResult(last=>last?.url===url ? {...last,url:''} : last)}/> :
    <div aria-busy={!!pending} className={'souvenir-drawing keepsake-'+item.map}>
    {item.id==='gift-map4'&&item.sequence?.length?<ShellString values={item.sequence}/>:
      item.id==='gift-map10' && item.sequence?.length ?
        <div className="music-box">{item.sequence.map(note=>
          <span key={note} style={{height:22+Number(note.slice(4))*4}}>{symbols[Number(note.slice(4))]}</span>
        )}</div>:
        <span>{gifts[index]?.[2]??(item.id==='spring-card'?'🌸':'✉')}</span>}
    <small>{pending?'照片读取中 · ':item.photo?'原片暂缺 · ':''}{item.day}　{item.weather}</small>
  </div>;
}

function PhotoPanel(){
  const view=useView();
  const fields=[['lens','视场角',20,85,1],['focus','对焦距离',1,40,1],['aperture','虚化',0,1,.05],
    ['shiftX','左右平移',-3,3,.1],['shiftY','升降',-2,4,.1]] as const;
  return <section className="photo-tools" data-testid="photo-tools">
    <header><strong>取景器</strong><button type="button" data-testid="photo-close" onClick={endPhoto}>返回</button></header>
    <div className="framing-grid" aria-hidden="true"/>
    <p>长按拖动转向，滚轮调视场角</p>
    {fields.map(([key,label,min,max,step])=><label key={key}>{label}
      <input type="range" min={min} max={max} step={step} value={view[key]}
        onChange={e=>useView.setState({[key]:Number(e.target.value)})}/></label>)}
    <label>时段<select data-testid="photo-time" value={view.time??''} onChange={e=>useView.setState({time:(e.target.value||null) as typeof view.time})}>
      <option value="">随场景</option>{Object.entries(hours).map(([k,s])=><option key={k} value={k}>{s}</option>)}
    </select></label>
    <label>天气<select data-testid="photo-weather" value={view.weather??''} onChange={e=>useView.setState({weather:(e.target.value||null) as typeof view.weather})}>
      <option value="">随场景</option><option value="clear">晴天</option><option value="rain">雨天</option>
      <option value="snow">下雪</option><option value="storm">雷暴</option></select></label>
    <label>姿势<select value={view.pose} onChange={e=>useView.setState({pose:e.target.value as typeof view.pose})}>
      <option>同行</option><option>望镜头</option><option>展翅</option></select></label>
    {view.partner ? <p>双方点“准备好拍照”后，各自保存当前构图。</p> :
    <button type="button" className="travel-primary" data-testid="shutter" disabled={view.saving}
      onClick={()=>useView.setState({shutter:true,saving:true})}>{view.saving?'保存中…':'拍照并保存'}</button>}
  </section>;
}

function Journal({user}:{user:string}){
  const a=useAlbum(user);
  const focus=useView.getState().selectedMemory || a.frame || a.items[0]?.id;
  const [selected,pick]=useState(focus);
  const [choosing,showPicker]=useState(false);
  const photos=a.items.filter(m=>m.id.startsWith('photo-') && m.photo?.startsWith(user+'/'));
  const [tab,choose]=useState<'moments'|'gifts'>(focus?.startsWith('gift-')?'gifts':'moments');
  const [tone,setTone]=useState(-1);
  const list=tab==='moments'?a.items.filter(m=>!m.id.startsWith('gift-')):
    gifts.map((_,i)=>a.items.find(m=>m.id==='gift-'+(i===0?'town':'map'+(i+1))));
  const item=list.find(m=>m?.id===selected)??list.find(Boolean);
  useEffect(()=>{
    if(tone<0 || !item?.sequence)return;
    const index=Number(item.sequence[tone]?.slice(4));
    if(Number.isInteger(index))playTone([523,587,659,698,784,880,988,1047][index],.4);
    const timer=setTimeout(()=>setTone(tone+1<item.sequence!.length?tone+1:-1),530);
    return ()=>clearTimeout(timer);
  },[tone,item]);
  const close=()=>useView.setState({album:false,selectedMemory:''});
  function chooseImage(photo?:string){
    if(item)choosePrint(user,item.id,photo);
    showPicker(false);
  }
  const count=a.items.filter(m=>m.id.startsWith('gift-')).length;
  function display(){
    if(!item)return;
    persistAlbum(user,{...a,frame:item.id});
    if(!album(user).error){
      close();
      useGameStore.getState().showToast('已放进小屋的相框');
    }
  }
  return <div className="travel-shade" onClick={close}>
    <section className="travel-book" data-testid="album" role="dialog" aria-label="回忆录" onClick={e=>e.stopPropagation()}>
      <header><h2>旅行回忆录</h2><button onClick={close} data-testid="album-close">关闭 ×</button></header>
      <nav>{(['moments','gifts'] as const).map(k=><button key={k} aria-pressed={tab===k} data-testid={'album-'+k}
        onClick={()=>{choose(k);pick('');setTone(-1);showPicker(false)}}>{k==='moments'?'我的时刻':'纪念品 '+count+' / 10'}</button>)}</nav>
      {a.error && <button data-testid="retry-images" onClick={()=>void retryImages(user)}>{a.error} 点此重试</button>}
      <div className="travel-pages">
        <aside>{list.map((m,i)=>m?<button key={m.id} onClick={()=>{pick(m.id);setTone(-1);showPicker(false)}}
          data-testid={'memory-'+m.id} aria-current={item===m}>
          <strong>{m.title}</strong><small>{m.day} · {getMapDef(m.map).name.split('·')[0]}</small>
        </button>:<div key={i}><strong>{gifts[i][2]} {gifts[i][1]}</strong><small>{gifts[i][3]}</small></div>)}</aside>
        {item?<article>
          {choosing ? <section aria-label="为回忆选择照片" className="print-picker">
            <header><strong>选择一张本机合影</strong><button onClick={()=>showPicker(false)}>取消</button></header>
            <div>{photos.map(m=><button key={m.id} type="button" data-testid={'choose-'+m.id} aria-pressed={m.photo===item.photo}
              onClick={()=>chooseImage(m.photo)}>
              <Print item={m}/><small>{getMapDef(m.map).name.split('·')[0]} · {m.day}</small>
            </button>)}</div>
            {item.photo && <button className="plain-link" onClick={()=>chooseImage()}>恢复原卡片</button>}
          </section> : <div className="print-frame"><Print item={item} full/></div>}
          <h3>{item.title}</h3>
          <p>{item.detail}</p>
          <p>{item.day} · {getMapDef(item.map).name.split('·')[0]} · {item.time} {item.weather}</p>
          <p>{item.duck}{item.companions.length>1?' 和 '+(item.companions.length-1)+' 位伙伴':''}</p>
          {item.avatar && <p>当时穿着 · {getAnyAvatarDisplay(item.avatar).label}{item.waistId && WAIST_BY_ID.has(item.waistId) ? ' · '+WAIST_BY_ID.get(item.waistId)?.name : ''}</p>}
          {!choosing && !item.id.startsWith('photo-') && (photos.length>0 || item.photo) &&
            <button className="plain-link" data-testid="choose-photo" onClick={()=>showPicker(true)}>
              {item.photo?'更换合影':'为这张卡片配图'}
            </button>}
          {(item.id==='gift-map10'||item.id.startsWith('duet-')) && !!item.sequence?.length && <button className="melody" data-testid="replay-notes" onClick={()=>setTone(tone<0?0:-1)}>
            {tone<0?'▶ 原序重听 ':'■ 停止 '}{item.sequence.map((v,i)=><b key={i} className={tone===i?'note-active':''}>{symbols[Number(v.slice(4))]}</b>)}
          </button>}
          <button className="travel-primary" data-testid="frame-set" onClick={display}>{a.frame===item.id?'正在小屋展示':'放入小屋相框'}</button>
        </article>:<article>和鸭鸭合影，或完成一段旅程，就能把回忆放进相框。</article>}
      </div>
    </section>
  </div>;
}

function togglePhoto(){
  if(useView.getState().photo){endPhoto();return}
  useView.setState({photo:true,album:false,target:'',lens:38,focus:12,aperture:0});
}
export function TravelDesk(){
  const v=useView(), user=useGameStore(s=>s.user), location=useGameStore(s=>s.currentMap);
  const indoor=useGameStore(s=>s.sceneMode==='home');
  const decorating=useGameStore(s=>s.decorateMode);
  const weather=useGameStore(s=>s.weather);
  const modal=useGameStore(s=>s.activeModal);
  const initialized=useGameStore(s=>s.initialized);
  const a=useAlbum(user.id),book=useBook(user.id),diary=useDiary();
  const seasonal=usePrefs(p=>p.seasonal);
  const displayed=a.items.find(m=>m.id===a.frame);
  const [resume,setResume]=useState('');
  useEffect(()=>{
    if(!initialized || !user.id)return;
    const old=album(user.id).items.find(m=>m.id==='first');
    if(!old)return;
    const book=readBook(user.id);
    const stage=tripStage();
    const next=stage==='farm'?'map3':['picnic','park'].includes(stage)?'map2':book.lastStop;
    if(next && Number(next.slice(3))<=book.permanent && !book.stamps[next])setResume(next);
    window.dispatchEvent(new Event('duck-town:welcome'));
  },[user.id,initialized]);
  useEffect(()=>{if(location!=='town')setResume('')},[location]);
  useEffect(()=>{
    if(!initialized || !user.id)return;
    remember('first','初次同行','从喷泉广场出发');
    if(weather==='rain'||weather==='storm')remember('rain','第一次淋雨','雨点落在鸭鸭的羽毛上');

    if(diary.cards.length && !album(user.id).items.some(m=>m.id==='gift-map2')){
      const card=diary.cards[diary.cards.length-1];
      remember('gift-map2',gifts[1][1],'从旧明信片恢复',{day:card.day,weather:card.weather||'天气未记录',
        duck:card.duck,avatar:card.avatar||'',companions:card.companions||[],map:'map2',time:''});
    }
    // Legacy diaries predate the journal. Recover dated cards from their own snapshots.
    const current=album(user.id);
    const known=new Set(current.items.map(m=>m.id));
    const imported:Moment[]=[];
    for(const card of diary.cards){
      const id='picnic-'+card.day;
      if(known.has(id))continue;
      known.add(id);
      imported.push({id,title:'沾了花粉的信',day:card.day,duck:card.duck,avatar:card.avatar||'',
        companions:card.companions||[],weather:card.weather||'天气未记录',map:'map2',
        detail:card.sheltered===undefined?'樱花野餐明信片':card.sheltered?'在茶亭檐下拆信':'在樱花树下拆信'});
    }
    if(imported.length)persistAlbum(user.id,{...current,items:[...current.items,...imported]});
    for(const map of Object.keys(book.stamps)){
      if(!album(user.id).items.some(m=>m.id==='gift-'+map))earn(map,book);
    }
    const first=album(user.id).items.find(m=>m.id==='first');
    if(first && first.day!==dayKey() && first.day.slice(5)===dayKey().slice(5))remember('anniversary-'+dayKey(),'陪伴纪念日','又一年，一起出发。');
  },[initialized,user.id,weather,book,diary]);
  useEffect(()=>{
    const cancel=()=>{endPhoto();useView.setState({target:''})};
    const onKey=(e:KeyboardEvent)=>{
      if(e.repeat || e.ctrlKey || e.metaKey || e.altKey || modal || (e.target as HTMLElement)?.matches?.('input,textarea,select'))return;
      const state=useView.getState();
      if(e.code==='Escape'){cancel();useView.setState({album:false,selectedMemory:''});return}
      if(e.code==='KeyM' && !state.photo)useView.setState({album:!state.album,selectedMemory:''});
      if(indoor||state.album)return;
      if(e.code==='KeyV'&&!state.photo)useView.setState({first:!state.first});
      if(e.code==='KeyP')togglePhoto();
    };
    const storage=()=>useGameStore.getState().showToast('存储空间不足，旅行记录暂存于本次游戏');
    window.addEventListener('keydown',onKey);
    window.addEventListener('duck-town:storage-full',storage);
    window.addEventListener('blur',cancel);
    return ()=>{
      window.removeEventListener('keydown',onKey);window.removeEventListener('blur',cancel);
      window.removeEventListener('duck-town:storage-full',storage);
    };
  },[indoor,modal]);
  useEffect(()=>{endPhoto();useView.setState({target:''})},[location,indoor]);
  if(!initialized)return null;
  if(v.photo)return <PhotoPanel/>;
  if(v.album)return <Journal key={user.id} user={user.id}/>;
  if(modal)return null;
  if(indoor && decorating)return null;
  if(indoor)return <button className="home-photo" data-testid="home-frame" onClick={()=>useView.setState({album:true})}>
    {displayed&&<Print item={displayed}/>}<strong>{displayed?.title??'我的相框'}</strong><small>打开回忆录 · 换展</small>
  </button>;
  return <nav className="travel-buttons" aria-label="旅行工具">
    <button data-testid="switch-view" onClick={()=>useView.setState({first:!v.first})}>{v.first?'第三人称':'第一人称'} <kbd>V</kbd></button>
    <button data-testid="photo-open" onClick={togglePhoto}>拍照 <kbd>P</kbd></button>
    <button data-testid="album-open" onClick={()=>useView.setState({album:true})}>回忆录 <kbd>M</kbd></button>
    <button data-testid="lead" onClick={requestGuide}>鸭鸭带路</button>
    {location==='town' && !a.items.some(m=>m.id==='gift-town') &&
      <button className="local-task" data-testid="portrait" onClick={()=>localActivity('crown')}>喷泉合影</button>}
    {location==='map3' && <button className="local-task" data-testid="grow" onClick={()=>localActivity('plot')}>
      {Object.values(book.fields)[0]?.stage===2?'收获向日葵':Object.keys(book.fields).length?'给幼苗浇水':'种一棵向日葵'}
    </button>}
    {resume && location==='town' && <div className="resume-trip">
      <button data-testid="resume-trip" onClick={()=>{void useGameStore.getState().setCurrentMap(resume);setResume('')}}>
        继续 · {getMapDef(resume).name.split('·')[0]} ›</button>
      <button aria-label="收起未完成旅程" onClick={()=>setResume('')}>×</button>
    </div>}
    <PairRoster/>
    {seasonal && location==='map2' && <small>春樱节 · 拍照留卡</small>}
  </nav>;
}
