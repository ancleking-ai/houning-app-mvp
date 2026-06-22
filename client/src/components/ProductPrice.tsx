import type { Product } from "../types/api";
import { formatPriceYuan, formatProductUnitPrice, showListPrice } from "../utils/price";

interface ProductPriceProps {
  product: Pick<Product, "price" | "list_price" | "unit" | "is_on_sale">;
  align?: "left" | "right";
  size?: "sm" | "md";
}

export default function ProductPrice({
  product,
  align = "right",
  size = "sm",
}: ProductPriceProps) {
  const onSale = showListPrice(product);
  const priceClass = size === "md" ? "text-wx font-semibold" : "text-wx-sm font-semibold";
  const listClass = "text-wx-xs text-wx-secondary line-through";

  return (
    <div className={align === "right" ? "text-right" : "text-left"}>
      <div className={[priceClass, onSale ? "text-wx-red" : "text-wx-text"].join(" ")}>
        {formatProductUnitPrice(product.price, product.unit)}
      </div>
      {onSale && product.list_price != null && (
        <div className={listClass}>{formatProductUnitPrice(product.list_price, product.unit)}</div>
      )}
    </div>
  );
}

export function ProductPriceInline({ product }: { product: Product }) {
  const onSale = showListPrice(product);
  return (
    <span className="shrink-0 text-wx-sm">
      <span className={onSale ? "font-semibold text-wx-red" : "font-medium text-wx-text"}>
        {formatPriceYuan(product.price)}
      </span>
      {product.unit && <span className="text-wx-secondary">/{product.unit}</span>}
    </span>
  );
}
