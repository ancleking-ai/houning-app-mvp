interface RecipeCoverageBadgeProps {
  coverageRatio?: number;
  mainMatchCount?: number;
  mainTotal?: number;
  missingCount?: number;
  missingOnSale?: number;
  className?: string;
}

export default function RecipeCoverageBadge({
  coverageRatio,
  mainMatchCount,
  mainTotal,
  missingCount,
  missingOnSale,
  className = "",
}: RecipeCoverageBadgeProps) {
  if (coverageRatio == null && mainMatchCount == null) {
    return null;
  }

  const ratio = coverageRatio ?? 0;
  const mainLabel =
    mainTotal != null && mainTotal > 0 && mainMatchCount != null
      ? `主材 ${mainMatchCount}/${mainTotal}`
      : null;

  let hint: string | null = null;
  if (ratio >= 75) {
    hint = "今晚就能做";
  } else if (missingOnSale != null && missingOnSale > 0) {
    hint = `再补 ${missingOnSale} 样特价即可`;
  } else if (missingCount != null && missingCount > 0) {
    hint = `还差 ${missingCount} 样食材`;
  }

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`.trim()}>
      {mainLabel && (
        <span className="inline-block rounded bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-medium text-[#2b5ea8] ring-1 ring-[#d6e4ff]">
          {mainLabel}
        </span>
      )}
      {coverageRatio != null && (
        <span className="inline-block rounded bg-[#f0faf4] px-1.5 py-0.5 text-[10px] font-medium text-[#2d7a4a] ring-1 ring-[#cce8d6]">
          备料 {ratio}%
        </span>
      )}
      {hint && (
        <span className="text-[10px] text-wx-secondary">{hint}</span>
      )}
    </div>
  );
}
