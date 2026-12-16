import { InviteButtons } from './PairDesk';
import { getAnyDuckDisplay } from '../constants/catalogV2';
import { useGameStore } from '../store/useGameStore';
import { playSound } from '../utils/audio';
import { SkinCanvasPreview } from './SkinCanvasPreview';

export function PlayerPopupCard() {
  const selectedPlayerId = useGameStore((s) => s.selectedPlayerId);
  const remotePlayers = useGameStore((s) => s.remotePlayers);
  const friends = useGameStore((s) => s.friends);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);
  const sendFriendRequest = useGameStore((s) => s.sendFriendRequest);
  const sendEmote = useGameStore((s) => s.sendEmote);
  const petRemoteDuck = useGameStore((s) => s.petRemoteDuck);

  if (!selectedPlayerId) return null;
  const target = remotePlayers[selectedPlayerId];
  if (!target) return null;

  const duck = getAnyDuckDisplay(target.duckId);
  const isFriend = friends.some((f) => f.id === target.userId);

  return (
    <div
      data-testid="player-popup"
      className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="wood-card modal-pop rounded-3xl w-full max-w-sm p-5 relative">
        <button
          type="button"
          data-testid="close-player-popup"
          onClick={() => {
            playSound('click_pop');
            setSelectedPlayerId(null);
          }}
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white hover:bg-amber-100 border border-amber-300 text-amber-950 font-bold cursor-pointer"
        >
          ✕
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-16 h-16 rounded-2xl bg-sky-100 border-2 border-amber-300 flex items-end justify-center p-1 shrink-0">
            <SkinCanvasPreview pool="avatar" skinId={target.avatarId} width={48} height={54} />
            <SkinCanvasPreview pool="duck" skinId={target.duckId} width={34} height={34} className="-ml-2" />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-extrabold text-amber-950 truncate">{target.nickname}</h3>
            <p className="text-xs text-amber-800">带着「{duck.label}」柯尔鸭散步中</p>
            <p className="text-[11px] text-amber-700 mt-0.5">📍 {target.zone}</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={isFriend}
            data-testid="btn-popup-add-friend"
            onClick={async () => {
              await sendFriendRequest(target.friendCode || target.userId);
              setSelectedPlayerId(null);
            }}
            className={`btn-cute py-2.5 rounded-2xl text-xs font-bold cursor-pointer ${
              isFriend
                ? 'bg-emerald-100 text-emerald-700 cursor-default'
                : 'bg-emerald-400 hover:bg-emerald-300 text-emerald-950'
            }`}
          >
            {isFriend ? '✓ 已是好友' : '➕ 加好友'}
          </button>

          <button
            type="button"
            data-testid="btn-popup-wave"
            onClick={() => {
              sendEmote('wave');
              setSelectedPlayerId(null);
            }}
            className="btn-cute py-2.5 rounded-2xl bg-sky-300 hover:bg-sky-200 text-sky-950 text-xs font-bold cursor-pointer"
          >
            👋 打招呼
          </button>

          <button
            type="button"
            data-testid="btn-popup-pet-duck"
            onClick={() => {
              petRemoteDuck(target.userId);
              setSelectedPlayerId(null);
            }}
            className="btn-cute py-2.5 rounded-2xl bg-amber-300 hover:bg-amber-200 text-amber-950 text-xs font-bold cursor-pointer"
          >
            🦆 摸鸭鸭
          </button>
        </div>
        <InviteButtons target={target.userId}/>
      </div>
    </div>
  );
}
