export type SoundKey = 'quack' | 'click_pop' | 'coin' | 'friend_join' | 'feed_happy';

const SOUND_PATHS: Record<SoundKey, string> = {
  quack: 'assets/audio/quack.wav',
  click_pop: 'assets/audio/click_pop.wav',
  coin: 'assets/audio/coin.wav',
  friend_join: 'assets/audio/friend_join.wav',
  feed_happy: 'assets/audio/feed_happy.wav',
};

let soundEnabled = true;
const audioCache = new Map<SoundKey, HTMLAudioElement>();
let webAudioCtx: AudioContext | null = null;

export function getWebAudio(): AudioContext | null {
  if (!soundEnabled) return null;
  try {
    if (!webAudioCtx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) webAudioCtx = new AC();
    }
    if (webAudioCtx && webAudioCtx.state === 'suspended') {
      void webAudioCtx.resume().catch(() => {});
    }
    return webAudioCtx;
  } catch {
    return null;
  }
}

export function playTone(
  freq: number,
  dur = 0.12,
  type: OscillatorType = 'sine',
  vol = 0.08,
  endFreq: number | null = null
): void {
  const ctx = getWebAudio();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + dur);
    }
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch {
    // Ignore audio synthesis errors
  }
}

export function playFanfare(): void {
  if (!soundEnabled) return;
  [523, 659, 784, 1046].forEach((freq, idx) => {
    window.setTimeout(() => playTone(freq, 0.18, 'triangle', 0.09), idx * 75);
  });
}

export function setAudioEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

export function isAudioEnabled(): boolean {
  return soundEnabled;
}

export function playSound(key: SoundKey): void {
  if (!soundEnabled) return;
  try {
    let base = audioCache.get(key);
    if (!base) {
      base = new Audio(SOUND_PATHS[key]);
      base.preload = 'auto';
      audioCache.set(key, base);
    }
    const node = base.cloneNode(true) as HTMLAudioElement;
    node.volume = key === 'click_pop' ? 0.5 : 0.7;
    const playPromise = node.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Ignore autoplay restrictions before first user gesture
      });
    }
  } catch {
    // Ignore audio errors in headless environments
  }
}

export function playEmoteAudio(emoteId: string): void {
  if (!soundEnabled) return;
  const id = emoteId === 'heart' ? 'love' : emoteId;
  switch (id) {
    case 'wave':
      playSound('click_pop');
      playTone(587, 0.11, 'sine', 0.08, 784);
      window.setTimeout(() => playTone(880, 0.14, 'triangle', 0.07), 110);
      break;
    case 'quack':
      playSound('quack');
      break;
    case 'love':
      playSound('feed_happy');
      playTone(659, 0.12, 'sine', 0.07, 784);
      window.setTimeout(() => playTone(987, 0.16, 'sine', 0.07), 120);
      break;
    case 'game':
      playFanfare();
      break;
    case 'shop':
      playSound('coin');
      playTone(740, 0.1, 'triangle', 0.07);
      window.setTimeout(() => playTone(987, 0.14, 'triangle', 0.07), 95);
      break;
    default:
      playSound('click_pop');
      playTone(660, 0.1, 'sine', 0.06, 880);
      break;
  }
}
