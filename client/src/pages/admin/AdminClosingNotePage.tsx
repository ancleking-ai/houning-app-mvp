import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminApiError, adminApi } from "../../api/admin";
import type { AdminClosingNoteConfig, AdminClosingNoteTemplateRow } from "../../types/api";

const PREVIEW_VARS: Record<string, string> = {
  child_label: "小宝",
  parent_label: "爸妈",
  snack_preview: "儿童肠、小圆子",
  snack_more: "等",
  finish_days: "3",
  item_name: "老年高钙奶",
  item_more: "",
  total_items: "12",
};

function formatTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

function substitute(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? `{${key}}`);
}

function buildPreview(row: AdminClosingNoteTemplateRow): string {
  const praise = substitute(row.praise, PREVIEW_VARS);
  const insight = substitute(row.insight, PREVIEW_VARS);
  const tip =
    row.theme_id === "home_cook_default" || !row.tip?.trim()
      ? ""
      : substitute(row.tip, PREVIEW_VARS);
  const closing = substitute(row.closing, PREVIEW_VARS);
  return [praise, insight, tip, closing].filter(Boolean).join("");
}

type TemplateDraft = AdminClosingNoteTemplateRow;

export default function AdminClosingNotePage() {
  const [config, setConfig] = useState<AdminClosingNoteConfig | null>(null);
  const [templates, setTemplates] = useState<TemplateDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [llmPolishEnabled, setLlmPolishEnabled] = useState(false);

  const applyConfig = useCallback((data: AdminClosingNoteConfig) => {
    setConfig(data);
    setTemplates(data.template_rows.map((row) => ({ ...row })));
    setLlmPolishEnabled(data.llm_polish_enabled);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      applyConfig(await adminApi.getClosingNoteConfig());
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [applyConfig]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateTemplate = (themeId: string, patch: Partial<TemplateDraft>) => {
    setTemplates((rows) =>
      rows.map((row) => (row.theme_id === themeId ? { ...row, ...patch } : row))
    );
  };

  const previews = useMemo(
    () => new Map(templates.map((row) => [row.theme_id, buildPreview(row)])),
    [templates]
  );

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const data = await adminApi.updateClosingNoteConfig({
        llm_polish_enabled: llmPolishEnabled,
        templates: templates.map((row, index) => ({
          theme_id: row.theme_id,
          enabled: row.enabled,
          praise: row.praise.trim(),
          insight: row.insight.trim(),
          tip: row.tip?.trim() ? row.tip.trim() : null,
          closing: row.closing.trim(),
          sort_order: index * 10,
        })),
      });
      applyConfig(data);
      setMessage("关怀语模板已保存，下次购后立即生效");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm("确定恢复为系统默认模板？当前自定义文案将被清除。")) {
      return;
    }
    setResetting(true);
    setMessage(null);
    setError(null);
    try {
      applyConfig(await adminApi.resetClosingNoteConfig());
      setMessage("已恢复默认模板");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "恢复失败");
    } finally {
      setResetting(false);
    }
  };

  if (loading || !config) {
    return <p className="text-sm text-gray-500">加载关怀语配置…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">购后 · 厚宁关怀一句话</h2>
        <p className="mt-1 text-sm text-gray-500">
          编辑各主题的赞颂、洞察、小建议与厚宁收口。购后按订单内容自动匹配主题，会员在菜谱页与消息中心看到完整文案。
        </p>
        <p className="mt-1 text-xs text-gray-400">
          当前状态：{config.is_custom ? "已自定义" : "系统默认"}
          {config.updated_at ? ` · 上次更新 ${formatTime(config.updated_at)}` : ""}
        </p>
      </div>

      {message && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-xl bg-white p-4 shadow-sm">
        <p className="text-xs text-gray-500">今日发出关怀语</p>
        <p className="mt-1 text-2xl font-bold text-gray-900">{config.stats.notes_today}</p>
      </div>

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-900">LLM 润色</h3>
        <p className="mt-1 text-xs text-gray-500">
          模板渲染后由 AI 微调措辞，保留四段结构与事实；超时或失败时自动回退模板原文。
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={llmPolishEnabled}
              disabled={!config.llm_api_configured}
              onChange={(e) => setLlmPolishEnabled(e.target.checked)}
            />
            启用 LLM 润色
          </label>
          <span
            className={[
              "rounded-full px-2 py-0.5 text-[10px]",
              config.llm_api_configured
                ? "bg-green-100 text-green-800"
                : "bg-gray-100 text-gray-600",
            ].join(" ")}
          >
            {config.llm_api_configured
              ? config.llm_provider_label ?? "LLM 已配置"
              : "未配置 DEEPSEEK_API_KEY"}
          </span>
        </div>
      </section>

      <section className="space-y-4">
        {templates.map((row) => (
          <div key={row.theme_id} className="rounded-xl bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-gray-900">{row.label}</p>
                <p className="text-xs text-gray-500">{row.trigger_hint}</p>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={row.enabled}
                  disabled={row.theme_id === "home_cook_default"}
                  onChange={(e) => updateTemplate(row.theme_id, { enabled: e.target.checked })}
                />
                启用
              </label>
            </div>

            {row.placeholders.length > 0 && (
              <p className="mt-2 text-xs text-amber-800/80">
                可用占位符：{row.placeholders.join("、")}
              </p>
            )}

            <div className="mt-3 grid gap-3">
              <label className="block text-sm">
                <span className="text-gray-600">① 赞颂（掌勺人）</span>
                <textarea
                  rows={2}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  value={row.praise}
                  onChange={(e) => updateTemplate(row.theme_id, { praise: e.target.value })}
                />
              </label>
              <label className="block text-sm">
                <span className="text-gray-600">② 洞察（订单信号）</span>
                <textarea
                  rows={2}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  value={row.insight}
                  onChange={(e) => updateTemplate(row.theme_id, { insight: e.target.value })}
                />
              </label>
              {row.theme_id !== "home_cook_default" && (
                <label className="block text-sm">
                  <span className="text-gray-600">③ 小建议（可留空）</span>
                  <textarea
                    rows={2}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                    value={row.tip ?? ""}
                    onChange={(e) =>
                      updateTemplate(row.theme_id, { tip: e.target.value || null })
                    }
                  />
                </label>
              )}
              <label className="block text-sm">
                <span className="text-gray-600">④ 厚宁收口（须含「厚宁」）</span>
                <textarea
                  rows={2}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  value={row.closing}
                  onChange={(e) => updateTemplate(row.theme_id, { closing: e.target.value })}
                />
              </label>
            </div>

            <div className="mt-3 rounded-lg bg-amber-50/80 px-3 py-2">
              <p className="text-[10px] font-medium text-amber-900/70">预览（示例数据）</p>
              <p className="mt-1 text-sm leading-relaxed text-amber-950/90">
                {previews.get(row.theme_id)}
              </p>
            </div>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {saving ? "保存中…" : "保存模板"}
        </button>
        <button
          type="button"
          disabled={resetting}
          onClick={() => void handleReset()}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 disabled:opacity-50"
        >
          {resetting ? "恢复中…" : "恢复默认"}
        </button>
      </div>
    </div>
  );
}
