export type PostPurchaseStep = "purchase" | "recipes" | "detail" | "list";

interface PostPurchaseStepBarProps {
  active: PostPurchaseStep;
  className?: string;
}

const STEPS: { id: PostPurchaseStep; label: string }[] = [
  { id: "purchase", label: "已结算" },
  { id: "recipes", label: "拿手菜" },
  { id: "detail", label: "看做法" },
  { id: "list", label: "清单" },
];

export default function PostPurchaseStepBar({
  active,
  className = "",
}: PostPurchaseStepBarProps) {
  const activeIndex = STEPS.findIndex((step) => step.id === active);

  return (
    <div className={`pdd-post-steps ${className}`.trim()} aria-label="购后流程">
      {STEPS.map((step, index) => {
        const done = index < activeIndex;
        const current = index === activeIndex;
        return (
          <div
            key={step.id}
            className={[
              "pdd-post-step",
              done ? "pdd-post-step-done" : "",
              current ? "pdd-post-step-active" : "",
            ].join(" ")}
          >
            <span className="pdd-post-step-dot" aria-hidden>
              {done ? "✓" : index + 1}
            </span>
            <span className="pdd-post-step-label">{step.label}</span>
          </div>
        );
      })}
    </div>
  );
}
