import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { ErrorState, LoadingState } from "./AsyncState";
import FamilySizePicker from "./FamilySizePicker";
import { useUser } from "../context/UserContext";
import type { HouseholdDetail, HouseholdMember, HouseholdRole } from "../types/api";

const ROLE_LABELS: Record<HouseholdRole, string> = {
  owner: "主账号",
  member: "家庭成员",
  caregiver: "关怀账号",
};

function canManageMembers(role: HouseholdRole | null): boolean {
  return role === "owner" || role === "caregiver";
}

interface MemberRowProps {
  member: HouseholdMember;
  isSelf: boolean;
  canManage: boolean;
  actorUserId: string;
  onUpdated: () => void;
}

function MemberRow({
  member,
  isSelf,
  canManage,
  actorUserId,
  onUpdated,
}: MemberRowProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = async (size: number) => {
    if (size === member.family_size) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.updateMemberFamilySize(actorUserId, member.user_id, size);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const showManage = canManage && member.role === "member" && !isSelf;

  return (
    <li className="mp-cell flex-col items-stretch !min-h-0 py-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-wx font-medium text-wx-text">{member.display_name}</span>
          {isSelf && <span className="ml-2 text-wx-xs text-pdd-red">（我）</span>}
        </div>
        <span className="mp-tag">{ROLE_LABELS[member.role]}</span>
      </div>

      <p className="mb-3 text-wx-sm text-wx-secondary">
        用餐人数：<strong className="text-wx-text">{member.family_size}</strong>
      </p>

      {showManage && (
        <div className="space-y-3 border-t border-wx-border pt-3">
          <p className="text-wx-xs text-wx-secondary">为 TA 调整用餐人数</p>
          <FamilySizePicker
            value={member.family_size}
            onChange={handleChange}
            disabled={saving}
          />
          {error && <p className="text-center text-sm text-red-600">{error}</p>}
        </div>
      )}

      {canManage && member.role === "member" && !isSelf && (
        <Link
          to={`/shopping-list?for=${member.user_id}&name=${encodeURIComponent(member.display_name)}`}
          className="mt-3 inline-flex min-h-[44px] items-center text-pdd-red"
        >
          查看 TA 的购物清单
        </Link>
      )}
    </li>
  );
}

export default function FamilyCareSection() {
  const { user } = useUser();
  const [detail, setDetail] = useState<HouseholdDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [householdName, setHouseholdName] = useState("我的家庭");
  const [displayName, setDisplayName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [joinRole, setJoinRole] = useState<"member" | "caregiver">("caregiver");

  const load = useCallback(async () => {
    if (!user) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.getMyHousehold(user.user_id);
      if (data.household === null) {
        setDetail(null);
      } else {
        setDetail(data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败，请重试");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    if (!user || !displayName.trim()) {
      setActionError("请填写您的称呼（如：妈妈、儿子）");
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      const created = await api.createHousehold(
        user.user_id,
        householdName.trim() || "我的家庭",
        displayName.trim()
      );
      setDetail(created);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "创建失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async () => {
    if (!user || !displayName.trim() || !inviteCode.trim()) {
      setActionError("请填写称呼和邀请码");
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      const joined = await api.joinHousehold(
        user.user_id,
        inviteCode.trim(),
        displayName.trim(),
        joinRole
      );
      setDetail(joined);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "加入失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeave = async () => {
    if (!user || !window.confirm("确定退出当前家庭组吗？")) {
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      await api.leaveHousehold(user.user_id);
      setDetail(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "退出失败");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingState text="加载家庭组..." />;
  }

  if (error) {
    return <ErrorState message="加载失败，请重试" onRetry={() => void load()} />;
  }

  if (!detail) {
    return (
      <section className="mt-2">
        <div className="mp-panel-title">家庭关怀</div>
        <div className="mp-cell-group px-4 py-4">
          <p className="mb-4 text-wx-sm text-wx-secondary">子女可创建家庭组并分享邀请码，远程帮父母调整用餐人数、查看购物清单。</p>

        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-wx-sm text-wx-secondary">您的称呼</span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="如：儿子、妈妈"
              className="mp-search-input !pl-3"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-wx-sm text-wx-secondary">家庭组名</span>
            <input
              value={householdName}
              onChange={(e) => setHouseholdName(e.target.value)}
              placeholder="我的家庭"
              className="mp-search-input !pl-3"
            />
          </label>
        </div>

        <div className="grid gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleCreate()}
            className="mp-btn-primary mp-btn-block"
          >
            创建家庭组
          </button>

          <div className="rounded-md border border-dashed border-wx-border p-4">
            <p className="mb-3 text-wx-sm font-medium text-wx-text">已有邀请码？加入家庭组</p>
            <label className="mb-3 block">
              <span className="mb-1 block text-wx-sm text-wx-secondary">6 位邀请码</span>
              <input
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                inputMode="numeric"
                className="mp-search-input !pl-3 tracking-widest"
              />
            </label>
            <div className="mb-3 flex gap-2">
              {(["caregiver", "member"] as const).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setJoinRole(role)}
                  className={[
                    "min-h-[40px] flex-1 rounded-md text-wx-sm",
                    joinRole === role
                      ? "bg-pdd-red text-white"
                      : "bg-[#f7f7f7] text-wx-secondary ring-1 ring-wx-border",
                  ].join(" ")}
                >
                  {role === "caregiver" ? "我是子女（关怀者）" : "我是家庭成员"}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleJoin()}
              className="mp-btn-default mp-btn-block disabled:opacity-60"
            >
              加入家庭组
            </button>
          </div>
        </div>

        {actionError && <p className="text-center text-wx-sm text-wx-red">{actionError}</p>}
        </div>
      </section>
    );
  }

  const myRole = detail.my_role;
  const manageMembers = canManageMembers(myRole);

  return (
    <section className="mt-2">
      <div className="mp-panel-title">{detail.household.name}</div>
      <div className="mp-cell-group px-4 py-4">
        <p className="text-wx-sm text-wx-secondary">
          邀请码：
          <span className="ml-1 font-mono text-xl font-bold tracking-widest text-pdd-red">
            {detail.household.invite_code}
          </span>
        </p>
        <p className="mt-1 text-wx-xs text-wx-secondary">
          分享给家人加入；子女选「关怀账号」可远程协助
        </p>

      <ul className="mt-4">
        {detail.members.map((member) => (
          <MemberRow
            key={member.user_id}
            member={member}
            isSelf={member.user_id === user?.user_id}
            canManage={manageMembers}
            actorUserId={user!.user_id}
            onUpdated={() => void load()}
          />
        ))}
      </ul>

      <button
        type="button"
        disabled={submitting}
        onClick={() => void handleLeave()}
        className="mp-btn-default mp-btn-block mt-4 !text-wx-red"
      >
        退出家庭组
      </button>

      {actionError && <p className="mt-3 text-center text-wx-sm text-wx-red">{actionError}</p>}
      </div>
    </section>
  );
}
