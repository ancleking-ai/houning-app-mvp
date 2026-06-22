interface ShoppingListCalculatingStateProps {
  familySize?: number;
  /** 关怀只读等场景可覆盖默认文案 */
  message?: string;
}

export default function ShoppingListCalculatingState({
  familySize = 2,
  message,
}: ShoppingListCalculatingStateProps) {
  const text =
    message ?? `正在根据您家${familySize}口人计算所需食材...`;

  return (
    <div
      className="mx-3 mt-2 flex min-h-[180px] flex-col items-center justify-center gap-4 rounded-xl bg-white px-6 py-10 ring-1 ring-wx-border"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="flex items-center gap-1.5" aria-hidden="true">
        {[0, 150, 300].map((delayMs) => (
          <span
            key={delayMs}
            className="h-2 w-2 animate-bounce rounded-full bg-emerald-500"
            style={{ animationDelay: `${delayMs}ms` }}
          />
        ))}
      </div>
      <p className="text-center text-wx-sm leading-relaxed text-wx-secondary">{text}</p>
    </div>
  );
}

export const SHOPPING_LIST_CALC_MIN_MS = 800;

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}
