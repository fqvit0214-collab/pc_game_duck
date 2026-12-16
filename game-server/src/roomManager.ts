import { Pairs } from './pairs.js';
import type { Socket } from 'socket.io';
import {
  DEFAULT_ROOM_ID,
  getZoneName,
  isValidDuckId,
  isValidV2Action,
  MAX_ROOM_PLAYERS,
  normalizeAvatarId,
  resolveSafeEmote,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants.js';
import {
  syncJourney,
  wardrobeTransaction,
  getEquippedWaist,
  areFriends,
  createFriendRequest,
  getFriendsAndPending,
  getUserById,
  respondFriendRequest,
  updateUserProfile,
} from './db.js';

export interface ClientTransport {
  id: string;
  protocol: 'socket.io' | 'ws';
  emit: (event: string, payload: unknown) => void;
}

export type Dir4 = 'down' | 'up' | 'left' | 'right';
export type WireDir = Dir4 | -1 | 1;

const DIR4_SET = new Set<string>(['down', 'up', 'left', 'right']);

function parseWireDir(raw: unknown, fallback: WireDir = 'down'): WireDir {
  if (typeof raw === 'string' && DIR4_SET.has(raw)) {
    return raw as Dir4;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw < 0 ? -1 : 1;
  }
  return fallback;
}

/** Outing team list: lead duck first, unique valid ids, at most 3 entries. */
function normalizeDuckIds(leadId: string, raw: unknown): string[] {
  const ids = Array.isArray(raw) ? raw.filter((value): value is string => typeof value === 'string') : [];
  const unique: string[] = [];
  for (const id of [leadId, ...ids]) {
    if (isValidDuckId(id) && !unique.includes(id)) unique.push(id);
  }
  return unique.slice(0, 10);
}

export interface OnlinePlayerState {
  clientId: string;
  protocol: 'socket.io' | 'ws';
  userId: string;
  friendCode: string;
  nickname: string;
  avatarId: string;
  duckId: string;
  duckIds: string[];
  waistId: string|null;
  roomId: string;
  x: number;
  y: number;
  dir: WireDir;
  zone: string;
  yaw?: number;
  speed?: number;
  duckX?: number;
  duckZ?: number;
  duckYaw?: number;
  ducks?: Array<{ x: number; z: number; yaw?: number }>;
}

export class RoomManager {
  private readonly transports = new Map<string, ClientTransport>();
  private readonly byClient = new Map<string, OnlinePlayerState>();
  private readonly byUser = new Map<string, OnlinePlayerState>();
  private readonly pairs=new Pairs((client,event,data)=>this.emitToClient(client,event,data),id=>this.byUser.get(id));
  private readonly rooms = new Map<string, Set<string>>();

  private clampCoord(val: number, max: number): number {
    if (!Number.isFinite(val)) return Math.round(max / 2);
    return Math.max(70, Math.min(max - 70, Math.round(val)));
  }

  private readonly weather = new Map<string,string>();

  private pickRoomId(requestedRoomId?: string): string {
    const preferred = (requestedRoomId || DEFAULT_ROOM_ID).trim() || DEFAULT_ROOM_ID;
    const members = this.rooms.get(preferred);
    if (!members || members.size < MAX_ROOM_PLAYERS) {
      return preferred;
    }
    const group=preferred.startsWith('room_map_') ? preferred.split('_').slice(0,3).join('_') : 'room_sunshine';
    for (let idx = 2; ; idx += 1) {
      const candidate = group+'_'+idx;
      const set = this.rooms.get(candidate);
      if (!set || set.size < MAX_ROOM_PLAYERS) {
        return candidate;
      }
    }
  }

  private getRoomPlayers(roomId: string): OnlinePlayerState[] {
    const ids = this.rooms.get(roomId);
    if (!ids) return [];
    const list: OnlinePlayerState[] = [];
    for (const clientId of ids) {
      const p = this.byClient.get(clientId);
      if (p) list.push(p);
    }
    return list;
  }

  private emitToClient(clientId: string, event: string, payload: unknown): void {
    const transport = this.transports.get(clientId);
    if (!transport) return;
    try {
      transport.emit(event, payload);
    } catch {
      // Ignore closed socket send errors
    }
  }

  private broadcastRoom(roomId: string, event: string, payload: unknown, excludeClientId?: string): void {
    const ids = this.rooms.get(roomId);
    if (!ids) return;
    for (const clientId of ids) {
      if (excludeClientId && clientId === excludeClientId) continue;
      this.emitToClient(clientId, event, payload);
    }
  }

  public getOnlineStatus(userId: string): { online: boolean; roomId?: string; x?: number; y?: number; zone?: string } {
    const player = this.byUser.get(userId);
    if (!player) return { online: false };
    return {
      online: true,
      roomId: player.roomId,
      x: player.x,
      y: player.y,
      zone: player.zone,
    };
  }

  public notifyFriendsData(userId: string): void {
    const session = this.byUser.get(userId);
    if (!session) return;
    const data = getFriendsAndPending(userId);
    const enrichedFriends = data.friends.map((f) => {
      const st = this.getOnlineStatus(f.id);
      return {
        ...f,
        online: st.online,
        roomId: st.roomId ?? null,
        zone: st.zone ?? '离线',
      };
    });
    this.emitToClient(session.clientId, 'friends:sync', {
      friends: enrichedFriends,
      pendingRequests: data.pendingRequests,
    });
  }

  public broadcastUserProfileUpdate(userId: string, nickname: string, avatarId: string, duckId: string, duckIds?: string[]): void {
    const session = this.byUser.get(userId);
    if (!session) return;
    session.nickname = nickname;
    session.avatarId = avatarId;
    session.duckId = duckId;
    session.duckIds = normalizeDuckIds(duckId, duckIds ?? session.duckIds);
    const payload = {
      userId: session.userId,
      nickname: session.nickname,
      avatarId: session.avatarId,
      duckId: session.duckId,
      duckIds: session.duckIds,
    };
    this.broadcastRoom(session.roomId, 'player:updateProfile', payload);
    this.broadcastRoom(session.roomId, 'duck:changeSkin', {
      userId: session.userId,
      duckId: session.duckId,
      duckIds: session.duckIds,
    });
  }

  public registerTransport(transport: ClientTransport): void {
    this.transports.set(transport.id, transport);
  }

  public unregisterTransport(clientId: string): void {
    this.removeClient(clientId);
    this.pairs.leave(clientId);
    this.transports.delete(clientId);
  }

  public handleEvent(
    clientId: string,
    eventName: string,
    payload: Record<string, unknown>,
    ack?: (resp: unknown) => void
  ): void {
    switch (eventName) {
      case 'wardrobe:operation': {
        const player=this.byClient.get(clientId);
        if(!player){ack?.({ok:false,error:'请先进入房间'});break}
        try{
          const result = wardrobeTransaction(player.userId,payload as unknown as import('./wardrobe.js').WardrobeRequest);
          if(result.ok && player.waistId !== (result.equippedWaist ?? null)){
            player.waistId = result.equippedWaist ?? null;
            this.broadcastRoom(player.roomId, 'player:waist', {
              userId: player.userId, waistId: player.waistId,
            }, clientId);
          }
          ack?.(result);
        }catch{ack?.({ok:false,error:'结算暂时失败，请重试'});}
        break;
      }
      case 'pair:action': {
        const participant=this.byClient.get(clientId);
        const result=participant?this.pairs.handle(participant,payload):{ok:false,error:'请先进入房间'};
        ack?.(result);
        break;
      }
      case 'travel:weather': {
        const session=this.byClient.get(clientId);
        const kind=String(payload.weather);
        if(session && ['clear','rain','storm','snow'].includes(kind)){
          this.weather.set(session.roomId,kind);
          this.broadcastRoom(session.roomId,'travel:weather',{roomId:session.roomId,weather:kind});
        }
        break;
      }
      case 'travel:sync': {
        const session=this.byClient.get(clientId);
        if(!session||!getUserById(session.userId)){ack?.({ok:false});break;}
        try {
          const stamps=(payload?.stamps ?? {}) as Record<string,string>;
          ack?.(syncJourney(session.userId,stamps,payload.warm===true && session.roomId.split('_')[2]==='map6',payload.snapshot,payload.items,payload.story===true));
        } catch {ack?.({ok:false});}
        break;
      }
      case 'player:join':
        this.onPlayerJoin(clientId, payload, ack);
        break;
      case 'player:move':
        this.onPlayerMove(clientId, payload);
        break;
      case 'player:updateProfile':
      case 'player:customize':
        this.onUpdateProfile(clientId, payload, ack);
        break;
      case 'duck:changeSkin':
        this.onDuckChangeSkin(clientId, payload, ack);
        break;
      case 'player:emote':
        this.onPlayerEmote(clientId, payload, ack);
        break;
      case 'player:v2Action':
        this.onPlayerV2Action(clientId, payload, ack);
        break;
      case 'player:petDuck':
        this.onPetDuck(clientId, payload, ack);
        break;
      case 'friend:request':
        this.onFriendRequest(clientId, payload, ack);
        break;
      case 'friend:respond':
        this.onFriendRespond(clientId, payload, ack);
        break;
      case 'friend:teleport':
        this.onFriendTeleport(clientId, payload, ack);
        break;
      default:
        ack?.({ ok: false, error: `未知事件: ${eventName}` });
    }
  }

  public registerSocket(socket: Socket): void {
    const clientId = `sio:${socket.id}`;
    this.registerTransport({
      id: clientId,
      protocol: 'socket.io',
      emit: (event, payload) => {
        socket.emit(event, payload);
      },
    });

    const events = [
      'wardrobe:operation','pair:action','travel:weather','travel:sync',
      'player:join',
      'player:move',
      'player:updateProfile',
      'player:customize',
      'duck:changeSkin',
      'player:emote',
      'player:v2Action',
      'player:petDuck',
      'friend:request',
      'friend:respond',
      'friend:teleport',
    ];
    for (const evt of events) {
      socket.on(evt, (payload: Record<string, unknown>, ack?: (resp: unknown) => void) => {
        this.handleEvent(clientId, evt, payload ?? {}, typeof ack === 'function' ? ack : undefined);
      });
    }

    socket.on('disconnect', () => {
      this.unregisterTransport(clientId);
    });
  }

  private onPlayerJoin(clientId: string, payload: Record<string, unknown>, ack?: (resp: unknown) => void): void {
    const transport = this.transports.get(clientId);
    if (!transport) return;

    const userId = String(payload?.userId ?? '').trim();
    if (!userId) {
      ack?.({ ok: false, error: '缺少 userId' });
      return;
    }

    const existingByClient = this.byClient.get(clientId);
    if (existingByClient) {
      this.removeClient(clientId);
    }

    const dbUser = getUserById(userId);
    const roomId = this.pickRoomId(typeof payload?.roomId === 'string' ? payload.roomId : DEFAULT_ROOM_ID);
    const startX = this.clampCoord(Number(payload?.x ?? 1200), WORLD_WIDTH);
    const startY = this.clampCoord(Number(payload?.y ?? 960), WORLD_HEIGHT);

    const nickname = dbUser?.nickname ?? (String(payload?.nickname ?? '小希').trim().slice(0, 12) || '小希');
    const avatarId =
      dbUser?.avatar_id ??
      normalizeAvatarId(String(payload?.avatarId ?? '')) ??
      'avatar_01_overalls';
    const duckId =
      dbUser?.duck_id ??
      (isValidDuckId(String(payload?.duckId ?? '')) ? String(payload?.duckId) : 'duck_01_snow');
    const duckIds = normalizeDuckIds(duckId, dbUser?.duck_ids?.length ? dbUser.duck_ids : payload?.duckIds);

    const session: OnlinePlayerState = {
      clientId,
      protocol: transport.protocol,
      userId,
      friendCode: dbUser?.friend_code ?? '',
      nickname,
      avatarId,
      duckId,
      duckIds,
      waistId: getEquippedWaist(userId),
      roomId,
      x: startX,
      y: startY,
      dir: parseWireDir(payload?.dir, 'down'),
      zone: getZoneName(startX, startY),
    };

    const oldSession = this.byUser.get(userId);
    if (oldSession && oldSession.clientId !== clientId) {
      this.removeClient(oldSession.clientId);
    }

    this.byClient.set(clientId, session);
    this.byUser.set(userId, session);
    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, new Set());
    }
    this.rooms.get(roomId)!.add(clientId);

    const roomPlayers = this.getRoomPlayers(roomId);
    if(!this.weather.has(roomId)) {
      const initial=String(payload.weather);
      this.weather.set(roomId,['snow','rain','storm'].includes(initial)?initial:'clear');
    }
    const snapshot = {
      waist:true,travel:true,weather:this.weather.get(roomId),
      roomId,
      onlineCount: roomPlayers.length,
      players: roomPlayers.map((p) => ({
        userId: p.userId,
        friendCode: p.friendCode,
        nickname: p.nickname,
        avatarId: p.avatarId,
        duckId: p.duckId,
        duckIds: p.duckIds, waistId: p.waistId,
        x: p.x,
        y: p.y,
        dir: p.dir,
        zone: p.zone,
      })),
    };

    this.emitToClient(clientId, 'room:snapshot', snapshot);
    this.broadcastRoom(
      roomId,
      'player:joined',
      {
        userId: session.userId,
        friendCode: session.friendCode,
        nickname: session.nickname,
        avatarId: session.avatarId,
        duckId: session.duckId,
        duckIds: session.duckIds, waistId: session.waistId,
        x: session.x,
        y: session.y,
        dir: session.dir,
        zone: session.zone,
        onlineCount: roomPlayers.length,
      },
      clientId
    );

    const friendsData = getFriendsAndPending(userId);
    for (const friend of friendsData.friends) {
      this.notifyFriendsData(friend.id);
    }

    ack?.({ ok: true, ...snapshot });
  }

  private onPlayerMove(clientId: string, payload: Record<string, unknown>): void {
    const session = this.byClient.get(clientId);
    if (!session) return;
    const has2dY = payload?.y !== undefined && Number.isFinite(Number(payload.y));
    const has3dZ = !has2dY && payload?.z !== undefined && Number.isFinite(Number(payload.z));
    const rawX = has3dZ ? 1200 + Number(payload.x) * 20 : Number(payload?.x);
    const rawY = has3dZ ? 820 + Number(payload.z) * 20 : Number(payload?.y);
    const x = this.clampCoord(rawX, WORLD_WIDTH);
    const y = this.clampCoord(rawY, WORLD_HEIGHT);
    const dir = parseWireDir(payload?.dir, session.dir);
    session.x = x;
    session.y = y;
    session.dir = dir;
    session.zone = getZoneName(x, y);

    const out: Record<string, unknown> = {
      userId: session.userId,
      x: session.x,
      y: session.y,
      dir: session.dir,
      zone: session.zone,
    };
    if (Number.isFinite(Number(payload?.yaw))) {
      session.yaw = Number(payload.yaw);
      out.yaw = session.yaw;
    }
    if (Number.isFinite(Number(payload?.speed))) {
      session.speed = Number(payload.speed);
      out.speed = session.speed;
    }
    if (Number.isFinite(Number(payload?.duckX))) {
      session.duckX = Number(payload.duckX);
      out.duckX = session.duckX;
    }
    if (Number.isFinite(Number(payload?.duckZ))) {
      session.duckZ = Number(payload.duckZ);
      out.duckZ = session.duckZ;
    }
    if (Number.isFinite(Number(payload?.duckYaw))) {
      session.duckYaw = Number(payload.duckYaw);
      out.duckYaw = session.duckYaw;
    }
    if (Array.isArray(payload?.ducks)) {
      const ducks = (payload.ducks as Array<Record<string, unknown>>)
        .filter((d) => d && Number.isFinite(Number(d.x)) && Number.isFinite(Number(d.z)))
        .slice(0, 9)
        .map((d) => ({
          x: Number(d.x),
          z: Number(d.z),
          ...(Number.isFinite(Number(d.yaw)) ? { yaw: Number(d.yaw) } : {}),
        }));
      session.ducks = ducks;
      out.ducks = ducks;
    }

    this.broadcastRoom(session.roomId, 'player:move', out, clientId);
  }

  private onUpdateProfile(clientId: string, payload: Record<string, unknown>, ack?: (resp: unknown) => void): void {
    const session = this.byClient.get(clientId);
    if (!session) {
      ack?.({ ok: false, error: '尚未加入房间' });
      return;
    }

    const patch: { nickname?: string; avatarId?: string; duckId?: string; duckIds?: unknown } = {};
    if (payload?.nickname !== undefined) patch.nickname = String(payload.nickname);
    if (payload?.avatarId !== undefined) patch.avatarId = String(payload.avatarId);
    if (payload?.duckId !== undefined) patch.duckId = String(payload.duckId);
    if (payload?.duckIds !== undefined) patch.duckIds = payload.duckIds;

    const dbUser = getUserById(session.userId);
    if (dbUser) {
      const res = updateUserProfile(session.userId, patch);
      if (!res.ok) {
        ack?.({ ok: false, error: res.error });
        return;
      }
      session.nickname = res.user.nickname;
      session.avatarId = res.user.avatar_id;
      session.duckId = res.user.duck_id;
      session.duckIds = res.user.duck_ids;
    } else {
      if (patch.nickname) session.nickname = patch.nickname.trim().slice(0, 12) || session.nickname;
      if (patch.avatarId) {
        const norm = normalizeAvatarId(patch.avatarId);
        if (norm) session.avatarId = norm;
      }
      if (patch.duckId && isValidDuckId(patch.duckId)) {
        session.duckId = patch.duckId;
      }
      session.duckIds = normalizeDuckIds(session.duckId, patch.duckIds ?? session.duckIds);
    }

    const broadcastPayload = {
      userId: session.userId,
      nickname: session.nickname,
      avatarId: session.avatarId,
      duckId: session.duckId,
      duckIds: session.duckIds,
    };
    this.broadcastRoom(session.roomId, 'player:updateProfile', broadcastPayload);
    this.broadcastRoom(session.roomId, 'duck:changeSkin', {
      userId: session.userId,
      duckId: session.duckId,
      duckIds: session.duckIds,
    });
    ack?.({ ok: true, ...broadcastPayload });
  }

  private onDuckChangeSkin(clientId: string, payload: Record<string, unknown>, ack?: (resp: unknown) => void): void {
    const session = this.byClient.get(clientId);
    if (!session) {
      ack?.({ ok: false, error: '尚未加入房间' });
      return;
    }
    const duckId = String(payload?.duckId ?? '').trim();
    if (!isValidDuckId(duckId)) {
      ack?.({ ok: false, error: '无效的柯尔鸭皮肤 ID' });
      return;
    }
    if (getUserById(session.userId)) {
      updateUserProfile(session.userId, { duckId, duckIds: payload?.duckIds });
    }
    session.duckId = duckId;
    session.duckIds = normalizeDuckIds(duckId, payload?.duckIds ?? session.duckIds);
    const profilePayload = {
      userId: session.userId,
      nickname: session.nickname,
      avatarId: session.avatarId,
      duckId: session.duckId,
      duckIds: session.duckIds,
    };
    this.broadcastRoom(session.roomId, 'player:updateProfile', profilePayload);
    this.broadcastRoom(session.roomId, 'duck:changeSkin', {
      userId: session.userId,
      duckId: session.duckId,
      duckIds: session.duckIds,
    });
    ack?.({ ok: true, duckId, duckIds: session.duckIds });
  }

  private onPlayerEmote(clientId: string, payload: Record<string, unknown>, ack?: (resp: unknown) => void): void {
    const session = this.byClient.get(clientId);
    if (!session) {
      ack?.({ ok: false, error: '尚未加入房间' });
      return;
    }
    const emoteId = typeof payload?.emoteId === 'string' ? payload.emoteId : undefined;
    const text = typeof payload?.text === 'string' ? payload.text : undefined;
    const safeEmote = resolveSafeEmote(emoteId, text);
    if (!safeEmote) {
      const rejection = {
        ok: false,
        code: 'EMOTE_NOT_ALLOWED',
        error: '儿童安全保护：仅允许发送预设白名单表情和短语',
      };
      this.emitToClient(clientId, 'player:emoteRejected', rejection);
      ack?.(rejection);
      return;
    }

    const broadcastPayload = {
      userId: session.userId,
      emoteId: safeEmote.id,
      text: safeEmote.text,
    };
    this.broadcastRoom(session.roomId, 'player:emote', broadcastPayload);
    ack?.({ ok: true, ...broadcastPayload });
  }

  private onPlayerV2Action(clientId: string, payload: Record<string, unknown>, ack?: (resp: unknown) => void): void {
    const session = this.byClient.get(clientId);
    if (!session) {
      ack?.({ ok: false, error: '尚未加入房间' });
      return;
    }
    const kind = typeof payload?.kind === 'string' ? payload.kind.trim() : '';
    const id = typeof payload?.id === 'string' ? payload.id.trim() : '';
    if (!isValidV2Action(kind, id)) {
      const rejection = {
        ok: false,
        code: 'EMOTE_NOT_ALLOWED',
        error: '儿童安全保护：仅允许触发白名单预设表情和动作',
      };
      ack?.(rejection);
      return;
    }
    const broadcastPayload = { userId: session.userId, kind, id };
    this.broadcastRoom(session.roomId, 'player:v2Action', broadcastPayload);
    ack?.({ ok: true, ...broadcastPayload });
  }

  private onPetDuck(clientId: string, payload: Record<string, unknown>, ack?: (resp: unknown) => void): void {
    const session = this.byClient.get(clientId);
    if (!session) {
      ack?.({ ok: false, error: '尚未加入房间' });
      return;
    }
    const targetUserId = String(payload?.targetUserId ?? '').trim();
    if (!targetUserId) {
      ack?.({ ok: false, error: '缺少目标玩家 ID' });
      return;
    }
    const eventPayload = {
      fromUserId: session.userId,
      fromNickname: session.nickname,
      targetUserId,
    };
    this.broadcastRoom(session.roomId, 'player:petDuck', eventPayload);
    ack?.({ ok: true, ...eventPayload });
  }

  private onFriendRequest(clientId: string, payload: Record<string, unknown>, ack?: (resp: unknown) => void): void {
    const session = this.byClient.get(clientId);
    const fromUserId = session?.userId ?? String(payload?.fromUserId ?? '').trim();
    const targetCodeOrId = String(payload?.targetCodeOrId ?? '').trim();
    if (!fromUserId || !targetCodeOrId) {
      ack?.({ ok: false, error: '缺少好友申请参数' });
      return;
    }
    const res = createFriendRequest(fromUserId, targetCodeOrId);
    if (!res.ok) {
      ack?.({ ok: false, error: res.error });
      return;
    }
    const targetSession = this.byUser.get(res.targetUser.id);
    if (targetSession) {
      this.emitToClient(targetSession.clientId, 'friend:request', {
        requestId: res.requestId,
        fromUserId,
        nickname: session?.nickname ?? getUserById(fromUserId)?.nickname ?? '小伙伴',
        duckId: session?.duckId ?? 'duck_01_snow',
      });
      this.notifyFriendsData(res.targetUser.id);
    }
    this.notifyFriendsData(fromUserId);
    ack?.({
      ok: true,
      requestId: res.requestId,
      alreadyFriends: Boolean(res.alreadyFriends),
      targetUser: {
        id: res.targetUser.id,
        nickname: res.targetUser.nickname,
        friend_code: res.targetUser.friend_code,
      },
    });
  }

  private onFriendRespond(clientId: string, payload: Record<string, unknown>, ack?: (resp: unknown) => void): void {
    const session = this.byClient.get(clientId);
    if (!session) {
      ack?.({ ok: false, error: '尚未加入房间' });
      return;
    }
    const requestId = Number(payload?.requestId);
    const accept = Boolean(payload?.accept);
    const res = respondFriendRequest(session.userId, requestId, accept);
    if (!res.ok) {
      ack?.({ ok: false, error: res.error });
      return;
    }
    this.notifyFriendsData(res.fromUserId);
    this.notifyFriendsData(res.toUserId);
    const senderSession = this.byUser.get(res.fromUserId);
    if (senderSession && accept) {
      this.emitToClient(senderSession.clientId, 'friend:accepted', {
        friendId: session.userId,
        nickname: session.nickname,
      });
    }
    ack?.({ ok: true, accepted: res.accepted });
  }

  private onFriendTeleport(clientId: string, payload: Record<string, unknown>, ack?: (resp: unknown) => void): void {
    const session = this.byClient.get(clientId);
    if (!session) {
      ack?.({ ok: false, error: '尚未加入房间' });
      return;
    }
    const targetUserId = String(payload?.targetUserId ?? '').trim();
    if (!targetUserId) {
      ack?.({ ok: false, error: '缺少目标好友 ID' });
      return;
    }
    if (!areFriends(session.userId, targetUserId)) {
      ack?.({ ok: false, error: '你们还不是好友，先加好友再传送吧！' });
      return;
    }
    const target = this.byUser.get(targetUserId);
    if (!target) {
      ack?.({ ok: false, error: '好友当前不在线哦' });
      return;
    }

    const mapNumber=Number(/^room_map_map([0-9]+)/.exec(target.roomId)?.[1]??1);
    if(typeof payload.limit==='number' && mapNumber>payload.limit){
      ack?.({ok:false,error:'完成前一站旅程后就能去找好友了'});return;
    }
    const isPointSafe = (wx: number, wy: number): boolean => {
      if (wx < 80 || wx > WORLD_WIDTH - 80 || wy < 120 || wy > WORLD_HEIGHT - 70) return false;
      const fdx = wx - 1200;
      const fdy = wy - 812;
      if (fdx * fdx + fdy * fdy <= 94 * 94) return false;
      const pnx = (wx - 470) / 215;
      const pny = (wy - 1135) / 122;
      if (pnx * pnx + pny * pny <= 1) return false;
      return true;
    };
    const candidates: Array<[number, number]> = [
      [126, 14],
      [-126, 14],
      [112, 54],
      [-112, 54],
      [98, -48],
      [-98, -48],
      [0, 96],
      [0, -96],
    ];
    let destX = this.clampCoord(target.x + (target.x > WORLD_WIDTH - 220 ? -120 : 120), WORLD_WIDTH);
    let destY = this.clampCoord(target.y + 14, WORLD_HEIGHT);
    for (const [ox, oy] of candidates) {
      const cx = this.clampCoord(target.x + ox, WORLD_WIDTH);
      const cy = this.clampCoord(target.y + oy, WORLD_HEIGHT);
      if (isPointSafe(cx, cy) && getZoneName(cx, cy) === target.zone) {
        destX = cx;
        destY = cy;
        break;
      }
    }

    if (target.roomId.startsWith('room_map_')) {
      destX=target.x;
      destY=target.y;
    }
    this.pairs.leave(clientId,false);
    if (target.roomId !== session.roomId) {
      const oldRoom = this.rooms.get(session.roomId);
      oldRoom?.delete(clientId);
      this.broadcastRoom(session.roomId, 'player:left', {
        userId: session.userId,
        onlineCount: oldRoom?.size ?? 0,
      });

      session.roomId = target.roomId;
      if (!this.rooms.has(target.roomId)) {
        this.rooms.set(target.roomId, new Set());
      }
      this.rooms.get(target.roomId)!.add(clientId);

      const newPlayers = this.getRoomPlayers(target.roomId);
      this.emitToClient(clientId, 'room:snapshot', {
        roomId: target.roomId, waist:true,travel:true,weather:this.weather.get(target.roomId),
        onlineCount: newPlayers.length,
        players: newPlayers.map((p) => ({
          userId: p.userId,
          friendCode: p.friendCode,
          nickname: p.nickname,
          avatarId: p.avatarId,
          duckId: p.duckId,
          duckIds: p.duckIds, waistId: p.waistId,
          x: p.x,
          y: p.y,
          dir: p.dir,
          zone: p.zone,
        })),
      });
      this.broadcastRoom(
        target.roomId,
        'player:joined',
        {
          userId: session.userId,
          friendCode: session.friendCode,
          nickname: session.nickname,
          avatarId: session.avatarId,
          duckId: session.duckId,
          duckIds: session.duckIds, waistId: session.waistId,
          x: destX,
          y: destY,
          dir: session.dir,
          zone: getZoneName(destX, destY),
          onlineCount: newPlayers.length,
        },
        clientId
      );
    }

    session.x = destX;
    session.y = destY;
    session.zone = getZoneName(destX, destY);

    this.broadcastRoom(
      session.roomId,
      'player:move',
      {
        userId: session.userId,
        x: session.x,
        y: session.y,
        dir: session.dir,
        zone: session.zone,
      },
      clientId
    );

    ack?.({
      ok: true,
      roomId: target.roomId,
      x: destX,
      y: destY,
      targetUserId: target.userId,
      targetNickname: target.nickname,
      zone: session.zone,
    });
  }

  private removeClient(clientId: string): void {
    this.pairs.leave(clientId,false);
    const session = this.byClient.get(clientId);
    if (!session) return;
    this.byClient.delete(clientId);
    if (this.byUser.get(session.userId)?.clientId === clientId) {
      this.byUser.delete(session.userId);
    }
    const roomSet = this.rooms.get(session.roomId);
    if (roomSet) {
      roomSet.delete(clientId);
      const remaining = roomSet.size;
      if (remaining === 0) {
        this.rooms.delete(session.roomId);
        this.weather.delete(session.roomId);
      }
      this.broadcastRoom(session.roomId, 'player:left', {
        userId: session.userId,
        onlineCount: remaining,
      });
    }
    const friendsData = getFriendsAndPending(session.userId);
    for (const friend of friendsData.friends) {
      this.notifyFriendsData(friend.id);
    }
  }
}
