import type { FamilyMemberProfile, FamilyProfileStatus } from "../../types/api";
import {
  FAMILY_MEMBER_AGE_GROUP_LABELS,
  FAMILY_MEMBER_RELATION_LABELS,
} from "../../types/api";

function TagList({ label, values }: { label: string; values: string[] }) {
  if (values.length === 0) {
    return null;
  }
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {values.map((value) => (
          <span
            key={value}
            className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700"
          >
            {value}
          </span>
        ))}
      </div>
    </div>
  );
}

function MemberCard({ member }: { member: FamilyMemberProfile }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium text-gray-900">{member.nickname}</p>
          <p className="text-xs text-gray-500">
            {FAMILY_MEMBER_RELATION_LABELS[member.relation]} ·{" "}
            {FAMILY_MEMBER_AGE_GROUP_LABELS[member.age_group]}
          </p>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        <TagList label="过敏" values={member.food_allergies} />
        <TagList label="慢性病 / 健康" values={member.chronic_conditions} />
        <TagList label="忌口" values={member.dietary_restrictions} />
        <TagList label="饮食目标" values={member.dietary_goals} />
        <TagList label="营养关注" values={member.nutrition_focus} />
        <TagList label="健康标签" values={member.health_tags} />
        <TagList label="口味偏好" values={member.taste_preferences} />
        {member.custom_notes.trim() && (
          <p className="text-xs text-gray-600">
            <span className="text-gray-500">备注：</span>
            {member.custom_notes}
          </p>
        )}
      </div>
    </div>
  );
}

interface AdminFamilyProfilePanelProps {
  profile: FamilyProfileStatus | null;
  familySize: number;
}

export default function AdminFamilyProfilePanel({
  profile,
  familySize,
}: AdminFamilyProfilePanelProps) {
  if (!profile || profile.members.length === 0) {
    return (
      <section className="rounded-xl border border-dashed border-gray-200 bg-white p-4">
        <h3 className="font-semibold text-gray-900">家庭档案</h3>
        <p className="mt-2 text-sm text-gray-500">
          该会员尚未填写家庭成员资料（家庭人数 {familySize} 人）。
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-gray-900">家庭档案（只读）</h3>
          <p className="mt-1 text-sm text-gray-500">
            已完善 {profile.completed_count}/{profile.family_size} 人
            {profile.profile_complete ? " · 档案已完成" : " · 尚未全部完善"}
            {profile.coupon_claimed ? " · 完善资料券已领取" : ""}
          </p>
        </div>
        {profile.profile_complete && (
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-100">
            可用于推荐过滤
          </span>
        )}
      </div>

      {profile.dietary_constraints && (
        <div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          <p className="font-medium">家庭汇总约束（推荐/小宁会使用）</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <TagList label="过敏汇总" values={profile.dietary_constraints.allergies} />
            <TagList label="慢性病汇总" values={profile.dietary_constraints.chronic_conditions} />
            <TagList label="忌口汇总" values={profile.dietary_constraints.dietary_restrictions} />
          </div>
        </div>
      )}

      <div className="mt-4 space-y-3">
        {profile.members.map((member) => (
          <MemberCard key={member.member_id} member={member} />
        ))}
      </div>
    </section>
  );
}
