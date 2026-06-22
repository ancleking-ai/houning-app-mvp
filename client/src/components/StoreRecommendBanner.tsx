import type { StoreRecommendContext } from "../types/api";

export default function StoreRecommendBanner({
  context,
}: {
  context: StoreRecommendContext | null | undefined;
}) {
  if (!context) {
    return null;
  }

  const parts: string[] = [];
  if (context.featured_tags.length > 0) {
    parts.push(`本周主推：${context.featured_tags.join("、")}`);
  }
  if (context.season_label) {
    parts.push(context.season_label);
  }
  if (context.context_label) {
    parts.push(context.context_label);
  }
  if (context.featured_note?.trim()) {
    parts.push(context.featured_note.trim());
  }

  if (parts.length === 0) {
    return null;
  }

  return (
    <div className="mp-panel mx-3 mb-2 px-3 py-2">
      <p className="text-wx-xs leading-relaxed text-wx-secondary">
        {parts.join(" · ")}
      </p>
    </div>
  );
}
