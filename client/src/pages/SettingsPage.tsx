import { useEffect, useState } from "react";
import { api } from "../api/client";
import { ErrorState, SettingsSkeleton } from "../components/AsyncState";
import FamilyProfileSummary from "../components/FamilyProfileSummary";
import FamilySizePicker from "../components/FamilySizePicker";
import FamilyCareSection from "../components/FamilyCareSection";
import ElderPurchasePolicySection from "../components/ElderPurchasePolicySection";
import HealthPreferencePicker from "../components/HealthPreferencePicker";
import LayoutPreferencePicker from "../components/LayoutPreferencePicker";
import ListPushSettings from "../components/ListPushSettings";
import PriceAlertSettings from "../components/PriceAlertSettings";
import AssistantHistorySection from "../components/AssistantHistorySection";
import NotificationInbox from "../components/NotificationInbox";
import PriceWatchSection from "../components/PriceWatchSection";
import AnalyticsFunnelPanel from "../components/AnalyticsFunnelPanel";
import MemberAccountSection from "../components/MemberAccountSection";
import SettingsProfileHeader from "../components/SettingsProfileHeader";
import SettingsShortcutGrid from "../components/SettingsShortcutGrid";
import { MpPage, MpPanel } from "../components/mp";
import { useUser } from "../context/UserContext";
import { useAssistant } from "../context/AssistantContext";
import type { LayoutPreference } from "../types/api";

export default function SettingsPage() {
  const {
    user,
    familySize,
    layoutPreference,
    healthPreferences,
    listPushEnabled,
    priceAlertEnabled,
    isElderMode,
    loading,
    error,
    updateFamilySize,
    updateLayoutPreference,
    updateHealthPreferences,
    updateListPushEnabled,
    updatePriceAlertEnabled,
    setUser,
    isWechatLoggedIn,
    retryInit,
  } = useUser();
  const { openAssistantWithPrompt } = useAssistant();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [activeBadgeLabel, setActiveBadgeLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.user_id) {
      setActiveBadgeLabel(null);
      return;
    }
    void api
      .getActiveBadgeLabel(user.user_id)
      .then(({ label }) => setActiveBadgeLabel(label))
      .catch(() => setActiveBadgeLabel(null));
  }, [user?.user_id]);

  const handleFamilySizeChange = async (size: number) => {
    if (size === familySize) return;
    setSaving(true);
    setSaveError(null);
    try {
      await updateFamilySize(size);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "保存失败，请重试");
    } finally {
      setSaving(false);
    }
  };

  const handleLayoutChange = async (layout: LayoutPreference) => {
    if (layout === layoutPreference) return;
    setSaving(true);
    setSaveError(null);
    try {
      await updateLayoutPreference(layout);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "保存失败，请重试");
    } finally {
      setSaving(false);
    }
  };

  const handleHealthPreferencesChange = async (preferences: string[]) => {
    const current = [...healthPreferences].sort().join(",");
    const next = [...preferences].sort().join(",");
    if (current === next) return;
    setSaving(true);
    setSaveError(null);
    try {
      await updateHealthPreferences(preferences);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "保存失败，请重试");
    } finally {
      setSaving(false);
    }
  };

  const handleListPushChange = async (enabled: boolean) => {
    if (enabled === listPushEnabled) return;
    setSaving(true);
    setSaveError(null);
    try {
      await updateListPushEnabled(enabled);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "保存失败，请重试");
    } finally {
      setSaving(false);
    }
  };

  const handlePriceAlertChange = async (enabled: boolean) => {
    if (enabled === priceAlertEnabled) return;
    setSaving(true);
    setSaveError(null);
    try {
      await updatePriceAlertEnabled(enabled);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "保存失败，请重试");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <MpPage>
        <SettingsSkeleton />
      </MpPage>
    );
  }

  if (error) {
    return (
      <MpPage>
        <ErrorState message="加载失败，请重试" onRetry={retryInit} />
      </MpPage>
    );
  }

  return (
    <MpPage>
      {user && (
        <SettingsProfileHeader
          user={user}
          isWechatLoggedIn={isWechatLoggedIn}
          familySize={familySize}
          activeBadgeLabel={activeBadgeLabel}
        />
      )}

      {!isElderMode && <SettingsShortcutGrid />}

      {isElderMode && (
        <MpPanel title="小宁帮您">
          <div className="space-y-2 px-4 pb-4">
            <p className="text-wx-sm text-wx-secondary">
              不用填复杂表单，和小宁说话即可登记资料、保存送货地址，或联系店长。
            </p>
            <button
              type="button"
              disabled={!isWechatLoggedIn}
              className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-wx font-medium text-white disabled:opacity-50"
              onClick={() => openAssistantWithPrompt("帮我登记资料")}
            >
              让小宁帮我登记资料
            </button>
            <button
              type="button"
              disabled={!isWechatLoggedIn}
              className="w-full rounded-xl border border-emerald-200 bg-white px-4 py-3 text-wx text-emerald-800 disabled:opacity-50"
              onClick={() => openAssistantWithPrompt("我要设置送货地址")}
            >
              设置送货地址
            </button>
            <button
              type="button"
              disabled={!isWechatLoggedIn}
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-wx text-gray-800 disabled:opacity-50"
              onClick={() => openAssistantWithPrompt("找店长")}
            >
              找店长
            </button>
          </div>
        </MpPanel>
      )}

      <MpPanel title="会员账号">
        {user && (
          <MemberAccountSection
            user={user}
            isWechatLoggedIn={isWechatLoggedIn}
            onUserUpdated={setUser}
            disabled={saving}
          />
        )}
      </MpPanel>

      {!isElderMode && <AnalyticsFunnelPanel />}

      <MpPanel title="界面版本">
        <LayoutPreferencePicker
          value={layoutPreference}
          onChange={handleLayoutChange}
          disabled={saving}
        />
      </MpPanel>

      <MpPanel title="健康偏好">
        <div className="px-4 pb-3">
          <HealthPreferencePicker
            value={healthPreferences}
            onChange={handleHealthPreferencesChange}
            disabled={saving}
          />
          {healthPreferences.length > 0 && (
            <p className="mt-3 text-center text-wx-xs text-pdd-red">
              已选：{healthPreferences.join("、")}
            </p>
          )}
        </div>
      </MpPanel>

      {!isElderMode && <FamilyProfileSummary />}

      <MpPanel title="家庭用餐人数">
        <div className="px-4 pb-4">
          <FamilySizePicker
            value={familySize}
            onChange={handleFamilySizeChange}
            disabled={saving}
          />
          <p className="mt-3 text-center text-wx-xs text-wx-secondary">可选 1 – 8 人</p>
        </div>
      </MpPanel>

      {!isElderMode && <FamilyCareSection />}
      {!isElderMode && <ElderPurchasePolicySection />}

      <MpPanel title="清单推送">
        <ListPushSettings
          enabled={listPushEnabled}
          onEnabledChange={handleListPushChange}
          disabled={saving}
        />
      </MpPanel>

      <MpPanel title="价格监控">
        <PriceWatchSection enabled={isWechatLoggedIn} />
        {isWechatLoggedIn && (
          <PriceAlertSettings
            enabled={priceAlertEnabled}
            onEnabledChange={handlePriceAlertChange}
            disabled={saving}
          />
        )}
      </MpPanel>

      {isWechatLoggedIn && (
        <MpPanel title="与小宁的对话">
          <AssistantHistorySection enabled={isWechatLoggedIn} />
        </MpPanel>
      )}

      <MpPanel title="通知中心">
        <NotificationInbox />
      </MpPanel>

      {saving && <p className="py-2 text-center text-wx-xs text-wx-secondary">保存中...</p>}
      {saveError && <p className="py-2 text-center text-wx-sm text-wx-red">{saveError}</p>}

      {user && (
        <p className="break-all px-4 py-6 text-center text-wx-xs text-wx-secondary/60">
          {isWechatLoggedIn
            ? `${user.wechat_nickname ?? "微信用户"} · ${user.pos_member_card_no ?? "未绑定会员卡"}`
            : `匿名 · ${user.user_id.slice(0, 8)}…`}
        </p>
      )}
    </MpPage>
  );
}
