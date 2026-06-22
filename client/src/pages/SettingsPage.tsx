import { useState } from "react";
import { ErrorState, SettingsSkeleton } from "../components/AsyncState";
import FamilyProfileSummary from "../components/FamilyProfileSummary";
import FamilySizePicker from "../components/FamilySizePicker";
import FamilyCareSection from "../components/FamilyCareSection";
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
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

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
        />
      )}

      {!isElderMode && <SettingsShortcutGrid />}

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
