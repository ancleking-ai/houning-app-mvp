import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import type {
  AdminRecommendDebugResult,
  AdminRecommendDebugRecipe,
  AdminRecommendStoreContext,
} from "../../types/api";

const MAX_FEATURED_TAGS = 3;

const SCENES = [
  { id: "browse", label: "浏览推荐" },
  { id: "post_purchase", label: "购后推荐" },
  { id: "meal_plan", label: "一周计划" },
] as const;

function FeatureBars({ features }: { features: AdminRecommendDebugRecipe["features"] }) {
  const max = Math.max(...features.map((f) => Math.abs(f.weighted)), 1);
  return (
    <ul className="mt-2 space-y-1">
      {features.map((f) => (
        <li key={f.key} className="text-xs">
          <div className="flex justify-between gap-2 text-gray-600">
            <span>{f.label}</span>
            <span className="font-mono">
              {f.weighted > 0 ? "+" : ""}
              {f.weighted.toFixed(1)}
              <span className="text-gray-400"> ({f.raw})</span>
            </span>
          </div>
          <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-gray-100">
            <div
              className={[
                "h-full rounded",
                f.weighted >= 0 ? "bg-emerald-500" : "bg-red-400",
              ].join(" ")}
              style={{ width: `${(Math.abs(f.weighted) / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function RecipeDebugCard({
  recipe,
  badge,
}: {
  recipe: AdminRecommendDebugRecipe;
  badge?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {badge && (
              <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">
                {badge}
              </span>
            )}
            <span className="font-medium text-gray-900">{recipe.recipe_name}</span>
            <span className="font-mono text-xs text-gray-400">{recipe.recipe_id}</span>
          </div>
          <p className="mt-1 text-xs text-gray-500">{recipe.category_tags}</p>
          <p className="mt-1 text-sm text-emerald-700">{recipe.recommend_reason}</p>
        </div>
        <div className="text-right text-xs text-gray-500">
          <p className="font-mono text-base font-semibold text-gray-900">
            {recipe.total_score}
          </p>
          <p>主因：{recipe.top_feature_label}</p>
          {recipe.coverage && (
            <p className="mt-1">
              加权覆盖率 {recipe.coverage.ratio}% · 主材 {recipe.coverage.main_match_count}/
              {recipe.coverage.main_total} · 缺 {recipe.coverage.missing_count} 样
            </p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="mt-2 text-xs text-emerald-600"
      >
        {open ? "收起特征分解" : "展开特征分解"}
      </button>
      {open && <FeatureBars features={recipe.features} />}
    </div>
  );
}

export default function AdminRecommendDebugPage() {
  const [scene, setScene] = useState<(typeof SCENES)[number]["id"]>("browse");
  const [userId, setUserId] = useState("");
  const [productIdsText, setProductIdsText] = useState("P003,P018");
  const [mealPlanMode, setMealPlanMode] = useState<"quick" | "healthy" | "family">("family");
  const [healthBoost, setHealthBoost] = useState(false);
  const [limit, setLimit] = useState(4);
  const [result, setResult] = useState<AdminRecommendDebugResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [memberHints, setMemberHints] = useState<{ user_id: string; label: string }[]>([]);

  const [storeContext, setStoreContext] = useState<AdminRecommendStoreContext | null>(null);
  const [selectedFeatured, setSelectedFeatured] = useState<string[]>([]);
  const [featuredNote, setFeaturedNote] = useState("");
  const [storeSaving, setStoreSaving] = useState(false);
  const [storeError, setStoreError] = useState<string | null>(null);

  const loadStoreContext = useCallback(async () => {
    try {
      const data = await adminApi.getRecommendStoreContext();
      setStoreContext(data);
      setSelectedFeatured(data.featured_tags);
      setFeaturedNote(data.featured_note ?? "");
    } catch (err) {
      setStoreError(err instanceof AdminApiError ? err.message : "加载店务配置失败");
    }
  }, []);

  useEffect(() => {
    void loadStoreContext();
  }, [loadStoreContext]);

  const toggleFeaturedTag = (tag: string) => {
    setSelectedFeatured((prev) => {
      if (prev.includes(tag)) {
        return prev.filter((item) => item !== tag);
      }
      if (prev.length >= MAX_FEATURED_TAGS) {
        return prev;
      }
      return [...prev, tag];
    });
  };

  const saveFeaturedTags = async () => {
    setStoreSaving(true);
    setStoreError(null);
    try {
      const data = await adminApi.setFeaturedTags({
        tags: selectedFeatured,
        note: featuredNote.trim() || null,
      });
      setStoreContext(data);
      setSelectedFeatured(data.featured_tags);
      setFeaturedNote(data.featured_note ?? "");
    } catch (err) {
      setStoreError(err instanceof AdminApiError ? err.message : "保存失败");
    } finally {
      setStoreSaving(false);
    }
  };

  useEffect(() => {
    adminApi
      .getMembers(8)
      .then((data) => {
        setMemberHints(
          data.members.map((m) => ({
            user_id: m.user_id,
            label: m.display_name || m.phone || m.pos_member_card_no || m.user_id.slice(0, 8),
          }))
        );
      })
      .catch(() => {
        // ignore
      });
  }, []);

  const run = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const product_ids =
        scene === "post_purchase"
          ? productIdsText
              .split(/[,，\s]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined;

      const data = await adminApi.debugRecommendations({
        scene,
        limit,
        user_id: userId.trim() || undefined,
        health_boost: healthBoost,
        product_ids,
        meal_plan_mode: scene === "meal_plan" ? mealPlanMode : undefined,
        day_count: scene === "meal_plan" ? limit : undefined,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "调试失败");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [scene, userId, productIdsText, healthBoost, limit, mealPlanMode]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">推荐调试</h2>
        <p className="mt-1 text-sm text-gray-500">
          查看千人千面权重、候选池过滤与每道菜的特征得分分解（不写曝光记录）
        </p>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
        <div>
          <h3 className="text-sm font-medium text-gray-900">本周主推标签（店务配置）</h3>
          <p className="mt-1 text-xs text-gray-500">
            最多 {MAX_FEATURED_TAGS} 个，写入推荐引擎「featured_tag」特征；会员端菜谱页会展示。
          </p>
        </div>

        {storeContext?.season_label && (
          <p className="text-xs text-amber-800">
            当前应季规则：{storeContext.season_label}
            {storeContext.season_hits.length > 0 && (
              <span className="text-gray-500">
                {" "}
                （{storeContext.season_hits.map((h) => h.matched_tags.join("/")).join("；")}）
              </span>
            )}
          </p>
        )}

        {storeContext?.context_label && (
          <p className="text-xs text-sky-800">
            日历情境：{storeContext.context_label}
            {storeContext.context_hits.length > 0 && (
              <span className="text-gray-500">
                {" "}
                （{storeContext.context_hits.map((h) => h.matched_tags.join("/")).join("；")}）
              </span>
            )}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {(storeContext?.tag_options ?? []).map((tag) => {
            const active = selectedFeatured.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleFeaturedTag(tag)}
                className={[
                  "rounded-full px-3 py-1 text-sm",
                  active ? "bg-emerald-600 text-white" : "bg-white text-gray-600 ring-1 ring-gray-200",
                ].join(" ")}
              >
                {tag}
              </button>
            );
          })}
        </div>

        <label className="block text-sm">
          <span className="text-gray-600">备注（可选，会员端展示）</span>
          <input
            className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
            value={featuredNote}
            onChange={(e) => setFeaturedNote(e.target.value)}
            placeholder="如：试点店本周推炖菜暖身"
            maxLength={80}
          />
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={storeSaving}
            onClick={() => void saveFeaturedTags()}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            {storeSaving ? "保存中…" : "保存主推配置"}
          </button>
          {storeContext?.featured_updated_at && (
            <span className="text-xs text-gray-500">
              上次更新 {new Date(storeContext.featured_updated_at).toLocaleString()}
            </span>
          )}
        </div>
        {storeError && <p className="text-sm text-red-600">{storeError}</p>}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="text-gray-600">场景</span>
            <select
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
              value={scene}
              onChange={(e) => setScene(e.target.value as (typeof SCENES)[number]["id"])}
            >
              {SCENES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm">
            <span className="text-gray-600">返回条数 limit</span>
            <input
              type="number"
              min={1}
              max={25}
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value) || 4)}
            />
          </label>

          <label className="block text-sm sm:col-span-2">
            <span className="text-gray-600">会员 user_id（千人千面关键）</span>
            <input
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder="留空 = 匿名用户"
            />
            {memberHints.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {memberHints.map((m) => (
                  <button
                    key={m.user_id}
                    type="button"
                    onClick={() => setUserId(m.user_id)}
                    className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600"
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
          </label>

          {scene === "post_purchase" && (
            <label className="block text-sm sm:col-span-2">
              <span className="text-gray-600">已购 product_ids（逗号分隔）</span>
              <input
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
                value={productIdsText}
                onChange={(e) => setProductIdsText(e.target.value)}
                placeholder="P003,P018"
              />
              <p className="mt-1 text-xs text-gray-400">示例：西红柿 P003 + 鸡蛋 P018 → 应优先 R002</p>
            </label>
          )}

          {scene === "meal_plan" && (
            <label className="block text-sm">
              <span className="text-gray-600">计划模式</span>
              <select
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
                value={mealPlanMode}
                onChange={(e) =>
                  setMealPlanMode(e.target.value as "quick" | "healthy" | "family")
                }
              >
                <option value="quick">省时</option>
                <option value="healthy">健康</option>
                <option value="family">孩子爱吃</option>
              </select>
            </label>
          )}

          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={healthBoost}
              onChange={(e) => setHealthBoost(e.target.checked)}
            />
            <span className="text-gray-700">health_boost — 仅看符合健康偏好</span>
          </label>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void run()}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {loading ? "计算中…" : "运行推荐调试"}
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {result && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <h3 className="text-sm font-medium text-gray-900">用户画像</h3>
              <dl className="mt-2 space-y-1 text-xs text-gray-600">
                <div>
                  健康偏好：{result.member.health_preferences.join("、") || "无"}
                </div>
                <div>
                  口味偏好：{result.member.taste_preferences.join("、") || "无"}
                </div>
                <div>
                  家庭：{result.member.has_child ? "有孩子 " : ""}
                  {result.member.has_elder ? "有老人 " : ""}
                  {!result.member.has_child && !result.member.has_elder ? "默认" : ""}
                </div>
                <div>
                  常购 Top：
                  {result.member.signals.purchase_product_top.length === 0
                    ? " 无"
                    : result.member.signals.purchase_product_top
                        .map((p) => `${p.product_id}×${p.count}`)
                        .join(" ")}
                </div>
                <div>48h 曝光：{result.member.signals.recent_impression_count} 道</div>
                <div>清单/浏览：{result.member.signals.selected_recipe_ids.length} 道相关</div>
                {result.member.habit_tags && result.member.habit_tags.tags.length > 0 && (
                  <div>
                    习惯标签：
                    {result.member.habit_tags.tags.map((tag) => tag.tag_label).join("、")}
                  </div>
                )}
                {result.member.list_match && result.member.list_match.session_count > 0 && (
                  <div>
                    清单匹配：{result.member.list_match.high_match_sessions}/
                    {result.member.list_match.session_count} 次 ≥60% · 均值{" "}
                    {Math.round(result.member.list_match.avg_match_rate * 100)}%
                  </div>
                )}
                {result.member.user_id && (
                  <div>
                    <Link
                      to={`/admin/members/${encodeURIComponent(result.member.user_id)}`}
                      className="text-emerald-600"
                    >
                      查看会员详情 →
                    </Link>
                  </div>
                )}
              </dl>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <h3 className="text-sm font-medium text-gray-900">候选池 & 权重</h3>
              <dl className="mt-2 space-y-1 text-xs text-gray-600">
                <div>全库 {result.pool_stats.total_recipes} 道</div>
                <div>初筛 {result.pool_stats.initial_candidates} 道</div>
                <div>约束后 {result.pool_stats.after_constraints} 道</div>
                <div>health_boost 后 {result.pool_stats.after_health_boost} 道</div>
              </dl>
              <p className="mt-3 text-xs font-medium text-gray-700">有效权重（已乘个性化系数）</p>
              <ul className="mt-1 max-h-36 overflow-y-auto text-xs font-mono text-gray-500">
                {Object.entries(result.weights)
                  .filter(([, v]) => v !== 0)
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, v]) => (
                    <li key={k}>
                      {k}: {Math.round(v * 10) / 10}
                    </li>
                  ))}
              </ul>
            </div>
          </div>

          {result.recommendation_context && (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {result.recommendation_context}
            </p>
          )}

          {result.store_context.featured_tags.length > 0 && (
            <p className="text-xs text-gray-500">
              生效主推：{result.store_context.featured_tags.join("、")}
              {result.store_context.season_label
                ? ` · 应季：${result.store_context.season_label}`
                : ""}
              {result.store_context.context_label
                ? ` · 情境：${result.store_context.context_label}`
                : ""}
            </p>
          )}

          {result.post_purchase_owned && (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
              购后已拥有：购物车 {result.post_purchase_owned.cart_product_ids.join("、") || "无"}
              {result.post_purchase_owned.pos_boost_product_ids.length > 0 && (
                <>
                  {" "}
                  · POS 常购补全{" "}
                  {result.post_purchase_owned.pos_boost_product_ids.join("、")}
                </>
              )}
            </p>
          )}

          <section>
            <h3 className="mb-2 text-sm font-medium text-gray-900">
              最终输出（{result.selected.length} 道）
            </h3>
            <div className="space-y-2">
              {result.selected.map((recipe, index) => (
                <RecipeDebugCard
                  key={recipe.recipe_id}
                  recipe={recipe}
                  badge={scene === "browse" ? `槽位 ${index + 1}` : `#${index + 1}`}
                />
              ))}
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-medium text-gray-900">
              排序候选 Top {result.ranked.length}
            </h3>
            <div className="space-y-2">
              {result.ranked.map((recipe) => (
                <RecipeDebugCard key={`rank-${recipe.recipe_id}`} recipe={recipe} />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
