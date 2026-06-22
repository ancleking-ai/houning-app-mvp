import { Link } from "react-router-dom";
import { formatAssistantNudgeText, type CoverageHintInput } from "../../utils/coverageHint";

interface AssistantPurchaseNudgeProps extends CoverageHintInput {
  recipeId: string;
  recipeName: string;
  onOpenAssistant: () => void;
  onDismiss: () => void;
}

export default function AssistantPurchaseNudge({
  recipeId,
  recipeName,
  onOpenAssistant,
  onDismiss,
  coverage_ratio,
  main_match_count,
  main_total,
  missing_count,
  missing_on_sale,
  match_count,
}: AssistantPurchaseNudgeProps) {
  return (
    <div className="assistant-purchase-nudge">
      <button type="button" className="assistant-purchase-nudge-close" onClick={onDismiss}>
        ×
      </button>
      <p className="assistant-purchase-nudge-title">小宁推荐</p>
      <p className="assistant-purchase-nudge-text">
        {formatAssistantNudgeText(recipeName, {
          coverage_ratio,
          main_match_count,
          main_total,
          missing_count,
          missing_on_sale,
          match_count,
        })}
      </p>
      <div className="assistant-purchase-nudge-actions">
        <Link
          to={`/recipes/${recipeId}`}
          state={{ source: "post_purchase" }}
          className="assistant-purchase-nudge-link"
        >
          查看做法
        </Link>
        <button type="button" onClick={onOpenAssistant} className="assistant-purchase-nudge-btn">
          问小宁
        </button>
      </div>
    </div>
  );
}
