interface RecommendationContextBannerProps {
  context?: string | null;
  className?: string;
}

export default function RecommendationContextBanner({
  context,
  className = "mx-3 mt-2",
}: RecommendationContextBannerProps) {
  if (!context?.trim()) {
    return null;
  }

  return (
    <p
      className={`rounded-lg bg-[#f0faf4] px-3 py-2 text-[11px] leading-relaxed text-[#2d7a4a] ring-1 ring-[#cce8d6] ${className}`.trim()}
    >
      {context}
    </p>
  );
}
