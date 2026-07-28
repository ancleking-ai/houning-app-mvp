import { useEffect, useRef, useState } from "react";

function formatCash(value: number): string {
  return value.toFixed(2);
}

export default function RollingCashAmount({
  value,
  animating = false,
  size = "hero",
}: {
  value: number;
  animating?: boolean;
  size?: "hero" | "compact";
}) {
  const [display, setDisplay] = useState(value);
  const frameRef = useRef<number | null>(null);
  const fromRef = useRef(value);

  useEffect(() => {
    if (!animating) {
      setDisplay(value);
      fromRef.current = value;
      return;
    }

    const from = fromRef.current;
    const to = value;
    const start = performance.now();
    const duration = 900;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      setDisplay(from + (to - from) * eased);
      if (progress < 1) {
        frameRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = to;
      }
    };

    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, [value, animating]);

  const isHero = size === "hero";

  return (
    <div className={`cash-amount-wrap ${animating ? "cash-amount-pulse" : ""}`}>
      <span className={isHero ? "cash-amount-symbol" : "cash-amount-symbol-sm"}>¥</span>
      <span className={isHero ? "cash-amount-value" : "cash-amount-value-sm"}>
        {formatCash(display)}
      </span>
    </div>
  );
}
