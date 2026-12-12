export type RuntimePlatform =
  | 'electron-win'
  | 'electron-mac'
  | 'ios-capacitor'
  | 'web-mobile'
  | 'web-desktop';

interface CapacitorWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
  };
}

export function detectPlatform(): RuntimePlatform {
  const cap = (window as unknown as CapacitorWindow).Capacitor;
  if (cap?.isNativePlatform?.() || cap?.getPlatform?.() === 'ios') {
    return 'ios-capacitor';
  }
  const ua = navigator.userAgent || '';
  if (window.electronAPI?.isElectron) {
    return /Macintosh|Mac OS X/i.test(ua) ? 'electron-mac' : 'electron-win';
  }
  if (/iPhone|iPad|iPod|Android/i.test(ua)) {
    return 'web-mobile';
  }
  return 'web-desktop';
}

export function getPlatformLabel(platform: RuntimePlatform): string {
  switch (platform) {
    case 'electron-win':
      return 'Windows 桌面版';
    case 'electron-mac':
      return 'macOS 桌面版';
    case 'ios-capacitor':
      return 'iOS 移动版';
    case 'web-mobile':
      return '移动网页版';
    default:
      return '桌面网页版';
  }
}

export function isCompactTouchDevice(): boolean {
  const p = detectPlatform();
  return p === 'ios-capacitor' || p === 'web-mobile' || window.innerWidth <= 900 || window.innerHeight <= 460;
}

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    return true;
  } catch {
    return false;
  }
}
