import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import MpNavBar, { MpButton, MpFooterBar, MpPage } from "../components/mp";
import ProductImage from "../components/ProductImage";
import { useUser } from "../context/UserContext";
import type { GroupBuyDetail } from "../types/api";
import { trackEvent } from "../utils/analytics";
import { formatProductUnitPrice } from "../utils/price";
import { STORE_NAME } from "../constants/brand";

function formatCountdown(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

interface GroupBuyPageProps {
  variant?: "default" | "share";
}

export default function GroupBuyPage({ variant = "default" }: GroupBuyPageProps) {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const productIdFromQuery = searchParams.get("product_id");
  const navigate = useNavigate();
  const { user } = useUser();
  const [detail, setDetail] = useState<GroupBuyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const [shareHint, setShareHint] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const isNew = id === "new";
  const groupBuyId = isNew ? null : id;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (isNew) {
        if (!productIdFromQuery) {
          throw new Error("缺少商品信息");
        }
        if (!user?.user_id) {
          setDetail(null);
          setError("请先登录后再发起拼单");
          return;
        }
        const created = await api.createGroupBuy(user.user_id, productIdFromQuery);
        trackEvent("group_buy_created", {
          group_buy_id: created.group_buy_id,
          product_id: created.product_id,
        });
        navigate(`/group-buy/${created.group_buy_id}`, { replace: true });
        return;
      }
      if (!groupBuyId) {
        throw new Error("拼单不存在");
      }
      setDetail(await api.getGroupBuy(groupBuyId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [groupBuyId, isNew, navigate, productIdFromQuery, user?.user_id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!detail || detail.status !== "open") {
      return;
    }
    const timer = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, [detail]);

  const secondsLeft = useMemo(() => {
    if (!detail || detail.status !== "open") {
      return 0;
    }
    void tick;
    return Math.max(
      0,
      Math.floor((Date.parse(detail.expires_at) - Date.now()) / 1000)
    );
  }, [detail, tick]);

  const isJoined = Boolean(
    user?.user_id && detail?.participants.some((p) => p.user_id === user.user_id)
  );

  const handleJoin = async () => {
    if (!user?.user_id || !detail) {
      setError("请先登录后再参与拼单");
      return;
    }
    setActing(true);
    setError(null);
    try {
      const updated = await api.joinGroupBuy(detail.group_buy_id, user.user_id);
      setDetail(updated);
      trackEvent("group_buy_joined", {
        group_buy_id: updated.group_buy_id,
        product_id: updated.product_id,
        status: updated.status,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "参与失败，请重试");
    } finally {
      setActing(false);
    }
  };

  const handleShare = async () => {
    if (!detail) {
      return;
    }
    const url = `${window.location.origin}${detail.share_path}`;
    const text = `快来跟我拼「${detail.product_name}」！${detail.target_size}人团 ¥${detail.group_price.toFixed(2)}，还差 ${Math.max(0, detail.target_size - detail.participant_count)} 人`;

    try {
      if (navigator.share) {
        await navigator.share({ title: `${STORE_NAME}拼单`, text, url });
        setShareHint("已唤起分享");
        return;
      }
    } catch {
      // fall through to copy
    }

    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setShareHint("链接已复制，发给好友即可参团");
    } catch {
      setShareHint(url);
    }
  };

  if (loading) {
    return (
      <MpPage>
        <MpNavBar title="拼单" showBack={variant === "default"} />
        <LoadingState text={isNew ? "正在发起拼单…" : "加载拼单详情…"} />
      </MpPage>
    );
  }

  if (error && !detail) {
    return (
      <MpPage>
        <MpNavBar title="拼单" showBack={variant === "default"} />
        <ErrorState message={error} onRetry={() => void load()} />
        <div className="px-4 pb-8 text-center">
          <Link to="/" className="text-sm text-pdd-red">
            返回首页
          </Link>
        </div>
      </MpPage>
    );
  }

  if (!detail) {
    return null;
  }

  const slotsRemaining = Math.max(0, detail.target_size - detail.participant_count);
  const progressPct = Math.min(
    100,
    Math.round((detail.participant_count / detail.target_size) * 100)
  );

  return (
    <MpPage footerBar={detail.status === "open" || detail.status === "success"}>
      {variant === "share" && (
        <header
          className="px-4 py-4 text-white"
          style={{ background: "linear-gradient(135deg, #ff6034, #e02e24)" }}
        >
          <p className="text-xs opacity-90">{STORE_NAME} · 好友邀您拼单</p>
          <h1 className="mt-1 text-lg font-semibold">{detail.product_name}</h1>
          <p className="mt-1 text-sm opacity-90">
            {detail.leader_display_name} 发起的 {detail.target_size} 人团
          </p>
        </header>
      )}

      {variant === "default" && (
        <MpNavBar
          title="拼单详情"
          subtitle={
            detail.status === "open"
              ? `还差 ${slotsRemaining} 人成团`
              : detail.status === "success"
                ? "拼单已成功"
                : "拼单已结束"
          }
          showBack
        />
      )}

      <div className="group-buy-hero mx-3 mt-3">
        <div className="group-buy-product">
          <div className="group-buy-thumb">
            <ProductImage
              product={{
                product_id: detail.product_id,
                product_name: detail.product_name,
                image_url: detail.product_image_url,
                category: null,
                shelf_zone: "",
              }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold text-wx-text">{detail.product_name}</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-xl font-bold text-pdd-red">
                ¥{detail.group_price.toFixed(2)}
              </span>
              <span className="text-xs text-wx-secondary line-through">
                {formatProductUnitPrice(detail.solo_price, detail.unit)}
              </span>
            </div>
            <p className="mt-1 text-xs text-pdd-red">
              {detail.target_size} 人团 · 成团享拼单价
            </p>
          </div>
        </div>

        {detail.status === "open" && (
          <p className="group-buy-countdown">
            剩余 {formatCountdown(secondsLeft)} 结束
          </p>
        )}

        <div className="group-buy-progress-wrap">
          <div className="group-buy-progress-bar" style={{ width: `${progressPct}%` }} />
        </div>
        <p className="text-center text-xs text-wx-secondary">
          已拼 {detail.participant_count}/{detail.target_size} 人
        </p>

        <div className="group-buy-avatars">
          {detail.participants.map((participant) => (
            <div key={participant.user_id} className="group-buy-avatar">
              <span className="group-buy-avatar-dot">
                {participant.display_name.slice(0, 1)}
              </span>
              <span className="group-buy-avatar-name">
                {participant.is_leader ? "团长" : participant.display_name.slice(0, 4)}
              </span>
            </div>
          ))}
          {Array.from({ length: slotsRemaining }).map((_, index) => (
            <div key={`empty-${index}`} className="group-buy-avatar group-buy-avatar-empty">
              <span className="group-buy-avatar-dot">?</span>
              <span className="group-buy-avatar-name">待加入</span>
            </div>
          ))}
        </div>
      </div>

      {detail.status === "success" && (
        <div className="mx-3 mt-3 rounded-xl bg-[#fff8f0] px-4 py-3 text-sm text-[#8a4b12] ring-1 ring-[#ffe4c4]">
          拼单成功！拼单价已生效，商品已加入您的购物车，可继续选购后一起结算。
        </div>
      )}

      {detail.status === "expired" && (
        <div className="mx-3 mt-3 rounded-xl bg-gray-50 px-4 py-3 text-sm text-wx-secondary">
          拼单已过期。您可以重新发起拼单，或单独购买。
        </div>
      )}

      {error && (
        <p className="mx-3 mt-3 text-center text-sm text-wx-red">{error}</p>
      )}

      {shareHint && (
        <p className="mx-3 mt-2 text-center text-xs text-pdd-red">{shareHint}</p>
      )}

      <div className="mx-3 mt-4 space-y-2 px-1 text-xs leading-relaxed text-wx-secondary">
        <p>· 发起或参与拼单后，邀请好友在限时内凑齐人数即可成团</p>
        <p>· 成团后拼单价生效，商品自动加入购物车，到店收银核销</p>
        <p>· 超时未成团则拼单失效，可重新发起</p>
      </div>

      <MpFooterBar stackOnNav={false}>
        {detail.status === "open" && !isJoined && (
          <MpButton block disabled={acting} onClick={() => void handleJoin()}>
            {acting ? "加入中…" : `参与拼单 · ¥${detail.group_price.toFixed(2)}`}
          </MpButton>
        )}
        {detail.status === "open" && isJoined && (
          <MpButton block variant="default" onClick={() => void handleShare()}>
            邀请好友参团
          </MpButton>
        )}
        {detail.status === "success" && (
          <Link to="/cart" className="mp-btn-primary mp-btn-block">
            去购物车 · 继续选购
          </Link>
        )}
        {detail.status === "expired" && (
          <Link
            to={`/group-buy/new?product_id=${encodeURIComponent(detail.product_id)}`}
            className="mp-btn-primary mp-btn-block"
          >
            重新发起拼单
          </Link>
        )}
        {(detail.status === "open" && isJoined) || detail.status === "success" ? (
          <Link to="/" className="mp-btn-default mp-btn-block mt-2">
            继续逛超市
          </Link>
        ) : null}
      </MpFooterBar>
    </MpPage>
  );
}
