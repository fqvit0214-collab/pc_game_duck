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
