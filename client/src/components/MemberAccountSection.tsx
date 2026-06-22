import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { MpButton, MpCell, MpCellGroup } from "../components/mp";
import { setStoredSessionToken } from "../utils/storage";
import type { PosDemoMember, PosPurchase, User } from "../types/api";

interface MemberAccountSectionProps {
  user: User;
  isWechatLoggedIn: boolean;
  onUserUpdated: (user: User) => void;
  disabled?: boolean;
}

function formatPurchaseTime(iso: string): string {
  const date = new Date(iso);
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export default function MemberAccountSection({
  user,
  isWechatLoggedIn,
  onUserUpdated,
  disabled = false,
}: MemberAccountSectionProps) {
  const [wechatMode, setWechatMode] = useState<"mock" | "live">("mock");
  const [posMode, setPosMode] = useState<"mock" | "live">("mock");
  const [pilotStoreId, setPilotStoreId] = useState("");
  const [demoMembers, setDemoMembers] = useState<PosDemoMember[]>([]);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [cardNo, setCardNo] = useState("");
  const [purchases, setPurchases] = useState<PosPurchase[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadPosPurchases = useCallback(async () => {
    if (!isWechatLoggedIn) {
      return;
    }
    try {
      const result = await api.getPosPurchases(5);
      setPurchases(result.purchases);
    } catch {
      setPurchases([]);
    }
  }, [isWechatLoggedIn]);

  useEffect(() => {
    void (async () => {
      try {
        const status = await api.getIntegrationStatus();
        setWechatMode(status.wechat_mode);
        setPosMode(status.pos_mode);
        setPilotStoreId(status.pilot_store_id);
        if (status.pos_mode === "mock") {
          const demo = await api.getPosDemoMembers();
          setDemoMembers(demo.members);
        }
      } catch {
        // ignore status load errors
      }
    })();
  }, []);

  useEffect(() => {
    if (user.pos_member_id) {
      void loadPosPurchases();
    }
  }, [user.pos_member_id, loadPosPurchases]);

  const handleWechatLogin = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const code =
        wechatMode === "mock"
          ? `mock_${user.user_id.slice(0, 8)}`
          : prompt("请输入微信小程序 wx.login 返回的 code")?.trim();

      if (!code) {
        setError("已取消微信登录");
        return;
      }

      const result = await api.loginWithWechat({
        code,
        merge_user_id: user.user_id,
      });

      setStoredSessionToken(result.session_token);
      onUserUpdated(result.user);
      setMessage(
        result.merged
          ? "微信登录成功，已合并当前匿名数据"
          : "微信登录成功"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "微信登录失败");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api.logout();
      setMessage("已退出登录，本地仍保留匿名使用");
    } catch (err) {
      setError(err instanceof Error ? err.message : "退出失败");
    } finally {
      setBusy(false);
    }
  };

  const handleBindPos = async () => {
    if (!isWechatLoggedIn) {
      setError("请先完成微信登录，再绑定超市会员");
      return;
    }

    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await api.bindPosMember({
        phone: phone.trim() || undefined,
        member_card_no: cardNo.trim() || undefined,
      });
      onUserUpdated(result.user);
      setMessage(
        `已绑定 ${result.member.member_name}（${result.member.tier}），同步 ${result.synced_purchases} 笔门店消费`
      );
      await loadPosPurchases();
    } catch (err) {
      setError(err instanceof Error ? err.message : "绑定失败");
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (member: PosDemoMember) => {
    setPhone(member.phone);
    setCardNo(member.member_card_no);
  };

  return (
    <div className="space-y-3">
      <MpCellGroup>
        <MpCell
          label="微信登录"
          desc={
            isWechatLoggedIn
              ? user.wechat_nickname ?? "已绑定微信"
              : wechatMode === "mock"
                ? "开发模式：模拟微信授权"
                : "使用微信小程序 code 登录"
          }
          extra={
            isWechatLoggedIn ? (
              <span className="text-wx-xs text-pdd-red">已登录</span>
            ) : (
              <MpButton disabled={busy || disabled} onClick={() => void handleWechatLogin()}>
                登录
              </MpButton>
            )
          }
        />
        {isWechatLoggedIn && (
          <MpCell
            label="退出登录"
            desc="退出后将以新的匿名身份继续使用"
            extra={
              <MpButton variant="default" disabled={busy || disabled} onClick={() => void handleLogout()}>
                退出
              </MpButton>
            }
          />
        )}
      </MpCellGroup>

      <MpCellGroup>
        <MpCell
          label="试点门店"
          desc={`POS 模式：${posMode === "mock" ? "模拟" : "真实对接"} · ${pilotStoreId}`}
        />
        {user.pos_member_id ? (
          <>
            <MpCell
              label="超市会员"
              desc={`${user.pos_member_card_no} · ${user.pos_member_tier ?? "普通"}`}
              extra={
                user.pos_member_points != null ? (
                  <span className="text-wx-xs text-wx-secondary">{user.pos_member_points} 积分</span>
                ) : undefined
              }
            />
            {purchases.length > 0 && (
              <MpCell
                label="最近门店消费"
                desc={purchases
                  .map(
                    (purchase) =>
                      `${formatPurchaseTime(purchase.purchased_at)} ¥${purchase.total_amount.toFixed(2)} · ${purchase.product_names.slice(0, 2).join("、")}`
                  )
                  .join("\n")}
              />
            )}
          </>
        ) : (
          <>
            <div className="space-y-3 px-4 py-3">
              <label className="block">
                <span className="mb-1 block text-wx-xs text-wx-secondary">手机</span>
                <input
                  className="mp-search-input !pl-3 w-full"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="注册会员时的手机号"
                  disabled={busy || disabled}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-wx-xs text-wx-secondary">会员卡号</span>
                <input
                  className="mp-search-input !pl-3 w-full"
                  value={cardNo}
                  onChange={(event) => setCardNo(event.target.value)}
                  placeholder="如：HN20240001"
                  disabled={busy || disabled}
                />
              </label>
              <MpButton block disabled={busy || disabled} onClick={() => void handleBindPos()}>
                绑定超市会员
              </MpButton>
              {!isWechatLoggedIn && (
                <p className="text-center text-wx-xs text-wx-secondary">绑定前需先完成微信登录</p>
              )}
            </div>
            {posMode === "mock" && demoMembers.length > 0 && (
              <div className="border-t border-wx-line px-4 py-3">
                <p className="mb-2 text-wx-xs text-wx-secondary">试点店演示会员（点击填入）</p>
                <div className="flex flex-wrap gap-2">
                  {demoMembers.map((member) => (
                    <button
                      key={member.member_card_no}
                      type="button"
                      disabled={busy || disabled}
                      className="rounded-full bg-wx-bg px-3 py-1 text-wx-xs text-wx-secondary"
                      onClick={() => fillDemo(member)}
                    >
                      {member.member_name} · {member.tier}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </MpCellGroup>

      {message && <p className="px-4 text-center text-wx-xs text-pdd-red">{message}</p>}
      {error && <p className="px-4 text-center text-wx-xs text-wx-red">{error}</p>}
    </div>
  );
}
