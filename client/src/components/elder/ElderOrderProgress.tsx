export type ElderOrderStep = 0 | 1 | 2;

export type ElderOrderStatus = "paid" | "delivering" | "delivered" | string;

const STEPS: { step: ElderOrderStep; icon: string; label: string }[] = [
  { step: 0, icon: "✓", label: "已下单" },
  { step: 1, icon: "🚚", label: "配送中" },
  { step: 2, icon: "🏠", label: "已送达" },
];

export function statusToElderStep(status: ElderOrderStatus): ElderOrderStep {
  if (status === "delivered") {
    return 2;
  }
  if (status === "delivering") {
    return 1;
  }
  return 0;
}

interface ElderOrderProgressProps {
  activeStep: ElderOrderStep;
  className?: string;
}

export default function ElderOrderProgress({
  activeStep,
  className = "",
}: ElderOrderProgressProps) {
  return (
    <div
      className={["elder-order-progress", className].filter(Boolean).join(" ")}
      role="list"
      aria-label="订单进度"
    >
      {STEPS.map((item, index) => {
        const done = item.step <= activeStep;
        const current = item.step === activeStep;
        return (
          <div key={item.label} className="contents" role="listitem">
            {index > 0 && (
              <div
                className={[
                  "elder-order-progress-line",
                  item.step <= activeStep ? "elder-order-progress-line-done" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-hidden
              />
            )}
            <div
              className={[
                "elder-order-progress-step",
                done ? "elder-order-progress-step-done" : "",
                current ? "elder-order-progress-step-current" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <span className="elder-order-progress-icon" aria-hidden>
                {item.icon}
              </span>
              <span className="elder-order-progress-label">{item.label}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
