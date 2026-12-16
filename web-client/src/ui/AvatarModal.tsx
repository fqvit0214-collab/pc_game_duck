import { useState } from 'react';
import { AVATAR_CATALOG } from '../constants/catalog';
import { getAnyAvatarDisplay } from '../constants/catalogV2';
import { useGameStore } from '../store/useGameStore';
import { playSound } from '../utils/audio';
import { SkinCanvasPreview } from './SkinCanvasPreview';
import { gameEventBus } from '../game/eventBus';

export function AvatarModal() {
  const user = useGameStore((s) => s.user);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const showToast = useGameStore((s) => s.showToast);

  const [nickname, setNickname] = useState(user.nickname);
  const [selectedAvatar, setSelectedAvatar] = useState(user.avatar_id);
  const [saving, setSaving] = useState(false);

  const currentAvatar = getAnyAvatarDisplay(selectedAvatar);

  const handleSave = async () => {
    const trimmed = nickname.trim();
    if (!trimmed) {
      showToast('请给自己起一个可爱的昵称哦');
      return;
    }
    setSaving(true);
    await updateProfile({ nickname: trimmed, avatar_id: selectedAvatar });
    setSaving(false);
    playSound('coin');
    showToast('✨ 形象已保存并同步给小镇好友！');
    setActiveModal(null);
  };

  return (
    <div
      data-testid="modal-avatar"
      className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="wood-card modal-pop rounded-3xl w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-gradient-to-r from-sky-100 via-cyan-50 to-amber-50 border-b-2 border-amber-200 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-amber-950">👕 我的形象自定义</h2>
            <p className="text-xs text-amber-800">选择 6 套经典服装并修改昵称，也可前往图鉴搭配人物造型和腰饰</p>
          </div>
          <button
            type="button"
            data-testid="close-modal"
            onClick={() => {
              playSound('click_pop');
              setActiveModal(null);
            }}
            className="w-8 h-8 rounded-full bg-white hover:bg-amber-100 border border-amber-300 text-amber-950 font-bold cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        <div className="p-5 overflow-y-auto custom-scroll grid grid-cols-1 sm:grid-cols-5 gap-4">
          <div className="sm:col-span-2 bg-gradient-to-b from-amber-50 to-emerald-50 rounded-2xl border-2 border-amber-200 p-4 flex flex-col items-center justify-between">
            <div className="flex items-end justify-center gap-1 h-44 w-full">
              <SkinCanvasPreview pool="avatar" skinId={selectedAvatar} width={132} height={152} className="drop-shadow" />
              <SkinCanvasPreview pool="duck" skinId={user.duck_id} width={88} height={96} className="drop-shadow -ml-3" />
            </div>
            <div className="text-xs font-bold text-amber-900 bg-white/80 px-3 py-1 rounded-full border border-amber-200 mt-1">
              {currentAvatar.label}
            </div>
            <div className="mt-3 w-full">
              <label className="text-[11px] text-amber-900 font-bold block mb-1">我的昵称（最多 12 字）</label>
              <input
                type="text"
                data-testid="input-nickname"
                maxLength={12}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border-2 border-amber-300 bg-white text-sm font-bold text-amber-950 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>
          </div>

          <div className="sm:col-span-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5 content-start">
            {AVATAR_CATALOG.map((item) => {
              const active = item.id === selectedAvatar;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`avatar-option-${item.id}`}
                  onClick={() => {
                    playSound('click_pop');
                    setSelectedAvatar(item.id);
                    gameEventBus.emit('game:localProfilePreview', {
                      nickname: user.nickname,
                      avatarId: item.id,
                      duckId: user.duck_id,
                    });
                  }}
                  className={`relative rounded-2xl p-2.5 flex flex-col items-center gap-1.5 border-2 transition cursor-pointer ${
                    active
                      ? 'bg-amber-100 border-amber-500 shadow-md ring-2 ring-amber-300/80 scale-[1.02]'
                      : 'bg-white/95 border-amber-200 hover:bg-amber-50 hover:-translate-y-0.5'
                  }`}
                >
                  {active && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center shadow-sm">
                      ✓
                    </span>
                  )}
                  <img src={item.asset} alt={item.label} className="h-24 object-contain drop-shadow-sm" />
                  <span className="text-[11px] font-extrabold text-amber-950 text-center whitespace-nowrap leading-tight">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-5 py-3 bg-amber-50 border-t-2 border-amber-200 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-amber-800">我的好友码：{user.friend_code}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playSound('click_pop');
                useGameStore.getState().openCollection('wardrobe_v2','avatar');
              }}
              className="btn-cute px-3.5 py-2 rounded-full bg-purple-100 hover:bg-purple-200 border border-purple-300 text-purple-950 text-xs font-extrabold cursor-pointer"
            >
              ✨ 人物与腰饰图鉴
            </button>
            <button
              type="button"
              disabled={saving}
              data-testid="btn-save-avatar"
              onClick={() => void handleSave()}
              className="btn-cute px-6 py-2 rounded-full bg-amber-400 hover:bg-amber-300 border border-amber-500 text-amber-950 text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? '保存中...' : '保存形象'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
