interface ShoppingListCheckProgressProps {
  checkedCount: number;
  totalCount: number;
  allChecked: boolean;
  onClearChecked: () => void;
}

export default function ShoppingListCheckProgress({
  checkedCount,
  totalCount,
  allChecked,
  onClearChecked,
}: ShoppingListCheckProgressProps) {
  if (totalCount === 0) {
    return null;
  }

  const progressPct =
    totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  return (
    <div className="mx-3 mt-2 rounded-xl bg-white px-4 py-3 ring-1 ring-wx-border">
      <div className="flex items-center justify-between gap-3">
        <p className="text-wx-sm font-medium text-wx-text">
          已买 {checkedCount}/{totalCount} 件
        </p>
        {checkedCount > 0 && (
          <button
            type="button"
            onClick={onClearChecked}
            className="shrink-0 text-wx-xs text-wx-secondary active:opacity-70"
          >
            清空勾选
          </button>
        )}
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100"
        role="progressbar"
        aria-valuenow={checkedCount}
        aria-valuemin={0}
        aria-valuemax={totalCount}
        aria-label={`采购进度 ${checkedCount} / ${totalCount}`}
      >
        <div
          className="h-full rounded-full bg-emerald-500 transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>
      {allChecked && (
        <p className="mt-2 text-wx-sm text-emerald-600">🎉 都买齐了，准备做饭吧！</p>
      )}
    </div>
  );
}
