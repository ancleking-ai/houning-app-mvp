import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { LoadingState } from "../components/AsyncState";
import ProductImage from "../components/ProductImage";
import MpNavBar, { MpButton, MpPage } from "../components/mp";
import { useUser } from "../context/UserContext";
import type { CareGoalTemplate, Product } from "../types/api";
import { formatPriceYuan } from "../utils/price";
import { trackEvent } from "../utils/analytics";
import { notifyCareLoopUpdated } from "../utils/careLoopEvents";

const AUDIENCE_ORDER = ["parent", "child"] as const;

function templateProductImage(template: CareGoalTemplate): Pick<
  Product,
  "product_id" | "product_name" | "image_url" | "shelf_zone" | "category"
> {
  return {
    product_id: template.product.product_id,
    product_name: template.product.product_name,
    image_url: template.product.image_url,
    shelf_zone: template.product.shelf_zone,
    category: "",
  };
}

function TemplateOption({
  template,
  active,
  onSelect,
}: {
  template: CareGoalTemplate;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full overflow-hidden rounded-2xl text-left ring-2 transition ${
        active ? "ring-rose-400 bg-rose-50/50" : "ring-transparent bg-white shadow-sm"
      }`}
    >
      <div className="flex gap-3 p-3">
        <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg">
          <ProductImage product={templateProductImage(template)} className="h-full w-full" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="font-medium text-gray-900">{template.title}</p>
            {template.recommended && (
              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800">
                推荐
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-gray-600">{template.subtitle}</p>
          <p className="mt-2 text-sm font-semibold text-rose-600">
            目标 {formatPriceYuan(template.target_yuan)}
          </p>
        </div>
      </div>
    </button>
  );
}

export default function CareJarPickPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useUser();
  const userId = user?.user_id;

  const retroSourceType = searchParams.get("source_type");
  const retroSourceRef = searchParams.get("source_ref");

  const [templates, setTemplates] = useState<CareGoalTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [beneficiaryLabel, setBeneficiaryLabel] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pendingYuan, setPendingYuan] = useState(0);

  const templateGroups = useMemo(() => {
    return AUDIENCE_ORDER.map((audience) => ({
      audience,
      label:
        templates.find((item) => item.audience === audience)?.audience_label ??
        (audience === "parent" ? "给爸妈" : "给孩子"),
      items: templates.filter((item) => item.audience === audience),
    })).filter((group) => group.items.length > 0);
  }, [templates]);

  const load = useCallback(async () => {
    if (!userId) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.getCareSavingsOverview(userId);
      if (data.active_goal) {
        navigate("/care-jar", { replace: true });
        return;
      }
      const loop = await api.getCareLoopOverview(userId).catch(() => null);
      setPendingYuan(loop?.jar.pending_yuan ?? 0);
      setTemplates(data.templates);
      const recommended = data.templates.find((item) => item.recommended);
      const first = recommended ?? data.templates[0];
      if (first) {
        setSelectedId(first.template_id);
        setBeneficiaryLabel(first.default_beneficiary_label);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [userId, navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = templates.find((item) => item.template_id === selectedId);

  const handleSubmit = async () => {
    if (!userId || !selectedId || !selected) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await api.createCareGoal({
        user_id: userId,
        template_id: selectedId,
        beneficiary_label: beneficiaryLabel.trim() || selected.default_beneficiary_label,
        ...(retroSourceType === "delivery_order" || retroSourceType === "pos_purchase"
          ? {
              retroactive_source_type: retroSourceType,
              retroactive_source_ref: retroSourceRef ?? undefined,
            }
          : {}),
      });
      trackEvent("care_jar_goal_created", {
        template_id: selectedId,
        audience: selected.audience,
        retroactive: Boolean(result.retroactive_credit?.credited_yuan),
      });
      if ((result.pending_release_yuan ?? 0) > 0) {
        trackEvent("care_pending_release", {
          pending_yuan: result.pending_release_yuan,
          goal_id: result.goal.goal_id,
        });
      }
      notifyCareLoopUpdated();
      navigate("/care-jar", {
        replace: true,
        state: {
          pendingReleased: result.pending_release_yuan ?? 0,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "创建失败");
    } finally {
      setSubmitting(false);
    }
  };

  if (!userId) {
    return (
      <MpPage>
        <MpNavBar title="选礼物目标" />
        <p className="p-4 text-sm text-gray-500">请先登录</p>
      </MpPage>
    );
  }

  if (loading) {
    return (
      <MpPage>
        <MpNavBar title="选礼物目标" />
        <LoadingState text="加载目标..." />
      </MpPage>
    );
  }

  return (
    <MpPage>
      <MpNavBar title="选礼物目标" />
      <div className="px-4 pb-8 pt-2">
        <p className="mb-4 text-sm text-gray-600">
          选一个想送给家人的礼物，日常购物省下的钱会自动攒进去
        </p>

        {pendingYuan > 0 && (
          <div className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-100">
            您已有 {formatPriceYuan(pendingYuan)} 签到心意暂存，选好目标后会自动并入
          </div>
        )}

        {retroSourceRef && (
          <p className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
            刚完成的订单也会计入进度
          </p>
        )}

        <div className="space-y-5">
          {templateGroups.map((group) => (
            <section key={group.audience}>
              <h2 className="mb-2 text-sm font-semibold text-gray-800">{group.label}</h2>
              <div className="space-y-3">
                {group.items.map((template) => (
                  <TemplateOption
                    key={template.template_id}
                    template={template}
                    active={template.template_id === selectedId}
                    onSelect={() => {
                      setSelectedId(template.template_id);
                      setBeneficiaryLabel(template.default_beneficiary_label);
                    }}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>

        {selected && (
          <div className="mt-4 rounded-xl bg-white p-4 shadow-sm">
            <label className="block text-sm font-medium text-gray-700" htmlFor="beneficiary">
              送给谁
            </label>
            <input
              id="beneficiary"
              value={beneficiaryLabel}
              onChange={(event) => setBeneficiaryLabel(event.target.value)}
              placeholder={selected.default_beneficiary_label}
              className="mt-2 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
              maxLength={12}
            />
            <p className="mt-2 text-[11px] text-gray-500">{selected.compliance_note}</p>
          </div>
        )}

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <div className="mt-4">
          <MpButton block disabled={submitting || !selectedId} onClick={() => void handleSubmit()}>
            {submitting ? "创建中…" : "开始攒心意"}
          </MpButton>
        </div>
      </div>
    </MpPage>
  );
}
