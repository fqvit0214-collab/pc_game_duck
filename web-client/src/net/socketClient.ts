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

interface JoinParams {
  userId: string;
  nickname: string;
  avatarId: string;
  duckId: string;
  roomId: string;
  x: number;
  y: number;
}

class SocketClientManager {
  private socket: Socket | null = null;
  private lastMoveSentAt = 0;
  private pendingMoveTimer: number | null = null;
  private queuedMove: ({ x: number; y: number; dir: Dir4 } & Pose3D) | null = null;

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

    socket.on('connect', () => {
      const state = useGameStore.getState();
      state.setConnectionState(true);
      socket.emit('player:join', {
        userId: state.user.id || joinParams.userId,
        nickname: state.user.nickname || joinParams.nickname,
        avatarId: state.user.avatar_id || joinParams.avatarId,
        duckId: state.user.duck_id || joinParams.duckId,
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
      (payload: { players: RemotePlayer[]; roomId: string; onlineCount: number }) => {
        useGameStore
          .getState()
          .setRemoteSnapshot(payload.players ?? [], payload.roomId, payload.onlineCount ?? 1);
      }
    );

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
          });
      }
    );

    socket.on(
      'player:updateProfile',
      (payload: { userId: string; nickname: string; avatarId: string; duckId: string }) => {
        useGameStore
          .getState()
          .updateRemotePlayerProfile(
            payload.userId,
            payload.nickname,
            payload.avatarId,
            payload.duckId
          );
      }
    );

    socket.on('duck:changeSkin', (payload: { userId: string; duckId: string }) => {
      const store = useGameStore.getState();
      const existing = store.remotePlayers[payload.userId];
      if (existing) {
        store.updateRemotePlayerProfile(
          payload.userId,
          existing.nickname,
          existing.avatarId,
          payload.duckId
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
    if (!this.socket?.connected) return;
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

  emitProfileUpdate(nickname: string, avatarId: string, duckId: string): void {
    if (!this.socket?.connected) return;
    this.socket.emit('player:updateProfile', { nickname, avatarId, duckId });
  }

  emitDuckChangeSkin(duckId: string): void {
    if (!this.socket?.connected) return;
    this.socket.emit('duck:changeSkin', { duckId });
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
    targetUserId: string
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
        { targetUserId },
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
