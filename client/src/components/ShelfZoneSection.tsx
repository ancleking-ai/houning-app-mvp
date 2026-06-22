import { useState } from "react";
import type { ShoppingListItem } from "../types/api";
import ProductPrice from "./ProductPrice";
import SaleBadge from "./SaleBadge";
import ShoppingListQuantityCalc from "./ShoppingListQuantityCalc";
import { formatPriceYuan, lineSubtotal } from "../utils/price";

interface ShelfZoneSectionProps {
  shelfZone: string;
  items: ShoppingListItem[];
  familySize: number;
  saleUpdatedAtLabel?: string;
  defaultOpen?: boolean;
  checkable?: boolean;
  isChecked?: (productId: string) => boolean;
  onToggleChecked?: (productId: string) => void;
}

export default function ShelfZoneSection({
  shelfZone,
  items,
  familySize,
  saleUpdatedAtLabel,
  defaultOpen = true,
  checkable = false,
  isChecked,
  onToggleChecked,
}: ShelfZoneSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="mp-panel-title flex w-full items-center justify-between px-4 py-3 text-left active:bg-gray-50"
      >
        <span>{shelfZone}</span>
        <span className="text-wx-secondary">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="mp-cell-group">
          {items.map((item) => {
            const subtotal = lineSubtotal(item.price, item.quantity);
            const checked = checkable && isChecked?.(item.product_id);
            const boughtClass = checked ? "text-gray-400 line-through" : "";
            return (
              <div key={item.product_id} className="mp-cell items-start gap-2 py-3">
                {checkable && (
                  <label className="mt-0.5 flex shrink-0 cursor-pointer items-center">
                    <input
                      type="checkbox"
                      checked={Boolean(checked)}
                      onChange={() => onToggleChecked?.(item.product_id)}
                      className="h-5 w-5 shrink-0 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                      aria-label={`${item.product_name} 已买到`}
                    />
                  </label>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`mp-cell-label ${boughtClass}`}>{item.product_name}</span>
                    {item.is_on_sale && <SaleBadge updatedAtLabel={saleUpdatedAtLabel} />}
                  </div>
                  <div className={`mt-1 ${checked ? "opacity-60" : ""}`}>
                    <ProductPrice
                      product={{
                        price: item.price,
                        list_price: item.list_price,
                        unit: item.unit,
                        is_on_sale: item.is_on_sale ? 1 : 0,
                      }}
                      align="left"
                    />
                  </div>
                </div>
                <div className={`ml-2 shrink-0 text-right ${boughtClass}`}>
                  <ShoppingListQuantityCalc
                    item={item}
                    familySize={familySize}
                  />
                  <div className="mt-1 text-wx-sm font-semibold text-wx-red">
                    {formatPriceYuan(subtotal)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
