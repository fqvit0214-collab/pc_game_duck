import { useEffect, useRef } from 'react';
import { getAvatarMeta, getDuckMeta } from '../constants/catalog';
import { AVATAR_SKIN_V2_MAP, DUCK_SKIN_V2_MAP } from '../constants/catalogV2';
import { renderSkinPreviewToCanvas } from '../game/v2CanvasRenderer';
import type { SkinPoolType } from '../types/game';

interface SkinCanvasPreviewProps {
  pool: SkinPoolType;
  skinId: string;
  width?: number;
  height?: number;
  expr?: string;
  act?: string;
  className?: string;
}

export function SkinCanvasPreview({
  pool,
  skinId,
  width = 84,
  height = 84,
  expr = 'happy',
  act = 'idle',
  className = '',
}: SkinCanvasPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const v2Skin = pool === 'duck' ? DUCK_SKIN_V2_MAP[skinId] : AVATAR_SKIN_V2_MAP[skinId];

  useEffect(() => {
    if (!v2Skin || !canvasRef.current) return;
    renderSkinPreviewToCanvas(canvasRef.current, pool, v2Skin, { expr, act });
  }, [v2Skin, pool, expr, act, width, height]);

  if (v2Skin) {
    return (
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className={`block shrink-0 ${className}`}
      />
    );
  }

  const classic = pool === 'duck' ? getDuckMeta(skinId) : getAvatarMeta(skinId);
  return (
    <img
      src={classic.asset}
      alt={classic.label}
      className={`object-contain shrink-0 ${className}`}
      style={{ width, height }}
    />
  );
}
