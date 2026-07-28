import { useState } from "react";
import type { CashRewardShareStatus } from "../../types/api";

function buildShareUrl(sharePath: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}${sharePath}`;
}

export default function ShareBoostPanel({
  share,
  onCopied,
}: {
  share: CashRewardShareStatus;
  onCopied?: () => void;
}) {
  const [copyHint, setCopyHint] = useState<string | null>(null);
  const shareUrl = buildShareUrl(share.share_path);
  const progressPct = Math.min(
    100,
    (share.helps_received_today / share.max_helps_per_day) * 100
  );

  const handleShare = async () => {
    setCopyHint(null);
    const title = "厚宁超市 · 帮我助力领现金";
    const text = "点一下帮我加速提现，助力红包随机到账";

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, text, url: shareUrl });
        onCopied?.();
        return;
      } catch {
        /* fall through to copy */
      }
    }

    try {
      await navigator.clipboard.writeText(`${text}\n${shareUrl}`);
      setCopyHint("链接已复制，发给微信好友吧");
      onCopied?.();
    } catch {
      setCopyHint("请手动复制链接分享");
    }
  };

  return (
    <div className="cash-share-panel">
      <div className="cash-share-header">
        <div>
          <p className="cash-share-title">邀请好友助力加速</p>
          <p className="cash-share-desc">
            每位好友助力随机红包，今日最多 {share.max_helps_per_day} 人
          </p>
        </div>
        <button type="button" className="cash-share-btn" onClick={() => void handleShare()}>
          去分享
        </button>
      </div>

      <div className="cash-share-progress">
        <div className="cash-share-progress-track">
          <div className="cash-share-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
        <p className="cash-share-progress-text">
          今日已得 {share.helps_received_today}/{share.max_helps_per_day} 次助力
          {share.remaining_helps_today > 0
            ? ` · 还可邀请 ${share.remaining_helps_today} 人`
            : " · 今日已满"}
        </p>
      </div>

      {copyHint && <p className="cash-share-copy-hint">{copyHint}</p>}
    </div>
  );
}
