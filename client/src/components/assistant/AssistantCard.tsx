import type { AssistantCard } from "../../types/api";

interface AssistantCardViewProps {
  card: AssistantCard;
  onAction: (actionId: string) => void;
  acting?: boolean;
  isElderMode?: boolean;
}

export default function AssistantCardView({
  card,
  onAction,
  acting = false,
  isElderMode = false,
}: AssistantCardViewProps) {
  const allDisabled = card.actions.every((action) => action.disabled);

  return (
    <div className="assistant-card">
      <div className="assistant-card-header">
        <p className={isElderMode ? "text-base font-semibold" : "text-sm font-semibold"}>
          {card.title}
        </p>
        {card.subtitle && (
          <p className="mt-0.5 text-xs text-wx-secondary">{card.subtitle}</p>
        )}
      </div>
      {card.fields.length > 0 && (
        <dl className="assistant-card-fields">
          {card.fields.map((field) => (
            <div key={field.label} className="assistant-card-field">
              <dt>{field.label}</dt>
              <dd>{field.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {card.actions.length > 0 && (
        <div className="assistant-card-actions">
          {card.actions.map((action) => (
            <button
              key={action.id}
              type="button"
              disabled={acting || action.disabled || allDisabled}
              onClick={() => onAction(action.id)}
              className={[
                "assistant-card-btn",
                action.style === "primary"
                  ? "assistant-card-btn-primary"
                  : action.style === "danger"
                    ? "assistant-card-btn-danger"
                    : "assistant-card-btn-default",
              ].join(" ")}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
