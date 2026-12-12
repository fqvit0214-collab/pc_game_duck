import { useState } from 'react';
import { ALLOWED_EMOTES, getAvatarMeta, getDuckMeta } from '../constants/catalog';
import { useGameStore } from '../store/useGameStore';
import { playSound } from '../utils/audio';
import { copyTextSafely } from '../utils/platform';

export function FriendsModal() {
  const user = useGameStore((s) => s.user);
  const friends = useGameStore((s) => s.friends);
  const pendingRequests = useGameStore((s) => s.pendingRequests);
  const sendFriendRequest = useGameStore((s) => s.sendFriendRequest);
  const respondFriendRequest = useGameStore((s) => s.respondFriendRequest);
  const teleportToFriend = useGameStore((s) => s.teleportToFriend);
  const sendEmote = useGameStore((s) => s.sendEmote);
  const showToast = useGameStore((s) => s.showToast);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const [codeInput, setCodeInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleCopyCode = () => {
    void copyTextSafely(user.friend_code);
    playSound('click_pop');
    showToast(`📋 好友码 ${user.friend_code} 已复制！`);
  };

  const handleAddByCode = async () => {
    if (!codeInput.trim()) return;
    setSubmitting(true);
    const ok = await sendFriendRequest(codeInput.trim());
    setSubmitting(false);
    if (ok) {
      setCodeInput('');
    }
  };

  return (
    <div
      data-testid="modal-friends"
      className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="wood-card modal-pop rounded-3xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-gradient-to-r from-emerald-100 via-teal-50 to-sky-50 border-b-2 border-amber-200 flex items-center justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-amber-950">🤝 好友与联机互动</h2>
            <p className="text-xs text-amber-800">好友码加好友、一键传送去找 TA、儿童安全预设表情交流</p>
          </div>
          <button
            type="button"
            data-testid="close-modal"
            onClick={() => {
              playSound('click_pop');
              setActiveModal(null);
            }}
            className="w-8 h-8 rounded-full bg-white hover:bg-emerald-200 border border-amber-300 text-amber-950 font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* My Friend Code + Add Friend Bar */}
        <div className="px-5 py-3 bg-amber-50/90 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 bg-sky-50 border border-sky-200 rounded-full px-3 py-1.5">
            <span className="text-xs font-bold text-amber-950">
              我的好友码：
              <span data-testid="my-friend-code" className="text-sky-700 tracking-wider">
                {user.friend_code}
              </span>
            </span>
            <button
              type="button"
              data-testid="btn-copy-code"
              onClick={handleCopyCode}
              className="text-[11px] px-2 py-0.5 rounded-full bg-amber-300 hover:bg-amber-200 text-amber-950 font-bold cursor-pointer"
            >
              复制
            </button>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              data-testid="input-friend-code"
              placeholder="输入好友码 (DUCK-XXXX)"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              className="w-52 sm:w-56 px-3.5 py-1.5 rounded-full border-2 border-amber-300 bg-white text-xs font-bold text-amber-950 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <button
              type="button"
              disabled={submitting}
              data-testid="btn-add-friend-code"
              onClick={() => void handleAddByCode()}
              className="btn-cute px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 border border-amber-500 text-amber-950 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              ➕ 添加好友
            </button>
          </div>
        </div>

        {/* Pending Requests & Friends List */}
        <div className="p-5 overflow-y-auto custom-scroll space-y-4 flex-1">
          <div>
            <div className="text-xs font-bold text-amber-900 mb-2">
              🦆 新的好友申请 ({pendingRequests.length})
            </div>
            {pendingRequests.length === 0 ? (
              <div className="text-xs text-amber-700/80 bg-white/70 rounded-2xl border border-amber-200/80 px-4 py-3">
                暂无待处理的好友申请，去小镇喷泉广场认识新小伙伴吧！
              </div>
            ) : (
              <div className="space-y-2">
                {pendingRequests.map((req) => {
                  const av = getAvatarMeta(req.avatar_id);
                  const dk = getDuckMeta(req.duck_id);
                  return (
                    <div
                      key={req.requestId}
                      data-testid={`pending-req-${req.requestId}`}
                      className="bg-white rounded-2xl border-2 border-amber-200 px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex items-end shrink-0">
                          <img src={av.asset} alt={av.label} className="w-10 h-10 object-contain" />
                          <img src={dk.asset} alt={dk.label} className="w-8 h-8 object-contain -ml-2" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-amber-950 truncate">{req.nickname}</div>
                          <div className="text-[11px] text-amber-700">申请加你为好友 ({req.friend_code})</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          data-testid={`btn-accept-req-${req.requestId}`}
                          onClick={() => void respondFriendRequest(req.requestId, true)}
                          className="btn-cute px-3.5 py-1.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-emerald-950 text-xs font-bold cursor-pointer"
                        >
                          ✓ 同意
                        </button>
                        <button
                          type="button"
                          data-testid={`btn-ignore-req-${req.requestId}`}
                          onClick={() => void respondFriendRequest(req.requestId, false)}
                          className="px-3 py-1.5 rounded-full bg-stone-200 hover:bg-stone-300 text-stone-700 text-xs font-bold cursor-pointer"
                        >
                          ✕ 忽略
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <div className="text-xs font-bold text-amber-900 mb-2">
              🟢 我的好友 ({friends.length})
            </div>
            {friends.length === 0 ? (
              <div className="text-xs text-amber-700/80 bg-white/70 rounded-2xl border border-amber-200/80 px-4 py-3">
                还没有好友哦，可以在地图里点击小伙伴，或者输入好友码添加！
              </div>
            ) : (
              <div className="space-y-2">
                {friends.map((friend) => {
                  const av = getAvatarMeta(friend.avatar_id);
                  const dk = getDuckMeta(friend.duck_id);
                  return (
                    <div
                      key={friend.id}
                      data-testid={`friend-row-${friend.id}`}
                      className="bg-white rounded-2xl border-2 border-amber-200 px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex items-end shrink-0">
                          <img src={av.asset} alt={av.label} className="w-10 h-10 object-contain" />
                          <img src={dk.asset} alt={dk.label} className="w-8 h-8 object-contain -ml-2" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-amber-950 truncate">{friend.nickname}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                              {dk.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-amber-800 flex items-center gap-1">
                            <span
                              className={`w-2 h-2 rounded-full inline-block ${
                                friend.online ? 'bg-emerald-500' : 'bg-stone-300'
                              }`}
                            />
                            {friend.online ? `在线 · 当前位置：${friend.zone}` : '离线'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={!friend.online}
                          data-testid={`btn-teleport-friend-${friend.id}`}
                          onClick={() => void teleportToFriend(friend.id)}
                          className="btn-cute px-3.5 py-1.5 rounded-full bg-sky-400 hover:bg-sky-300 text-white text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          🚀 去找TA
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            sendEmote('wave');
                            showToast(`👋 已向「${friend.nickname}」挥手打招呼！`);
                          }}
                          className="btn-cute px-3 py-1.5 rounded-full bg-amber-300 hover:bg-amber-200 text-amber-950 text-xs font-bold cursor-pointer"
                        >
                          👋 打招呼
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Safe Emote Footer */}
        <div className="px-5 py-2.5 bg-amber-50 border-t-2 border-amber-200 flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-amber-900">快捷表情：</span>
          <div className="flex items-center gap-2">
            {ALLOWED_EMOTES.slice(0, 5).map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => {
                  sendEmote(em.id);
                  setActiveModal(null);
                }}
                title={em.text}
                className="w-10 h-9 rounded-xl bg-white hover:bg-amber-100 border border-amber-300 text-lg flex items-center justify-center cursor-pointer"
              >
                {em.emoji}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
