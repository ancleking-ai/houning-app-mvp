interface ShoppingListSaleHintProps {
  saleItemCount: number;
  updatedAtLabel?: string;
}

export default function ShoppingListSaleHint({
  saleItemCount,
  updatedAtLabel,
}: ShoppingListSaleHintProps) {
  if (saleItemCount <= 0) {
    return null;
  }

  return (
    <div className="mx-3 mt-2 rounded-xl bg-red-50 px-4 py-2.5 text-wx-xs text-wx-red ring-1 ring-red-100">
      本清单含 {saleItemCount} 件今日特价商品
      {updatedAtLabel ? `（${updatedAtLabel}）` : ""}
    </div>
  );
}
