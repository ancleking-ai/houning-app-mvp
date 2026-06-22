import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import MpNavBar, { MpButton, MpPage, MpPanel } from "../components/mp";
import { useUser } from "../context/UserContext";
import type {
  FamilyMemberAgeGroup,
  FamilyMemberInput,
  FamilyMemberOptions,
  FamilyMemberProfile,
  FamilyMemberRelation,
  FamilyProfileStatus,
  MemberCoupon,
} from "../types/api";
import {
  FAMILY_MEMBER_AGE_GROUP_LABELS,
  FAMILY_MEMBER_AGE_GROUPS,
  FAMILY_MEMBER_RELATION_LABELS,
  FAMILY_MEMBER_RELATIONS,
  HEALTH_TAG_OPTIONS,
  TASTE_PREFERENCE_OPTIONS,
} from "../types/api";

const ALLERGY_NONE = "无已知过敏";
const CONDITION_NONE = "无";

const MAX_FAMILY_MEMBERS = 8;

function buildInitialDrafts(
  members: FamilyMemberProfile[],
  familySize: number
): FamilyMemberInput[] {
  if (members.length > 0) {
    return members.map(toInput);
  }
  const count = Math.max(familySize, 1);
  return Array.from({ length: count }, (_, index) => emptyMember(index));
}

function emptyMember(index: number): FamilyMemberInput {
  return {
    nickname: index === 0 ? "我" : "",
    relation: index === 0 ? "self" : "other",
    age_group: "18-59",
    health_tags: [],
    taste_preferences: [],
    food_allergies: [],
    chronic_conditions: [],
    dietary_restrictions: [],
    dietary_goals: [],
    nutrition_focus: [],
    custom_notes: "",
  };
}

function toInput(member: FamilyMemberProfile): FamilyMemberInput {
  return {
    member_id: member.member_id,
    nickname: member.nickname,
    relation: member.relation,
    age_group: member.age_group,
    health_tags: member.health_tags,
    taste_preferences: member.taste_preferences,
    food_allergies: member.food_allergies,
    chronic_conditions: member.chronic_conditions,
    dietary_restrictions: member.dietary_restrictions,
    dietary_goals: member.dietary_goals,
    nutrition_focus: member.nutrition_focus,
    custom_notes: member.custom_notes,
  };
}

function isDraftComplete(member: FamilyMemberInput): boolean {
  return (
    member.nickname.trim().length > 0 &&
    (member.health_tags.length > 0 || member.taste_preferences.length > 0) &&
    member.food_allergies.length > 0 &&
    member.chronic_conditions.length > 0
  );
}

interface TagPickerProps {
  label: string;
  hint?: string;
  options: readonly string[];
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

function TagPicker({ label, hint, options, value, onChange, disabled }: TagPickerProps) {
  const toggle = (tag: string) => {
    if (disabled) return;
    onChange(value.includes(tag) ? value.filter((item) => item !== tag) : [...value, tag]);
  };

  return (
    <div className="mt-3">
      <p className="mb-1 text-wx-xs text-wx-secondary">{label}</p>
      {hint && <p className="mb-2 text-[11px] leading-relaxed text-wx-secondary/80">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map((tag) => {
          const selected = value.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              disabled={disabled}
              onClick={() => toggle(tag)}
              className={[
                "min-h-[32px] rounded-md px-3 text-wx-xs font-medium",
                selected
                  ? "bg-pdd-red text-white"
                  : "bg-[#f7f7f7] text-wx-text ring-1 ring-wx-border",
                disabled ? "opacity-60" : "active:opacity-80",
              ].join(" ")}
            >
              {tag}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface ExclusiveTagPickerProps extends TagPickerProps {
  noneValue: string;
}

function ExclusiveTagPicker({
  label,
  hint,
  options,
  value,
  onChange,
  disabled,
  noneValue,
}: ExclusiveTagPickerProps) {
  const toggle = (tag: string) => {
    if (disabled) return;
    if (tag === noneValue) {
      onChange([noneValue]);
      return;
    }
    const withoutNone = value.filter((item) => item !== noneValue);
    onChange(
      withoutNone.includes(tag)
        ? withoutNone.filter((item) => item !== tag)
        : [...withoutNone, tag]
    );
  };

  return (
    <div className="mt-3">
      <p className="mb-1 text-wx-xs text-wx-secondary">{label}</p>
      {hint && <p className="mb-2 text-[11px] leading-relaxed text-wx-secondary/80">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map((tag) => {
          const selected = value.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              disabled={disabled}
              onClick={() => toggle(tag)}
              className={[
                "min-h-[32px] rounded-md px-3 text-wx-xs font-medium",
                selected
                  ? tag === noneValue
                    ? "bg-[#4a4a4a] text-white"
                    : "bg-pdd-red text-white"
                  : "bg-[#f7f7f7] text-wx-text ring-1 ring-wx-border",
                disabled ? "opacity-60" : "active:opacity-80",
              ].join(" ")}
            >
              {tag}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface ChipPickerProps<T extends string> {
  label: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
}

function ChipPicker<T extends string>({
  label,
  options,
  labels,
  value,
  onChange,
  disabled,
}: ChipPickerProps<T>) {
  return (
    <div className="mt-3">
      <p className="mb-2 text-wx-xs text-wx-secondary">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = value === option;
          return (
            <button
              key={option}
              type="button"
              disabled={disabled}
              onClick={() => onChange(option)}
              className={[
                "min-h-[32px] rounded-md px-3 text-wx-xs font-medium",
                selected
                  ? "bg-pdd-red text-white"
                  : "bg-[#f7f7f7] text-wx-text ring-1 ring-wx-border",
                disabled ? "opacity-60" : "active:opacity-80",
              ].join(" ")}
            >
              {labels[option]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function FamilyMembersPage() {
  const navigate = useNavigate();
  const { user, setUser } = useUser();
  const [status, setStatus] = useState<FamilyProfileStatus | null>(null);
  const [options, setOptions] = useState<FamilyMemberOptions | null>(null);
  const [drafts, setDrafts] = useState<FamilyMemberInput[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [issuedCoupon, setIssuedCoupon] = useState<MemberCoupon | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      setError("用户信息未加载，请返回「我的」后重试");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.getFamilyProfile(user.user_id);
      setStatus(data);
      setDrafts(buildInitialDrafts(data.members, data.family_size));
      try {
        const opts = await api.getFamilyMemberOptions();
        setOptions(opts);
      } catch {
        setOptions(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const memberSlotCount = drafts.length;

  const completedDraftCount = useMemo(
    () => drafts.filter(isDraftComplete).length,
    [drafts]
  );

  const addMember = () => {
    if (drafts.length >= MAX_FAMILY_MEMBERS) return;
    setDrafts((prev) => [...prev, emptyMember(prev.length)]);
    setSaveMessage(null);
  };

  const removeMember = (index: number) => {
    if (drafts.length <= 1) return;
    setDrafts((prev) => prev.filter((_, i) => i !== index));
    setSaveMessage(null);
  };

  const updateMember = (index: number, patch: Partial<FamilyMemberInput>) => {
    setDrafts((prev) =>
      prev.map((member, i) => (i === index ? { ...member, ...patch } : member))
    );
    setSaveMessage(null);
  };

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    setError(null);
    setSaveMessage(null);
    try {
      const members = drafts
        .filter((member) => member.nickname.trim().length > 0)
        .map((member) => ({
          ...member,
          nickname: member.nickname.trim(),
          custom_notes: member.custom_notes?.trim() ?? "",
        }));
      const result = await api.saveFamilyMembers(user.user_id, members);
      setStatus(result.status);
      setDrafts(buildInitialDrafts(result.status.members, result.status.family_size));
      setUser(result.user);
      if (result.status.profile_complete) {
        setSaveMessage("资料已完善，可以领取优惠券啦");
      } else {
        setSaveMessage(`已保存 · 完善进度 ${result.status.completed_count}/${result.status.members.length}`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "保存失败，请重试");
    } finally {
      setSaving(false);
    }
  };

  const handleClaim = async () => {
    if (!user) return;
    setClaiming(true);
    setError(null);
    try {
      const result = await api.claimFamilyProfileCoupon(user.user_id);
      setStatus(result.status);
      setIssuedCoupon(result.coupon);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "领取失败，请重试");
    } finally {
      setClaiming(false);
    }
  };

  if (loading) {
    return (
      <MpPage>
        <MpNavBar title="家庭成员" onBack={() => navigate(-1)} />
        <LoadingState text="加载家庭资料…" />
      </MpPage>
    );
  }

  if (error && !status) {
    return (
      <MpPage>
        <MpNavBar title="家庭成员" onBack={() => navigate(-1)} />
        <ErrorState message={error} onRetry={() => void load()} />
      </MpPage>
    );
  }

  const profileComplete = status?.profile_complete ?? false;
  const couponClaimed = status?.coupon_claimed ?? false;

  return (
    <MpPage>
      <MpNavBar title="家庭成员" onBack={() => navigate(-1)} />

      <div className="mx-4 mt-3 rounded-lg bg-gradient-to-r from-[#fff5f5] to-white p-4 ring-1 ring-[#ffd6d6]">
        <p className="text-wx-sm font-medium text-wx-text">完善家庭健康档案，推荐更精准</p>
        <p className="mt-1 text-wx-xs leading-relaxed text-wx-secondary">
          填写过敏、慢性病、忌口等信息，系统会自动避开不适合的菜谱，并按全家需求推荐购后菜品与一周饮食计划。
        </p>
        <div className="mt-3 flex items-center gap-2">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#f0f0f0]">
            <div
              className="h-full rounded-full bg-pdd-red transition-all"
              style={{
                width: `${Math.min(100, memberSlotCount > 0 ? (completedDraftCount / memberSlotCount) * 100 : 0)}%`,
              }}
            />
          </div>
          <span className="shrink-0 text-wx-xs font-medium text-pdd-red">
            {completedDraftCount}/{memberSlotCount}
          </span>
        </div>
        <p className="mt-2 text-wx-xs text-wx-secondary">
          已添加 {memberSlotCount} 位成员 · 保存后将同步更新「用餐人数」
        </p>
      </div>

      {profileComplete && !couponClaimed && (
        <div className="mx-4 mt-3 rounded-lg bg-pdd-red p-4 text-white">
          <p className="text-wx-sm font-semibold">资料已完善 · 可领 ¥5 优惠券</p>
          <p className="mt-1 text-wx-xs opacity-90">满 50 元可用，有效期 30 天</p>
          <button
            type="button"
            className="mp-btn-block mt-3 min-h-[44px] rounded-md bg-white text-wx-sm font-medium text-pdd-red active:opacity-90 disabled:opacity-60"
            disabled={claiming}
            onClick={() => void handleClaim()}
          >
            {claiming ? "领取中…" : "立即领取完善资料券"}
          </button>
        </div>
      )}

      {couponClaimed && (
        <div className="mx-4 mt-3 rounded-lg bg-[#f7f7f7] px-4 py-3 text-center text-wx-xs text-wx-secondary">
          完善资料券已领取 ·{" "}
          <Link to="/plaza/coupons" className="text-pdd-red">
            去券包查看
          </Link>
        </div>
      )}

      {issuedCoupon && (
        <div className="mx-4 mt-3 rounded-lg border border-pdd-red/30 bg-[#fff8f8] px-4 py-3 text-center">
          <p className="text-wx-sm font-medium text-pdd-red">领取成功</p>
          <p className="mt-1 text-wx-xs text-wx-secondary">
            {issuedCoupon.title} · 满 {issuedCoupon.min_spend_yuan} 减 {issuedCoupon.discount_yuan}
          </p>
        </div>
      )}

      {drafts.map((member, index) => (
        <MpPanel key={member.member_id ?? index} title={`成员 ${index + 1}`}>
          <div className="px-4 pb-4">
            {drafts.length > 1 && (
              <div className="mb-3 flex justify-end">
                <button
                  type="button"
                  className="text-wx-xs text-wx-secondary active:text-wx-red"
                  disabled={saving}
                  onClick={() => removeMember(index)}
                >
                  移除此成员
                </button>
              </div>
            )}
            <label className="block">
              <span className="mb-1 block text-wx-xs text-wx-secondary">昵称</span>
              <input
                className="mp-search-input !pl-3 w-full"
                value={member.nickname}
                onChange={(event) =>
                  updateMember(index, { nickname: event.target.value })
                }
                placeholder="如：爸爸、小宝"
                disabled={saving}
                maxLength={20}
              />
            </label>

            <ChipPicker
              label="与您的关系"
              options={FAMILY_MEMBER_RELATIONS}
              labels={FAMILY_MEMBER_RELATION_LABELS}
              value={member.relation}
              onChange={(relation) =>
                updateMember(index, { relation: relation as FamilyMemberRelation })
              }
              disabled={saving}
            />

            <ChipPicker
              label="年龄段"
              options={FAMILY_MEMBER_AGE_GROUPS}
              labels={FAMILY_MEMBER_AGE_GROUP_LABELS}
              value={member.age_group}
              onChange={(age_group) =>
                updateMember(index, { age_group: age_group as FamilyMemberAgeGroup })
              }
              disabled={saving}
            />

            <ExclusiveTagPicker
              label="过敏食物"
              hint="必选。无过敏请选「无已知过敏」，推荐时会自动避开相关食材。"
              options={options?.food_allergies ?? [ALLERGY_NONE]}
              value={member.food_allergies}
              onChange={(food_allergies) => updateMember(index, { food_allergies })}
              disabled={saving}
              noneValue={ALLERGY_NONE}
            />

            <ExclusiveTagPicker
              label="慢性病 / 长期健康情况"
              hint="必选。无慢性病请选「无」，系统会据此调整低盐、低糖等推荐。"
              options={options?.chronic_conditions ?? [CONDITION_NONE]}
              value={member.chronic_conditions}
              onChange={(chronic_conditions) => updateMember(index, { chronic_conditions })}
              disabled={saving}
              noneValue={CONDITION_NONE}
            />

            <TagPicker
              label="忌口 / 饮食禁忌（可多选）"
              hint="如忌辛辣、忌海鲜、素食等，推荐时会过滤不适合菜谱。"
              options={options?.dietary_restrictions ?? []}
              value={member.dietary_restrictions}
              onChange={(dietary_restrictions) => updateMember(index, { dietary_restrictions })}
              disabled={saving}
            />

            <TagPicker
              label="健康偏好（可多选）"
              options={options?.health_tags ?? HEALTH_TAG_OPTIONS}
              value={member.health_tags}
              onChange={(health_tags) => updateMember(index, { health_tags })}
              disabled={saving}
            />

            <TagPicker
              label="口味偏好（可多选）"
              options={options?.taste_preferences ?? TASTE_PREFERENCE_OPTIONS}
              value={member.taste_preferences}
              onChange={(taste_preferences) => updateMember(index, { taste_preferences })}
              disabled={saving}
            />

            <TagPicker
              label="饮食目标（可多选）"
              hint="营养团队建议：控体重、易消化、少油烟等。"
              options={options?.dietary_goals ?? []}
              value={member.dietary_goals}
              onChange={(dietary_goals) => updateMember(index, { dietary_goals })}
              disabled={saving}
            />

            <TagPicker
              label="营养侧重（可多选）"
              hint="适合儿童、老人等：补钙、补铁、低嘌呤等。"
              options={options?.nutrition_focus ?? []}
              value={member.nutrition_focus}
              onChange={(nutrition_focus) => updateMember(index, { nutrition_focus })}
              disabled={saving}
            />

            <label className="mt-3 block">
              <span className="mb-1 block text-wx-xs text-wx-secondary">
                补充说明（选填）
              </span>
              <textarea
                className="mp-search-input min-h-[72px] w-full resize-none !py-2 !pl-3"
                value={member.custom_notes ?? ""}
                onChange={(event) =>
                  updateMember(index, { custom_notes: event.target.value })
                }
                placeholder="如：不吃香菜、晚餐需少盐"
                disabled={saving}
                maxLength={100}
              />
            </label>

            {!isDraftComplete(member) && (
              <p className="mt-3 text-wx-xs text-wx-secondary">
                请填写昵称、过敏与慢性病情况，并至少选择一项健康或口味偏好
              </p>
            )}
          </div>
        </MpPanel>
      ))}

      {drafts.length < MAX_FAMILY_MEMBERS && (
        <div className="px-4 pb-2">
          <button
            type="button"
            className="w-full rounded-lg border border-dashed border-wx-border bg-white py-3 text-wx-sm font-medium text-pdd-red active:bg-[#fff8f8]"
            disabled={saving}
            onClick={addMember}
          >
            + 添加家庭成员（{drafts.length}/{MAX_FAMILY_MEMBERS}）
          </button>
        </div>
      )}

      <div className="px-4 py-4">
        <MpButton block disabled={saving} onClick={() => void handleSave()}>
          {saving ? "保存中…" : "保存家庭资料"}
        </MpButton>
        {saveMessage && (
          <p className="mt-2 text-center text-wx-xs text-pdd-red">{saveMessage}</p>
        )}
        {error && (
          <p className="mt-2 text-center text-wx-sm text-wx-red">{error}</p>
        )}
        <p className="mt-4 text-center text-wx-xs text-wx-secondary">
          用餐人数会随已保存的成员数自动更新；也可在
          <Link to="/settings" className="mx-1 text-pdd-red">
            我的设置
          </Link>
          中手动调整（用于购物清单份量）
        </p>
      </div>
    </MpPage>
  );
}
