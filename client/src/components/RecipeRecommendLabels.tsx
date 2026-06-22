interface RecipeRecommendLabelsProps {
  labels?: string[];
  className?: string;
}

export default function RecipeRecommendLabels({
  labels,
  className = "",
}: RecipeRecommendLabelsProps) {
  if (!labels || labels.length === 0) {
    return null;
  }

  return (
    <div className={`flex flex-wrap gap-1 ${className}`.trim()}>
      {labels.map((label) => {
        const isAvoid =
          label.startsWith("已避开") ||
          label.startsWith("符合") ||
          label.startsWith("关注");
        const isMatch = label.startsWith("匹配") || label.startsWith("适合");
        return (
          <span
            key={label}
            className={[
              "inline-block rounded px-1.5 py-0.5 text-[10px] font-medium leading-tight",
              isAvoid
                ? "bg-[#fff0f0] text-pdd-red ring-1 ring-[#ffd6d6]"
                : isMatch
                  ? "bg-[#eef4ff] text-[#2b5ea8] ring-1 ring-[#d6e4ff]"
                  : "bg-[#f0faf4] text-[#2d7a4a] ring-1 ring-[#cce8d6]",
            ].join(" ")}
          >
            {label}
          </span>
        );
      })}
    </div>
  );
}
