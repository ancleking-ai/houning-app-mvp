import { useState } from "react";
import type { ShoppingListCalculationDetail, ShoppingListItem } from "../types/api";

interface ShoppingListQuantityCalcProps {
  item: ShoppingListItem;
  familySize: number;
  className?: string;
}

function formatScaledQty(value: number): string {
  return Number.isInteger(value) ? String(value) : String(value);
}

function buildFormulaLine(
  detail: ShoppingListCalculationDetail,
  familySize: number
): string {
  const { base_servings, quantity_per_base_serving, unit, scaled_qty } = detail;
  const prefix =
    detail.recipe_name && detail.recipe_name.length > 0
      ? `${detail.recipe_name}：`
      : "";
  return `${prefix}基准${base_servings}人份用${quantity_per_base_serving}${unit} × 您家${familySize}人 ÷ ${base_servings} = ${formatScaledQty(scaled_qty)}${unit}`;
}

export default function ShoppingListQuantityCalc({
  item,
  familySize,
  className = "",
}: ShoppingListQuantityCalcProps) {
  const [open, setOpen] = useState(false);
  const details = item.calculation_detail ?? [];

  if (details.length === 0) {
    return (
      <div className={`text-wx-sm text-wx-text ${className}`}>
        {item.quantity}
        {item.unit}
      </div>
    );
  }

  const isPinch = item.unit === "少许";
  const showTotal = !isPinch && details.length > 1;

  return (
    <div className={className}>
      <div className="flex items-center justify-end gap-1">
        <span className={`text-wx-sm text-wx-text ${open ? "" : ""}`}>
          {item.quantity}
          {item.unit}
        </span>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] text-emerald-600 ring-1 ring-emerald-200 active:bg-emerald-50"
          aria-expanded={open}
          aria-label={open ? "收起份量说明" : "查看份量说明"}
        >
          ⓘ
        </button>
      </div>
      {open && (
        <div className="mt-1.5 max-w-[220px] text-left text-[11px] leading-relaxed text-wx-secondary">
          {isPinch ? (
            <p>按少许添加，不随人数变化</p>
          ) : (
            <>
              {details.map((detail) => (
                <p key={`${detail.recipe_id}-${detail.quantity_per_base_serving}`}>
                  {details.length > 1
                    ? buildFormulaLine(detail, familySize)
                    : buildFormulaLine({ ...detail, recipe_name: "" }, familySize)}
                </p>
              ))}
              {showTotal && (
                <p className="mt-1 font-medium text-wx-text">
                  合计：{formatScaledQty(item.quantity)}
                  {item.unit}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
