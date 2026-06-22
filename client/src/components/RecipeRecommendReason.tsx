interface RecipeRecommendReasonProps {
  reason?: string;
  className?: string;
}

export default function RecipeRecommendReason({
  reason,
  className = "mt-1.5",
}: RecipeRecommendReasonProps) {
  if (!reason?.trim()) {
    return null;
  }

  const icon = reason.includes("特价")
    ? "🔥"
    : /主材|主要食材|现有食材|买到/.test(reason)
      ? "✅"
      : "💡";

  return (
    <p className={`text-sm text-emerald-600 ${className}`}>
      {icon} {reason}
    </p>
  );
}
