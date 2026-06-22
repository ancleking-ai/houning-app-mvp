import {
  countHealthTagMatches,
  formatHealthTags,
  getMatchedHealthTags,
  matchesHealthPreferences,
} from "../utils/healthTags";

interface HealthTagBadgesProps {
  healthTagsRaw: string | undefined;
  userPreferences?: string[];
  size?: "sm" | "md";
}

export default function HealthTagBadges({
  healthTagsRaw,
  userPreferences = [],
  size = "sm",
}: HealthTagBadgesProps) {
  const tags = formatHealthTags(healthTagsRaw);
  if (tags.length === 0) {
    return null;
  }

  const matchedSet = new Set(getMatchedHealthTags(healthTagsRaw, userPreferences));
  const textClass = size === "md" ? "text-wx-sm" : "text-wx-xs";

  return (
    <div className="flex flex-wrap gap-1">
      {tags.map((tag) => {
        const isMatched = matchedSet.has(tag);
        return (
          <span
            key={tag}
            className={[
              "inline-flex items-center rounded px-1.5 py-0.5 font-medium",
              textClass,
              isMatched
                ? "bg-pdd-orange text-white"
                : "text-pdd-orange ring-1 ring-pdd-orange/30",
            ].join(" ")}
          >
            {tag}
            {isMatched && userPreferences.length > 0 ? " ✓" : null}
          </span>
        );
      })}
    </div>
  );
}

interface HealthPreferenceFilterBarProps {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  preferences: string[];
  totalCount: number;
  visibleCount: number;
}

export function HealthPreferenceFilterBar({
  enabled,
  onChange,
  preferences,
  totalCount,
  visibleCount,
}: HealthPreferenceFilterBarProps) {
  if (preferences.length === 0) {
    return null;
  }

  return (
    <div className="mp-panel px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-wx-sm font-medium text-wx-text">仅看符合偏好</p>
          <p className="mt-0.5 text-wx-xs text-wx-secondary">
            您的偏好：{preferences.join("、")}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={() => onChange(!enabled)}
          className={[
            "relative h-7 w-12 shrink-0 rounded-full transition-colors",
            enabled ? "bg-pdd-red" : "bg-gray-300",
          ].join(" ")}
        >
          <span
            className={[
              "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform",
              enabled ? "translate-x-5" : "translate-x-0.5",
            ].join(" ")}
          />
        </button>
      </div>
      {enabled && (
        <p className="mt-2 text-wx-xs text-wx-secondary">
          显示 {visibleCount} / {totalCount} 道菜
        </p>
      )}
    </div>
  );
}

export function HealthMatchHint({
  healthTagsRaw,
  userPreferences,
}: {
  healthTagsRaw: string | undefined;
  userPreferences: string[];
}) {
  if (userPreferences.length === 0) {
    return (
      <p className="mt-2 text-wx-xs text-wx-secondary">
        在「我的」中设置健康偏好后，将高亮与您匹配的标签
      </p>
    );
  }

  const matched = getMatchedHealthTags(healthTagsRaw, userPreferences);
  const matchCount = countHealthTagMatches(healthTagsRaw, userPreferences);

  if (matchCount === 0) {
    return (
      <p className="mt-2 text-wx-xs text-wx-secondary">
        此菜谱未标注与您当前偏好（{userPreferences.join("、")}）一致的标签
      </p>
    );
  }

  return (
    <p className="mt-2 text-wx-sm text-pdd-orange">
      符合您的 {matched.join("、")} 偏好
    </p>
  );
}

export { countHealthTagMatches, matchesHealthPreferences, getMatchedHealthTags };
