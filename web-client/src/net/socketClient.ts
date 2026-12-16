import { restoreTrip } from '../game/maps/diary';
import { usePrefs } from '../game/preferences';
import { album,mergeAlbum,type Moment } from '../game/maps/album';
import type { Passport } from '../game/maps/passport';
import { editBook,readBook } from '../game/maps/passport';
import type { WeatherKind } from '../types/game';
import { io, type Socket } from 'socket.io-client';
import { gameEventBus } from '../game/eventBus';
import { useGameStore } from '../store/useGameStore';
import type {
  Dir4,
  FriendItem,
  PendingFriendRequest,
  Pose3D,
  RemotePlayer,
  V2ActionKind,
  WireDir,
} from '../types/game';
import { playSound } from '../utils/audio';

interface RoomSnapshot {
  players:RemotePlayer[];
  roomId:string;
  onlineCount:number;
  weather?:WeatherKind;
  travel?:boolean;
  waist?:boolean;
}
interface JoinParams {
  userId: string;
  nickname: string;
  avatarId: string;
  duckId: string;
  duckIds?: string[];
  roomId: string;
  x: number;
  y: number;
}

class SocketClientManager {
  private socket: Socket | null = null;
  private lastMoveSentAt = 0;
  private pendingMoveTimer: number | null = null;
  private queuedMove: ({ x: number; y: number; dir: Dir4 } & Pose3D) | null = null;

  private joining=false;
  private retry=0;
  private retryCount=0;
  private schedule=()=>{
    window.clearTimeout(this.retry);
    this.retryCount=0;
    this.retry=window.setTimeout(()=>this.syncJournal(),480);
  };
  constructor(){
    window.addEventListener('duck-town:journal',this.schedule);
  }
  private travel=false;

  async wardrobe(request:import('../../../game-server/src/wardrobe').WardrobeRequest){
    if(!this.socket?.connected)throw Error('等待恢复连接');
    return await this.socket.timeout(5000).emitWithAck('wardrobe:operation',request) as import('../../../game-server/src/wardrobe').WardrobeReply;
  }

  pair(payload:Record<string,unknown>){
    if(!this.socket?.connected)return;
    this.socket.timeout(4000).emit('pair:action',payload,(error:Error|null,res?:{ok:boolean;error?:string})=>{
      if(payload.action==='end'||payload.action==='enable')return;
      if(error||!res?.ok)useGameStore.getState().showToast(res?.error||'同行邀请暂未送达');
    });
  }

  syncWeather(weather:WeatherKind) {
    if(this.socket?.connected && this.travel)this.socket.emit('travel:weather',{weather});
  }

  syncJournal(warm=false) {
    const {user,adjustCoins}=useGameStore.getState();
    if(!this.socket?.connected || !this.travel) {
      if(warm && useGameStore.getState().offlineMode)void adjustCoins(0,2);
      return;
    }
    const snapshot=readBook(user.id);
    const items=album(user.id).items;
    const priority=(m:Moment)=>m.id.startsWith('gift-') || m.id==='picnic-'+snapshot.picnicClaim;
    const sent=[...items.filter(priority),...items.filter(item=>!priority(item))].slice(0,120);
    const story=usePrefs.getState().story;
    this.socket.timeout(4500).emit('travel:sync',{stamps:snapshot.stamps,warm,snapshot,items:sent,story},
      (error:Error|null,res:{ok:boolean;stamps:Record<string,string>;mood:number;level?:number;picnicReceipt?:string;restReceipt?:string;coins?:number;crops?:string[];snapshot?:Partial<Passport>;items?:Moment[]})=>{
        if(useGameStore.getState().user.id!==user.id)return;
        if(error || !res?.ok){
          if(this.retryCount++<3){
            window.clearTimeout(this.retry);
            this.retry=window.setTimeout(()=>this.syncJournal(warm),1800*this.retryCount);
          }
          return;
        }
        this.retryCount=0;
        if(res.items)mergeAlbum(user.id,res.items);
        const claimed=!!res.picnicReceipt && readBook(user.id).picnicClaim===res.picnicReceipt;
        const wasRest=!!res.restReceipt && readBook(user.id).restClaim===res.restReceipt;
        const harvests=new Set(res.crops??[]);
        const paid=readBook(user.id).harvestQueue.some(event=>harvests.has(event));
        const synced=editBook(user.id,p=>{
          if(wasRest)p.restClaim='';
          p.harvestQueue=p.harvestQueue.filter(event=>!harvests.has(event));
          if(claimed)p.picnicClaim='';
          const remote=res.snapshot;
          if(remote && (remote.revision??0)>p.revision){
            const {revision,orders,snow,balloon,sand,bakedAt,syrupAt,baking,filling,fields,firstSeed,lastStop,letterDay,letterStep}=remote;
            for(const [field,val] of Object.entries({revision,orders,snow,balloon,sand,bakedAt,syrupAt,baking,filling,fields,firstSeed,lastStop,letterDay,letterStep})){
              if(val!==undefined)Object.assign(p,{[field]:val});
            }
          }
          if(remote){
            for(const key of ['basket','wave','rested','silhouette','identified','trail','sugar','ticket','stars','picnic'] as const){
              if(remote[key])p[key]=true;
            }
            for(const key of ['shells','lamps','fish','buckets','rides','notes'] as const){
              const other=remote[key];
              if(!Array.isArray(other))continue;
              const limit={shells:5,notes:8,buckets:2,rides:2,fish:3,lamps:6}[key];
              p[key]=[...new Set([...other,...p[key]])].slice(0,limit);
            }
          }
          if(remote?.warmthDay && p.warmthDay<remote.warmthDay)p.warmthDay=remote.warmthDay;
          for(const id of p.buckets)delete p.filling[id];
          if(typeof res.level==='number')p.permanent=Math.max(p.permanent,res.level);
          Object.assign(p.stamps,res.stamps);
          p.pending=p.pending.filter(id=>!p.stamps[id] || !res.stamps[id]);
          for(const key of Object.keys(res.stamps))p.level=Math.max(p.level,Number(key.slice(3)));
        },true);
        restoreTrip(user.id,synced.letterDay,synced.letterStep,album(user.id).items);
        if((warm || wasRest || claimed || paid) && Number.isFinite(res.mood)){
          useGameStore.getState().acceptTravelMood(res.mood,paid?res.coins:undefined);
          if(paid)useGameStore.getState().showToast('收获奖励已到账');
        }
      });
  }

  async switchRoom(roomId:string,x:number,y:number):Promise<RoomSnapshot|null> {
    if (this.joining)return null;
    const state=useGameStore.getState();
    if(!this.socket?.connected)return {roomId,players:[],onlineCount:1};
    this.joining=true;
    this.queuedMove=null;
    const socket=this.socket;
    const profile={userId:state.user.id,nickname:state.user.nickname,avatarId:state.user.avatar_id,
      duckId:state.user.duck_id,duckIds:state.user.duck_ids,weather:state.weather};
    try{
      const res=await socket.timeout(5000).emitWithAck('player:join',{...profile,roomId,x,y,dir:'down'}) as RoomSnapshot & {ok:boolean};
      if(!res.ok||!Array.isArray(res.players)||res.roomId.split('_').slice(0,3).join('_')!==roomId && !(roomId.startsWith('room_sunshine')&&res.roomId.startsWith('room_sunshine')))throw Error('join');
      this.travel=!!res.travel;
      return res;
    }catch{
      if(socket.connected)socket.emit('player:join',{...profile,roomId:state.roomId,...state.localPos});
      return null;
    }finally{this.joining=false;}
  }

  connect(serverUrl: string, joinParams: JoinParams): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    const socket = io(serverUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });
    this.socket = socket;

    socket.on('pair:state',detail=>window.dispatchEvent(new CustomEvent('duck-town:pair',{detail})));
    socket.on('pair:home',({name})=>useGameStore.getState().showToast(name+'说「我先回家」'));
    socket.on('travel:weather',({roomId,weather})=>{
      if(roomId===useGameStore.getState().roomId)useGameStore.setState({weather});
    });
    socket.on('connect', () => {
      const state = useGameStore.getState();
      state.setConnectionState(true);
      socket.emit('player:join', {
        userId: state.user.id || joinParams.userId,
        nickname: state.user.nickname || joinParams.nickname,
        avatarId: state.user.avatar_id || joinParams.avatarId,
        duckId: state.user.duck_id || joinParams.duckId,
        duckIds: state.user.duck_ids ?? joinParams.duckIds,
        roomId: state.roomId || joinParams.roomId,
        x: state.localPos.x,
        y: state.localPos.y,
        dir: state.localPos.dir,
      });
    });

    socket.on('disconnect', () => {
      useGameStore.getState().setConnectionState(false);
    });

    socket.on(
      'room:snapshot',
      (payload: RoomSnapshot) => {
        if(this.joining)return;
        this.travel=!!payload.travel;
        if(payload.weather)useGameStore.setState({weather:payload.weather});
        if(this.travel)this.syncJournal();
        const user=useGameStore.getState();
        if(payload.waist || usePrefs.getState().wishlist || localStorage.getItem('duckTown.pending.wardrobe.'+user.user.id)){
          void user.trade({action:'read'});
        }
        useGameStore
          .getState()
          .setRemoteSnapshot(payload.players ?? [], payload.roomId, payload.onlineCount ?? 1);
      }
    );

    socket.on('player:waist', ({userId,waistId}:{userId:string; waistId:string|null}) => {
      const store = useGameStore.getState();
      const player = store.remotePlayers[userId];
      if(player)store.upsertRemotePlayer({...player, waistId},store.onlineCount);
    });

    socket.on('player:joined', (payload: RemotePlayer & { onlineCount?: number }) => {
      useGameStore.getState().upsertRemotePlayer(payload, payload.onlineCount);
    });

    socket.on('player:left', (payload: { userId: string; onlineCount?: number }) => {
      useGameStore.getState().removeRemotePlayer(payload.userId, payload.onlineCount);
    });

    socket.on(
      'player:move',
      (payload: { userId: string; x: number; y: number; dir: WireDir; zone?: string } & Pose3D) => {
        useGameStore
          .getState()
          .updateRemotePlayerPos(payload.userId, payload.x, payload.y, payload.dir, payload.zone, {
            yaw: payload.yaw,
            speed: payload.speed,
            duckX: payload.duckX,
            duckZ: payload.duckZ,
            duckYaw: payload.duckYaw,
            ducks: payload.ducks,
          });
      }
    );

    socket.on(
      'player:updateProfile',
      (payload: { userId: string; nickname: string; avatarId: string; duckId: string; duckIds?: string[] }) => {
        useGameStore
          .getState()
          .updateRemotePlayerProfile(
            payload.userId,
            payload.nickname,
            payload.avatarId,
            payload.duckId,
            payload.duckIds
          );
      }
    );

    socket.on('duck:changeSkin', (payload: { userId: string; duckId: string; duckIds?: string[] }) => {
      const store = useGameStore.getState();
      const existing = store.remotePlayers[payload.userId];
      if (existing) {
        store.updateRemotePlayerProfile(
          payload.userId,
          existing.nickname,
          existing.avatarId,
          payload.duckId,
          payload.duckIds
        );
      }
    });

    socket.on('player:emote', (payload: { userId: string; emoteId: string; text: string }) => {
      const myId = useGameStore.getState().user.id;
      if (payload.userId !== myId) {
        gameEventBus.emit('game:remoteEmote', {
          userId: payload.userId,
          emoteId: payload.emoteId || 'wave',
          text: payload.text,
        });
      }
    });

    socket.on('player:v2Action', (payload: { userId: string; kind: V2ActionKind; id: string }) => {
      const myId = useGameStore.getState().user.id;
      if (payload.userId !== myId && payload.kind && payload.id) {
        gameEventBus.emit('game:remoteV2Action', {
          userId: payload.userId,
          kind: payload.kind,
          id: payload.id,
        });
      }
    });

    socket.on(
      'player:petDuck',
      (payload: { fromUserId: string; fromNickname: string; targetUserId: string }) => {
        const store = useGameStore.getState();
        gameEventBus.emit('game:remotePetDuck', payload);
        if (payload.targetUserId === store.user.id && payload.fromUserId !== store.user.id) {
          playSound('quack');
          store.showToast(`❤️ 「${payload.fromNickname}」摸了摸你的柯尔鸭！`);
        }
      }
    );

    socket.on(
      'friends:sync',
      (payload: { friends: FriendItem[]; pendingRequests: PendingFriendRequest[] }) => {
        useGameStore
          .getState()
          .setFriendsState(payload.friends ?? [], payload.pendingRequests ?? []);
      }
    );

    socket.on('friend:request', (payload: { nickname: string }) => {
      playSound('friend_join');
      useGameStore.getState().showToast(`💌 「${payload.nickname}」想加你为好友，去好友列表看看吧！`);
    });

    socket.on('friend:accepted', (payload: { nickname: string }) => {
      playSound('friend_join');
      useGameStore.getState().showToast(`🎉 「${payload.nickname}」同意了你的好友申请！`);
    });
  }

  emitMove(x: number, y: number, dir: Dir4, pose3d?: Pose3D): void {
    if (this.joining || !this.socket?.connected) return;
    const now = Date.now();
    const rounded: { x: number; y: number; dir: Dir4 } & Pose3D = {
      x: Math.round(x),
      y: Math.round(y),
      dir,
      ...(pose3d?.yaw !== undefined ? { yaw: Number(pose3d.yaw.toFixed(3)) } : {}),
      ...(pose3d?.speed !== undefined ? { speed: Number(pose3d.speed.toFixed(2)) } : {}),
      ...(pose3d?.duckX !== undefined ? { duckX: Number(pose3d.duckX.toFixed(2)) } : {}),
      ...(pose3d?.duckZ !== undefined ? { duckZ: Number(pose3d.duckZ.toFixed(2)) } : {}),
      ...(pose3d?.duckYaw !== undefined ? { duckYaw: Number(pose3d.duckYaw.toFixed(3)) } : {}),
      ...(pose3d?.ducks?.length
        ? {
            ducks: pose3d.ducks.slice(0, 9).map((d) => ({
              x: Number(d.x.toFixed(2)),
              z: Number(d.z.toFixed(2)),
              ...(d.yaw !== undefined ? { yaw: Number(d.yaw.toFixed(3)) } : {}),
            })),
          }
        : {}),
    };
    if (now - this.lastMoveSentAt >= 65) {
      this.lastMoveSentAt = now;
      this.queuedMove = null;
      this.socket.emit('player:move', rounded);
      return;
    }
    this.queuedMove = rounded;
    if (this.pendingMoveTimer === null) {
      const wait = Math.max(12, 65 - (now - this.lastMoveSentAt));
      this.pendingMoveTimer = window.setTimeout(() => {
        this.pendingMoveTimer = null;
        if (this.queuedMove && this.socket?.connected) {
          this.lastMoveSentAt = Date.now();
          this.socket.emit('player:move', this.queuedMove);
          this.queuedMove = null;
        }
      }, wait);
    }
  }

  emitProfileUpdate(nickname: string, avatarId: string, duckId: string, duckIds?: string[]): void {
    if (!this.socket?.connected) return;
    this.socket.emit('player:updateProfile', { nickname, avatarId, duckId, ...(duckIds ? { duckIds } : {}) });
  }

  emitDuckChangeSkin(duckId: string, duckIds?: string[]): void {
    if (!this.socket?.connected) return;
    this.socket.emit('duck:changeSkin', { duckId, ...(duckIds ? { duckIds } : {}) });
  }

  emitEmote(emoteId: string, text: string): void {
    if (!this.socket?.connected) return;
    this.socket.emit('player:emote', { emoteId, text });
  }

  emitV2Action(kind: V2ActionKind, id: string): void {
    if (!this.socket?.connected) return;
    this.socket.emit('player:v2Action', { kind, id });
  }

  emitPetDuck(targetUserId: string): void {
    if (!this.socket?.connected) return;
    this.socket.emit('player:petDuck', { targetUserId });
  }

  emitFriendTeleport(
    targetUserId: string, limit:number
  ): Promise<{
    ok: boolean;
    x: number;
    y: number;
    roomId?: string;
    targetNickname?: string;
    zone?: string;
    error?: string;
  }> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) {
        resolve({ ok: false, x: 1200, y: 960, error: '当前未连接到联机服务器' });
        return;
      }
      this.socket.emit(
        'friend:teleport',
        { targetUserId, limit },
        (resp: {
          ok: boolean;
          x?: number;
          y?: number;
          roomId?: string;
          targetNickname?: string;
          zone?: string;
          error?: string;
        }) => {
          resolve({
            ok: Boolean(resp?.ok),
            x: resp?.x ?? 1200,
            y: resp?.y ?? 960,
            roomId: resp?.roomId,
            targetNickname: resp?.targetNickname,
            zone: resp?.zone,
            error: resp?.error,
          });
        }
      );
    });
  }

  disconnect(): void {
    if (this.pendingMoveTimer !== null) {
      window.clearTimeout(this.pendingMoveTimer);
      this.pendingMoveTimer = null;
    }
    this.socket?.disconnect();
    this.socket = null;
  }
}

export const socketClient = new SocketClientManager();
