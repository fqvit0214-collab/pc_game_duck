const {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  DEFAULT_ROOM_ID,
  DEFAULT_SPAWN,
  DUCK_CATALOG,
  AVATAR_CATALOG,
  SHOP_ITEMS,
  ALLOWED_EMOTES,
  BUILDINGS_CONFIG,
  TELEPORT_ZONES,
  snapToWalkableWorld,
  findSmoothPath,
  getZoneName,
  getDuckMeta,
  getAvatarMeta,
  DIR_TO_FRAME,
  normalizeDir4,
  calcDir4,
  getDuckFollowTarget,
} = require('../../utils/catalog.js');
const { requestJson, DuckTownWsClient } = require('../../utils/net.js');

Page({
  data: {
    connected: false,
    onlineCount: 1,
    soundEnabled: true,
    zoneName: '中心喷泉广场',
    activeModal: '',
    shopTab: 'bakery',
    filteredShopItems: SHOP_ITEMS.filter((i) => i.category === 'bakery'),
    ducks: DUCK_CATALOG,
    avatars: AVATAR_CATALOG,
    emotes: ALLOWED_EMOTES,
    teleportZones: TELEPORT_ZONES,
    user: {
      id: 'wx_guest',
      friend_code: 'DUCK-WX01',
      nickname: '微信小希',
      avatar_id: 'avatar_01_overalls',
      duck_id: 'duck_01_snow',
      coins: 300,
      mood: 85,
      hunger: 80,
    },
    currentAvatar: AVATAR_CATALOG[0],
    currentDuck: DUCK_CATALOG[0],
    draftNickname: '微信小希',
    draftAvatarId: 'avatar_01_overalls',
    friends: [],
    pendingRequests: [],
    friendCodeInput: '',
    selectedRemote: null,
    mgRunning: false,
    mgScore: 0,
    mgTime: 20,
    emoteCooling: false,
    activeEmoteId: '',
  },

  onLoad() {
    const startDuck = getDuckFollowTarget(DEFAULT_SPAWN.x, DEFAULT_SPAWN.y, 'down');
    this.player = {
      x: DEFAULT_SPAWN.x,
      y: DEFAULT_SPAWN.y,
      dir: 'down',
      walkPhase: 0,
      waypoints: [],
      pendingBuilding: null,
      bubble: '',
      bubbleUntil: 0,
      duckBubble: '',
      duckBubbleUntil: 0,
      emotePlaying: false,
      activeEmoteId: '',
      emoteStartedAt: 0,
      emoteEndAt: 0,
      emoteDuckGoal: null,
      trail: [{ x: startDuck.x, y: startDuck.y }, { x: DEFAULT_SPAWN.x, y: DEFAULT_SPAWN.y }],
    };
    this.duck = { x: startDuck.x, y: startDuck.y, waddle: 0, dir: 'down' };
    this.emoteParticles = [];
    this.emoteCooldownTimer = null;
    this.remotes = new Map();
    this.camera = { x: 0, y: 0 };
    this.images = {};
    this.wsClient = null;
    this.canvasNode = null;
    this.ctx = null;
    this.viewW = 375;
    this.viewH = 667;
    this.running = true;

    this.initCanvas();
    this.bootstrapOnline();
  },

  onUnload() {
    this.running = false;
    this.stopMiniGame();
    if (this.emoteCooldownTimer) {
      clearTimeout(this.emoteCooldownTimer);
      this.emoteCooldownTimer = null;
    }
    if (this.wsClient) this.wsClient.close();
  },

  playAudio(key) {
    if (!this.data.soundEnabled) return;
    try {
      const ctx = wx.createInnerAudioContext();
      ctx.src = `/assets/audio/${key}.wav`;
      ctx.play();
      ctx.onEnded(() => ctx.destroy());
      ctx.onError(() => ctx.destroy());
    } catch {
      // ignore
    }
  },

  loadImage(src) {
    if (!this.canvasNode) return null;
    if (this.images[src]) return this.images[src];
    const img = this.canvasNode.createImage();
    img.src = src;
    this.images[src] = img;
    return img;
  },

  initCanvas() {
    const query = wx.createSelectorQuery();
    query
      .select('#townCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node) return;
        const canvas = res[0].node;
        const dpr = wx.getSystemInfoSync().pixelRatio || 2;
        this.viewW = res[0].width;
        this.viewH = res[0].height;
        canvas.width = Math.round(this.viewW * dpr);
        canvas.height = Math.round(this.viewH * dpr);
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        this.canvasNode = canvas;
        this.ctx = ctx;

        // Preload core sprites
        [
          '/assets/props/prop_fountain.png',
          '/assets/props/prop_lotus_pond.png',
          '/assets/props/prop_sakura_tree.png',
          '/assets/props/prop_green_tree.png',
          ...BUILDINGS_CONFIG.map((b) => b.asset),
          ...AVATAR_CATALOG.map((a) => a.asset),
          ...DUCK_CATALOG.map((d) => d.asset),
        ].forEach((s) => this.loadImage(s));

        let lastTs = Date.now();
        const tick = () => {
          if (!this.running) return;
          const now = Date.now();
          const dt = Math.min(0.05, (now - lastTs) / 1000);
          lastTs = now;
          this.updateWorld(dt, now);
          this.renderWorld(now);
          canvas.requestAnimationFrame(tick);
        };
        canvas.requestAnimationFrame(tick);
      });
  },

  async bootstrapOnline() {
    const app = getApp();
    const serverUrl = app.globalData.serverUrl;
    const wsUrl = app.globalData.wsUrl;
    let user = null;
    try {
      const savedId = wx.getStorageSync('duck_town_wx_uid');
      if (savedId) {
        try {
          const r = await requestJson(serverUrl, `/api/user/${encodeURIComponent(savedId)}`);
          user = r.user;
        } catch {
          user = null;
        }
      }
      if (!user) {
        const r = await requestJson(serverUrl, '/api/auth/guest', 'POST', { nickname: '微信小希' });
        user = r.user;
      }
      wx.setStorageSync('duck_town_wx_uid', user.id);
      this.applyUser(user);

      const fRes = await requestJson(serverUrl, `/api/friends/${encodeURIComponent(user.id)}`);
      this.setData({ friends: fRes.friends || [], pendingRequests: fRes.pendingRequests || [] });

      this.wsClient = new DuckTownWsClient(wsUrl, {
        onOpen: () => {
          this.setData({ connected: true });
          this.wsClient.send('player:join', {
            userId: this.data.user.id,
            nickname: this.data.user.nickname,
            avatarId: this.data.user.avatar_id,
            duckId: this.data.user.duck_id,
            roomId: DEFAULT_ROOM_ID,
            x: this.player.x,
            y: this.player.y,
          });
        },
        onClose: () => this.setData({ connected: false }),
        onEvent: (type, payload) => this.handleWsEvent(type, payload),
      });
      await this.wsClient.connect();
    } catch {
      this.setData({ connected: false });
    }
  },

  applyUser(user) {
    this.setData({
      user,
      currentAvatar: getAvatarMeta(user.avatar_id),
      currentDuck: getDuckMeta(user.duck_id),
      draftNickname: user.nickname,
      draftAvatarId: user.avatar_id,
    });
  },

  handleWsEvent(type, payload) {
    if (!payload) return;
    const myId = this.data.user.id;
    if (type === 'room:snapshot') {
      this.remotes.clear();
      (payload.players || []).forEach((p) => {
        if (p.userId !== myId) {
          const d4 = normalizeDir4(p.dir, 'down');
          const dPos = getDuckFollowTarget(p.x, p.y, d4);
          this.remotes.set(p.userId, {
            ...p,
            dir: d4,
            duckDir: d4,
            targetX: p.x,
            targetY: p.y,
            duckX: dPos.x,
            duckY: dPos.y,
            waddle: 0,
            bubble: '',
            bubbleUntil: 0,
            duckBubble: '',
            duckBubbleUntil: 0,
            emotePlaying: false,
            activeEmoteId: '',
            emoteStartedAt: 0,
            emoteEndAt: 0,
            emoteDuckGoal: null,
          });
        }
      });
      this.setData({ onlineCount: payload.onlineCount || 1 });
    } else if (type === 'player:joined' && payload.userId !== myId) {
      const d4 = normalizeDir4(payload.dir, 'down');
      const dPos = getDuckFollowTarget(payload.x, payload.y, d4);
      this.remotes.set(payload.userId, {
        ...payload,
        dir: d4,
        duckDir: d4,
        targetX: payload.x,
        targetY: payload.y,
        duckX: dPos.x,
        duckY: dPos.y,
        waddle: 0,
        bubble: '',
        bubbleUntil: 0,
        duckBubble: '',
        duckBubbleUntil: 0,
        emotePlaying: false,
        activeEmoteId: '',
        emoteStartedAt: 0,
        emoteEndAt: 0,
        emoteDuckGoal: null,
      });
      this.setData({ onlineCount: payload.onlineCount || this.remotes.size + 1 });
    } else if (type === 'player:left') {
      this.remotes.delete(payload.userId);
      this.setData({ onlineCount: payload.onlineCount || this.remotes.size + 1 });
    } else if (type === 'player:move' && payload.userId !== myId) {
      const r = this.remotes.get(payload.userId);
      if (r) {
        r.targetX = payload.x;
        r.targetY = payload.y;
        r.dir = normalizeDir4(payload.dir, r.dir || 'down');
        r.zone = payload.zone || r.zone;
      }
    } else if (type === 'player:updateProfile' && payload.userId !== myId) {
      const r = this.remotes.get(payload.userId);
      if (r) {
        r.nickname = payload.nickname;
        r.avatarId = payload.avatarId;
        r.duckId = payload.duckId;
      }
    } else if (type === 'player:emote' && payload.userId !== myId) {
      const r = this.remotes.get(payload.userId);
      if (r) {
        this.triggerDualEmote(r, { x: r.duckX, y: r.duckY, isRemote: true }, payload.emoteId || 'wave', payload.text, Date.now());
      }
    } else if (type === 'friends:sync') {
      this.setData({ friends: payload.friends || [], pendingRequests: payload.pendingRequests || [] });
    }
  },

  cancelEmoteOn(entity) {
    if (!entity) return;
    entity.emotePlaying = false;
    entity.activeEmoteId = '';
    entity.emoteDuckGoal = null;
  },

  spawnEmoteParticles(x, y, symbols, now) {
    for (let i = 0; i < 6; i += 1) {
      this.emoteParticles.push({
        x: x + (Math.random() - 0.5) * 44,
        y: y - 28 - Math.random() * 14,
        vx: (Math.random() - 0.5) * 26,
        vy: -36 - Math.random() * 24,
        sym: symbols[i % symbols.length],
        bornAt: now + i * 75,
        lifeMs: 880,
      });
    }
  },

  triggerDualEmote(actor, duckPos, emoteId, text, now) {
    actor.bubble = text;
    actor.bubbleUntil = now + 3400;
    actor.emotePlaying = true;
    actor.activeEmoteId = emoteId;
    actor.emoteStartedAt = now;
    actor.emoteEndAt = now + 1500;
    const dx = duckPos.x - actor.x;
    const dy = duckPos.y - actor.y;
    const side = dx >= 0 ? 1 : -1;

    if (emoteId === 'wave') {
      actor.dir = 'down';
      actor.emoteDuckGoal = { x: actor.x + side * 28, y: actor.y + 6 };
      this.spawnEmoteParticles(actor.x, actor.y - 20, ['👋', '✨', '🌟'], now);
    } else if (emoteId === 'quack') {
      actor.dir = calcDir4(dx, dy, 'down', 1);
      actor.duckBubble = '嘎嘎~';
      actor.duckBubbleUntil = now + 1500;
      actor.emoteDuckGoal = { x: actor.x + 34, y: actor.y + 10 };
      this.spawnEmoteParticles((actor.x + duckPos.x) / 2, actor.y - 20, ['🎵', '🎶', '⭐'], now);
    } else if (emoteId === 'love') {
      actor.dir = calcDir4(dx, dy, 'down', 1);
      actor.emoteDuckGoal = { x: actor.x + side * 16, y: actor.y + 4 };
      this.spawnEmoteParticles(actor.x + side * 8, actor.y - 30, ['❤️', '💖', '💗', '💕'], now);
    } else if (emoteId === 'game') {
      actor.dir = 'down';
      actor.emoteDuckGoal = null;
      this.spawnEmoteParticles(actor.x, actor.y - 18, ['🎮', '⭐', '🌟', '✨'], now);
    } else if (emoteId === 'shop') {
      actor.emoteDuckGoal = null;
      this.spawnEmoteParticles(actor.x, actor.y - 22, ['🧁', '🥐', '✨', '🌟'], now);
    } else {
      actor.emoteDuckGoal = null;
      this.spawnEmoteParticles(actor.x, actor.y - 20, ['😊', '✨', '💛'], now);
    }
  },

  startWalkTo(worldX, worldY) {
    this.cancelEmoteOn(this.player);
    const path = findSmoothPath(this.player.x, this.player.y, worldX, worldY);
    this.player.waypoints = path;
  },

  onCanvasTap(e) {
    if (this.data.activeModal || this.data.selectedRemote) return;
    const x = e.detail.x;
    const y = e.detail.y;
    const wx = x + this.camera.x;
    const wy = y + this.camera.y;

    // Check remote player tap
    for (const remote of this.remotes.values()) {
      if (Math.hypot(wx - remote.x, wy - (remote.y - 30)) < 48) {
        this.playAudio('click_pop');
        this.setData({ selectedRemote: remote });
        return;
      }
    }

    // Check building tap
    for (let i = 0; i < BUILDINGS_CONFIG.length; i += 1) {
      const b = BUILDINGS_CONFIG[i];
      if (Math.abs(wx - b.x) < 110 && Math.abs(wy - (b.y - 50)) < 110) {
        this.playAudio('click_pop');
        const doorX = b.x;
        const doorY = b.y + 72;
        if (Math.hypot(doorX - this.player.x, doorY - this.player.y) <= 260) {
          this.openModalByConfig(b.modal, b.shopTab);
        } else {
          this.player.pendingBuilding = b;
          this.startWalkTo(doorX, doorY);
        }
        return;
      }
    }

    this.player.pendingBuilding = null;
    this.startWalkTo(wx, wy);
  },

  onCanvasTouchMove(e) {
    if (this.data.activeModal || !e.touches || !e.touches[0]) return;
    const t = e.touches[0];
    const wx = t.clientX + this.camera.x;
    const wy = t.clientY + this.camera.y;
    const last = this.player.waypoints[this.player.waypoints.length - 1];
    if (!last || Math.hypot(wx - last.x, wy - last.y) > 40) {
      this.player.pendingBuilding = null;
      this.startWalkTo(wx, wy);
    }
  },

  updateWorld(dt, now) {
    const p = this.player;
    let moving = false;
    if (p.waypoints.length > 0) {
      const wp = p.waypoints[0];
      const dx = wp.x - p.x;
      const dy = wp.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        const step = Math.min(dist, 275 * dt);
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
        p.dir = calcDir4(dx, dy, p.dir, 3);
        moving = true;
      } else {
        p.x = wp.x;
        p.y = wp.y;
        p.waypoints.shift();
        if (p.waypoints.length === 0 && p.pendingBuilding) {
          const b = p.pendingBuilding;
          p.pendingBuilding = null;
          this.openModalByConfig(b.modal, b.shopTab);
        }
      }
    }

    if (moving) {
      p.walkPhase += dt * 11;
      const last = p.trail[p.trail.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 8) {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 48) p.trail.shift();
      }
      const nextZone = getZoneName(p.x, p.y);
      if (nextZone !== this.data.zoneName) {
        this.setData({ zoneName: nextZone });
      }
      if (this.wsClient) this.wsClient.emitMoveThrottled(p.x, p.y, p.dir);
    }

    if (p.emotePlaying && now >= p.emoteEndAt) {
      this.cancelEmoteOn(p);
    }
    if (p.emotePlaying && p.activeEmoteId === 'shop') {
      const lookSeq = ['left', 'right', 'left', 'right', 'down'];
      const spinSeq = ['down', 'right', 'up', 'left', 'down', 'right', 'down'];
      const elapsed = now - p.emoteStartedAt;
      p.dir = lookSeq[Math.min(lookSeq.length - 1, Math.floor(elapsed / 260))];
      this.duck.dir = spinSeq[Math.min(spinSeq.length - 1, Math.floor(elapsed / 190))];
    } else if (p.emotePlaying && p.activeEmoteId === 'quack') {
      const elapsed = now - p.emoteStartedAt;
      const angle = (elapsed / 1300) * Math.PI * 2;
      p.emoteDuckGoal = { x: p.x + Math.cos(angle) * 34, y: p.y + Math.sin(angle) * 20 };
      const spinSeq = ['down', 'right', 'up', 'left', 'down'];
      this.duck.dir = spinSeq[Math.min(spinSeq.length - 1, Math.floor(elapsed / 260))];
    }

    // Duck follows player breadcrumb trail or emote goal
    const behind = getDuckFollowTarget(p.x, p.y, p.dir);
    let goalX = behind.x;
    let goalY = behind.y;
    if (p.emotePlaying && p.emoteDuckGoal) {
      goalX = p.emoteDuckGoal.x;
      goalY = p.emoteDuckGoal.y;
    } else if (moving) {
      let acc = 0;
      let px = p.x;
      let py = p.y;
      for (let i = p.trail.length - 1; i >= 0; i -= 1) {
        const pt = p.trail[i];
        const seg = Math.hypot(px - pt.x, py - pt.y);
        if (acc + seg >= 48 && seg > 0.01) {
          const t = (48 - acc) / seg;
          goalX = px + (pt.x - px) * t;
          goalY = py + (pt.y - py) * t + 4;
          break;
        }
        acc += seg;
        px = pt.x;
        py = pt.y;
      }
    }
    const ddx = goalX - this.duck.x;
    const ddy = goalY - this.duck.y;
    const dDist = Math.hypot(ddx, ddy);
    const smooth = 1 - Math.exp(-7.8 * dt);
    this.duck.x += ddx * smooth;
    this.duck.y += ddy * smooth;
    if (!p.emotePlaying) {
      if (moving || dDist >= 6) {
        this.duck.waddle += dt * 13;
        this.duck.dir = calcDir4(ddx, ddy, this.duck.dir, 3);
      } else {
        this.duck.dir = p.dir;
      }
    }

    // Remote interpolation + 4-dir + emote cleanup
    const rLerp = 1 - Math.exp(-10 * dt);
    for (const r of this.remotes.values()) {
      const rdx = r.targetX - r.x;
      const rdy = r.targetY - r.y;
      const rDist = Math.hypot(rdx, rdy);
      if (rDist > 24 && r.emotePlaying) this.cancelEmoteOn(r);
      if (r.emotePlaying && now >= r.emoteEndAt) this.cancelEmoteOn(r);
      r.x += rdx * rLerp;
      r.y += rdy * rLerp;
      if (rDist > 3) r.dir = calcDir4(rdx, rdy, r.dir || 'down', 3);

      const rGoal = r.emotePlaying && r.emoteDuckGoal ? r.emoteDuckGoal : getDuckFollowTarget(r.x, r.y, r.dir || 'down');
      const rddx = rGoal.x - r.duckX;
      const rddy = rGoal.y - r.duckY;
      r.duckX += rddx * smooth;
      r.duckY += rddy * smooth;
      if (Math.hypot(rddx, rddy) >= 6) {
        r.waddle = (r.waddle || 0) + dt * 12;
        r.duckDir = calcDir4(rddx, rddy, r.duckDir || 'down', 3);
      } else {
        r.duckDir = r.dir || 'down';
      }
    }

    // Update floating emote particles
    this.emoteParticles = this.emoteParticles.filter((pt) => now < pt.bornAt + pt.lifeMs);
    for (let i = 0; i < this.emoteParticles.length; i += 1) {
      const pt = this.emoteParticles[i];
      if (now >= pt.bornAt) {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }
    }

    // Smooth camera follow clamped to world bounds
    const targetCamX = Math.max(0, Math.min(WORLD_WIDTH - this.viewW, p.x - this.viewW / 2));
    const targetCamY = Math.max(0, Math.min(WORLD_HEIGHT - this.viewH, p.y - this.viewH / 2));
    this.camera.x += (targetCamX - this.camera.x) * 0.14;
    this.camera.y += (targetCamY - this.camera.y) * 0.14;
    if (p.bubble && now > p.bubbleUntil) p.bubble = '';
  },

  renderWorld(now) {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.viewW, this.viewH);
    ctx.fillStyle = '#a8dc88';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    ctx.save();
    ctx.translate(-this.camera.x, -this.camera.y);

    // Roads, Plaza & Arcade Court
    ctx.fillStyle = '#efe2c6';
    ctx.fillRect(500, 350, 1400, 220);
    ctx.fillRect(1110, 460, 180, 900);
    ctx.fillRect(740, 990, 1160, 140);
    ctx.fillStyle = '#faf1de';
    ctx.beginPath();
    ctx.arc(1200, 820, 220, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3e8ff';
    ctx.fillRect(1560, 940, 510, 380);

    // Pond & Fountain
    const pondImg = this.loadImage('/assets/props/prop_lotus_pond.png');
    if (pondImg && pondImg.complete) ctx.drawImage(pondImg, 470 - 250, 1135 - 155, 500, 310);
    const fntImg = this.loadImage('/assets/props/prop_fountain.png');
    if (fntImg && fntImg.complete) ctx.drawImage(fntImg, 1200 - 104, 828 - 170, 208, 208);

    // Buildings
    BUILDINGS_CONFIG.forEach((b) => {
      const img = this.loadImage(b.asset);
      if (img && img.complete) ctx.drawImage(img, b.x - 140, b.y - 210, 280, 244);
      ctx.fillStyle = '#fffcf2';
      ctx.fillRect(b.x - 62, b.y + 26, 124, 24);
      ctx.fillStyle = '#5c3a21';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.name, b.x, b.y + 42);
    });

    // Click-to-walk path dots & destination pulse
    if (this.player.waypoints.length > 0) {
      const dest = this.player.waypoints[this.player.waypoints.length - 1];
      ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.beginPath();
      ctx.arc(dest.x, dest.y, 16 + Math.sin(now / 150) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      this.player.waypoints.forEach((wp) => {
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }

    // Draw entities Y-sorted (local + remote + ducks)
    const drawables = [
      {
        y: this.duck.y,
        draw: () =>
          this.drawDuck(
            ctx,
            this.duck.x,
            this.duck.y,
            this.data.user.duck_id,
            this.duck.waddle,
            this.duck.dir,
            this.player.emotePlaying ? this.player.activeEmoteId : '',
            now - this.player.emoteStartedAt,
            now < this.player.duckBubbleUntil ? this.player.duckBubble : ''
          ),
      },
      {
        y: this.player.y,
        draw: () =>
          this.drawAvatar(
            ctx,
            this.player.x,
            this.player.y,
            this.data.user.avatar_id,
            this.data.user.nickname,
            this.player.bubble,
            true,
            this.player.dir,
            this.player.emotePlaying ? this.player.activeEmoteId : '',
            now - this.player.emoteStartedAt
          ),
      },
    ];
    for (const r of this.remotes.values()) {
      drawables.push({
        y: r.duckY,
        draw: () =>
          this.drawDuck(
            ctx,
            r.duckX,
            r.duckY,
            r.duckId,
            r.waddle || 0,
            r.duckDir || r.dir || 'down',
            r.emotePlaying ? r.activeEmoteId : '',
            now - (r.emoteStartedAt || 0),
            now < (r.duckBubbleUntil || 0) ? r.duckBubble : ''
          ),
      });
      drawables.push({
        y: r.y,
        draw: () =>
          this.drawAvatar(
            ctx,
            r.x,
            r.y,
            r.avatarId,
            r.nickname,
            now < r.bubbleUntil ? r.bubble : '',
            false,
            r.dir || 'down',
            r.emotePlaying ? r.activeEmoteId : '',
            now - (r.emoteStartedAt || 0)
          ),
      });
    }
    drawables.sort((a, b) => a.y - b.y);
    drawables.forEach((d) => d.draw());

    // Render floating emote particles
    for (let i = 0; i < this.emoteParticles.length; i += 1) {
      const pt = this.emoteParticles[i];
      if (now < pt.bornAt) continue;
      const p = Math.min(1, (now - pt.bornAt) / pt.lifeMs);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pt.sym, pt.x, pt.y);
      ctx.restore();
    }

    ctx.restore();
  },

  drawAvatar(ctx, x, y, avatarId, nickname, bubble, isLocal, dir = 'down', emoteId = '', emoteElapsed = 0) {
    const meta = getAvatarMeta(avatarId);
    const img = this.loadImage(meta.asset);
    let jumpY = 0;
    let tilt = 0;
    let scaleX = 1;
    let scaleY = 1;
    if (emoteId) {
      const phase = emoteElapsed / 180;
      if (emoteId === 'wave') {
        jumpY = Math.abs(Math.sin(phase)) * 10;
        tilt = Math.sin(phase) * 0.16;
      } else if (emoteId === 'quack') {
        scaleX = 1.06;
        scaleY = 0.91;
        tilt = Math.sin(phase) * 0.08;
      } else if (emoteId === 'love') {
        const pulse = 1 + Math.sin(phase) * 0.08;
        scaleX = pulse;
        scaleY = pulse;
      } else if (emoteId === 'game') {
        jumpY = Math.abs(Math.sin(phase * 1.15)) * 16;
      } else {
        jumpY = Math.abs(Math.sin(phase)) * 6;
      }
    }
    if (img && img.complete) {
      ctx.save();
      ctx.translate(x, y - jumpY);
      ctx.rotate(tilt);
      ctx.scale((dir === 'left' ? -1 : 1) * scaleX, scaleY);
      ctx.drawImage(img, -26, -86, 52, 92);
      ctx.restore();
    }
    ctx.fillStyle = isLocal ? '#fffbeb' : '#f0f9ff';
    ctx.fillRect(x - 36, y - 110, 72, 20);
    ctx.fillStyle = isLocal ? '#78350f' : '#1e3a5f';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(nickname, x, y - 96);
    if (bubble) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 56, y - 140, 112, 24);
      ctx.fillStyle = '#78350f';
      ctx.fillText(bubble, x, y - 124);
    }
  },

  drawDuck(ctx, x, y, duckId, waddle, dir = 'down', emoteId = '', emoteElapsed = 0, duckBubble = '') {
    const meta = getDuckMeta(duckId);
    const img = this.loadImage(meta.asset);
    let bob = Math.abs(Math.sin(waddle)) * 4;
    let tilt = 0;
    if (emoteId) {
      const phase = emoteElapsed / 170;
      bob = Math.abs(Math.sin(phase)) * (emoteId === 'game' ? 14 : 9);
      tilt = Math.sin(phase) * 0.18;
    }
    if (img && img.complete) {
      ctx.save();
      ctx.translate(x, y - bob);
      ctx.rotate(tilt);
      if (dir === 'left' || dir < 0) ctx.scale(-1, 1);
      ctx.drawImage(img, -23, -56, 46, 60);
      ctx.restore();
    }
    if (duckBubble) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 32, y - 82, 64, 20);
      ctx.fillStyle = '#0369a1';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(duckBubble, x, y - 68);
    }
  },

  openModalByConfig(modal, shopTab) {
    this.setData({
      activeModal: modal,
      ...(shopTab ? { shopTab, filteredShopItems: SHOP_ITEMS.filter((i) => i.category === shopTab) } : {}),
    });
  },

  openModal(e) {
    const modal = e.currentTarget.dataset.modal;
    this.playAudio('click_pop');
    this.setData({ activeModal: modal });
  },

  closeModal() {
    this.stopMiniGame();
    this.playAudio('click_pop');
    this.setData({ activeModal: '' });
  },

  closeRemotePopup() {
    this.setData({ selectedRemote: null });
  },

  toggleSound() {
    this.setData({ soundEnabled: !this.data.soundEnabled });
  },

  onTeleportZone(e) {
    const { x, y, name } = e.currentTarget.dataset;
    const dest = snapToWalkableWorld(Number(x), Number(y));
    this.cancelEmoteOn(this.player);
    this.player.waypoints = [];
    this.player.x = dest.x;
    this.player.y = dest.y;
    const duckPos = getDuckFollowTarget(dest.x, dest.y, this.player.dir);
    this.duck.x = duckPos.x;
    this.duck.y = duckPos.y;
    this.duck.dir = this.player.dir;
    this.setData({ zoneName: name });
    if (this.wsClient) this.wsClient.emitMoveThrottled(dest.x, dest.y, this.player.dir);
    this.playAudio('click_pop');
  },

  onSendEmote(e) {
    if (this.data.emoteCooling) return;
    const id = e.currentTarget.dataset.id;
    const em = ALLOWED_EMOTES.find((item) => item.id === id);
    if (!em) return;
    this.setData({ emoteCooling: true, activeEmoteId: em.id });
    if (this.emoteCooldownTimer) clearTimeout(this.emoteCooldownTimer);
    this.emoteCooldownTimer = setTimeout(() => {
      this.setData({ emoteCooling: false, activeEmoteId: '' });
      this.emoteCooldownTimer = null;
    }, 1500);
    this.triggerDualEmote(this.player, this.duck, em.id, em.text, Date.now());
    this.playAudio(id === 'quack' ? 'quack' : 'click_pop');
    if (this.wsClient) this.wsClient.send('player:emote', { emoteId: em.id, text: em.text });
  },

  async petMyDuck() {
    const serverUrl = getApp().globalData.serverUrl;
    this.playAudio('quack');
    this.player.bubble = '🦆 嘎嘎嘎~';
    this.player.bubbleUntil = Date.now() + 2600;
    try {
      const r = await requestJson(serverUrl, '/api/user/pet-duck', 'POST', { userId: this.data.user.id });
      this.applyUser(r.user);
    } catch {
      this.applyUser({ ...this.data.user, mood: Math.min(100, this.data.user.mood + 6) });
    }
  },

  async onSelectDuck(e) {
    const duckId = e.currentTarget.dataset.id;
    const serverUrl = getApp().globalData.serverUrl;
    this.playAudio('quack');
    try {
      const r = await requestJson(serverUrl, '/api/user/profile', 'PATCH', { userId: this.data.user.id, duck_id: duckId });
      this.applyUser(r.user);
    } catch {
      this.applyUser({ ...this.data.user, duck_id: duckId });
    }
    if (this.wsClient) this.wsClient.send('duck:changeSkin', { duckId });
  },

  onNicknameInput(e) {
    this.setData({ draftNickname: e.detail.value });
  },

  onPickAvatar(e) {
    this.setData({ draftAvatarId: e.currentTarget.dataset.id });
  },

  async onSaveProfile() {
    const serverUrl = getApp().globalData.serverUrl;
    const patch = { userId: this.data.user.id, nickname: this.data.draftNickname.trim() || this.data.user.nickname, avatar_id: this.data.draftAvatarId };
    try {
      const r = await requestJson(serverUrl, '/api/user/profile', 'PATCH', patch);
      this.applyUser(r.user);
    } catch {
      this.applyUser({ ...this.data.user, nickname: patch.nickname, avatar_id: patch.avatar_id });
    }
    if (this.wsClient) {
      this.wsClient.send('player:updateProfile', {
        nickname: this.data.user.nickname,
        avatarId: this.data.user.avatar_id,
        duckId: this.data.user.duck_id,
      });
    }
    this.playAudio('coin');
    this.closeModal();
  },

  onShopTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ shopTab: tab, filteredShopItems: SHOP_ITEMS.filter((i) => i.category === tab) });
  },

  async onBuyItem(e) {
    const itemId = e.currentTarget.dataset.id;
    const serverUrl = getApp().globalData.serverUrl;
    try {
      const r = await requestJson(serverUrl, '/api/shop/buy', 'POST', { userId: this.data.user.id, itemId });
      this.applyUser(r.user);
      this.playAudio('feed_happy');
      wx.showToast({ title: `已购买 ${r.item.name}`, icon: 'success' });
    } catch (err) {
      wx.showToast({ title: err.message || '金币不足', icon: 'none' });
    }
  },

  onCopyFriendCode() {
    wx.setClipboardData({ data: this.data.user.friend_code });
  },

  onFriendCodeInput(e) {
    this.setData({ friendCodeInput: e.detail.value.toUpperCase() });
  },

  async onAddFriendByCode() {
    const code = this.data.friendCodeInput.trim();
    if (!code) return;
    const serverUrl = getApp().globalData.serverUrl;
    try {
      await requestJson(serverUrl, '/api/friends/request', 'POST', { fromUserId: this.data.user.id, targetCodeOrId: code });
      this.setData({ friendCodeInput: '' });
      wx.showToast({ title: '好友申请已发送', icon: 'success' });
    } catch (err) {
      wx.showToast({ title: err.message || '添加失败', icon: 'none' });
    }
  },

  async onRespondFriend(e) {
    const requestId = Number(e.currentTarget.dataset.id);
    const accept = e.currentTarget.dataset.accept === '1';
    const serverUrl = getApp().globalData.serverUrl;
    try {
      await requestJson(serverUrl, '/api/friends/respond', 'POST', { userId: this.data.user.id, requestId, accept });
      const fRes = await requestJson(serverUrl, `/api/friends/${encodeURIComponent(this.data.user.id)}`);
      this.setData({ friends: fRes.friends || [], pendingRequests: fRes.pendingRequests || [] });
    } catch {
      // ignore
    }
  },

  async onTeleportToFriend(e) {
    const targetUserId = e.currentTarget.dataset.id;
    if (!this.wsClient) return;
    try {
      const resp = await this.wsClient.sendWithAck('friend:teleport', { targetUserId });
      if (resp && resp.ok) {
        const dest = snapToWalkableWorld(resp.x, resp.y);
        this.player.waypoints = [];
        this.player.x = dest.x;
        this.player.y = dest.y;
        this.duck.x = dest.x - 50;
        this.duck.y = dest.y + 10;
        this.setData({ zoneName: resp.zone || getZoneName(dest.x, dest.y), activeModal: '' });
      }
    } catch {
      wx.showToast({ title: '传送失败', icon: 'none' });
    }
  },

  async onAddSelectedFriend() {
    if (!this.data.selectedRemote) return;
    const serverUrl = getApp().globalData.serverUrl;
    try {
      await requestJson(serverUrl, '/api/friends/request', 'POST', {
        fromUserId: this.data.user.id,
        targetCodeOrId: this.data.selectedRemote.friendCode || this.data.selectedRemote.userId,
      });
      wx.showToast({ title: '已发送好友申请', icon: 'success' });
    } catch {
      // ignore
    }
    this.setData({ selectedRemote: null });
  },

  onPetSelectedDuck() {
    if (!this.data.selectedRemote || !this.wsClient) return;
    this.playAudio('quack');
    this.wsClient.send('player:petDuck', { targetUserId: this.data.selectedRemote.userId });
    this.setData({ selectedRemote: null });
  },

  stopMiniGame() {
    if (this.mgTimer) {
      clearInterval(this.mgTimer);
      this.mgTimer = null;
    }
    if (this.mgLoopTimer) {
      clearInterval(this.mgLoopTimer);
      this.mgLoopTimer = null;
    }
    this.setData({ mgRunning: false });
  },

  startMiniGame() {
    this.stopMiniGame();
    this.mgDuckX = 135;
    this.mgItems = [];
    this.mgScoreVal = 0;
    let timeLeft = 20;
    this.setData({ mgRunning: true, mgScore: 0, mgTime: 20 });

    this.mgTimer = setInterval(async () => {
      timeLeft -= 1;
      this.setData({ mgTime: Math.max(0, timeLeft) });
      if (timeLeft <= 0) {
        this.stopMiniGame();
        const serverUrl = getApp().globalData.serverUrl;
        try {
          const r = await requestJson(serverUrl, '/api/minigame/score', 'POST', {
            userId: this.data.user.id,
            gameId: 'duck_catch_food',
            score: this.mgScoreVal,
          });
          this.applyUser(r.user);
          wx.showToast({ title: `获得 +${r.rewardCoins} 金币`, icon: 'success' });
        } catch {
          // ignore
        }
      }
    }, 1000);

    const query = wx.createSelectorQuery();
    query.select('#mgCanvas').fields({ node: true, size: true }).exec((res) => {
      if (!res || !res[0] || !res[0].node) return;
      const canvas = res[0].node;
      canvas.width = 270;
      canvas.height = 160;
      const ctx = canvas.getContext('2d');
      this.mgLoopTimer = setInterval(() => {
        if (Math.random() < 0.14) {
          this.mgItems.push({ x: 20 + Math.random() * 230, y: -10, vy: 5 + Math.random() * 3 });
        }
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(0, 0, 270, 160);
        ctx.fillStyle = '#86efac';
        ctx.fillRect(0, 136, 270, 24);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(this.mgDuckX, 130, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        for (let i = this.mgItems.length - 1; i >= 0; i -= 1) {
          const it = this.mgItems[i];
          it.y += it.vy;
          ctx.beginPath();
          ctx.arc(it.x, it.y, 7, 0, Math.PI * 2);
          ctx.fill();
          if (Math.abs(it.x - this.mgDuckX) < 22 && Math.abs(it.y - 128) < 18) {
            this.mgScoreVal += 10;
            this.setData({ mgScore: this.mgScoreVal });
            this.playAudio('coin');
            this.mgItems.splice(i, 1);
          } else if (it.y > 170) {
            this.mgItems.splice(i, 1);
          }
        }
      }, 40);
    });
  },

  onMgTouchMove(e) {
    if (!e.touches || !e.touches[0]) return;
    this.mgDuckX = Math.max(18, Math.min(252, e.touches[0].clientX * 0.7));
  },
});
