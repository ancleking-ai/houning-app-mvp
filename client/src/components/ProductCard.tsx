import { Link } from "react-router-dom";
import type { Product, RecipeSummary } from "../types/api";
import { formatHomePostPurchaseSubtitle } from "../utils/coverageHint";
import BuyingCountBadge from "./BuyingCountBadge";
import ProductImage from "./ProductImage";
import ProductPrice from "./ProductPrice";
import SaleBadge from "./SaleBadge";
import { highlightMatch } from "./ProductSearchBar";
import {
  discountPercent,
  formatPriceYuan,
  formatProductUnitPrice,
  showListPrice,
  sumProductPrices,
} from "../utils/price";
import { calcSpendPromotion, formatSpendPromoHint } from "../utils/promotions";
import { getProductVisual } from "../utils/productVisual";

interface ProductPreviewCardProps {
  product: Product;
  selected: boolean;
  onToggle: (productId: string) => void;
  highlightQuery?: string;
}

export function ProductPreviewCard({
  product,
  selected,
  onToggle,
  highlightQuery = "",
}: ProductPreviewCardProps) {
  const onSale = showListPrice(product);
  const discount = onSale ? discountPercent(product.price, product.list_price) : null;
  const buyingCount = product.buying_count ?? 0;

  return (
    <button
      type="button"
      id={`product-${product.product_id}`}
      onClick={() => onToggle(product.product_id)}
      className={[
        "home-preview-card",
        selected ? "home-preview-card-selected" : "",
      ].join(" ")}
    >
      <div className="home-preview-thumb">
        <ProductImage product={product} />
        {onSale && discount != null && (
          <span className="home-preview-badge">省{discount}%</span>
        )}
        {selected && <span className="home-preview-check"></span>}
      </div>
      <BuyingCountBadge count={buyingCount} />
      <p className="home-preview-name">
        {highlightQuery
          ? highlightMatch(product.product_name, highlightQuery)
          : product.product_name}
      </p>
      <p className="home-preview-price">
        {formatProductUnitPrice(product.price, product.unit)}
      </p>
      {onSale && product.list_price != null && (
        <p className="home-preview-was">
          原价 {formatProductUnitPrice(product.list_price, product.unit)}
        </p>
      )}
    </button>
  );
}

interface ProductGridCardProps {
  product: Product;
  selected: boolean;
  onToggle: (productId: string) => void;
  highlightQuery?: string;
}

export function ProductGridCard({
  product,
  selected,
  onToggle,
  highlightQuery = "",
}: ProductGridCardProps) {
  const onSale = showListPrice(product);
  const discount = onSale ? discountPercent(product.price, product.list_price) : null;
  const buyingCount = product.buying_count ?? 0;

  return (
    <article className="home-product-card">
      <button
        type="button"
        onClick={() => onToggle(product.product_id)}
        className="home-product-card-inner"
      >
        <div className="home-product-thumb">
          <ProductImage product={product} />
          {onSale && discount != null && (
            <span className="home-product-discount">-{discount}%</span>
          )}
          {product.is_on_sale === 1 && discount == null && (
            <span className="absolute left-1.5 top-1.5">
              <SaleBadge />
            </span>
          )}
        </div>

        <div className="home-product-body">
          <BuyingCountBadge count={buyingCount} />
          <h3 className="home-product-name">
            {highlightQuery
              ? highlightMatch(product.product_name, highlightQuery)
              : product.product_name}
          </h3>
          <div className="home-product-price-row">
            <span className={onSale ? "home-product-price-sale" : "home-product-price"}>
              {formatProductUnitPrice(product.price, product.unit)}
            </span>
            {onSale && product.list_price != null && (
              <span className="home-product-list-price">
                {formatPriceYuan(product.list_price)}
              </span>
            )}
          </div>
          <span
            className={[
              "home-product-add",
              selected ? "home-product-add-selected" : "",
            ].join(" ")}
          >
            {selected ? "已选 " : "+ 加入"}
          </span>
        </div>
      </button>
    </article>
  );
}

interface ProductShelfGridProps {
  shelfZone: string;
  products: Product[];
  selectedIds: Set<string>;
  onToggle: (productId: string) => void;
  highlightQuery?: string;
}

export function ProductShelfGrid({
  shelfZone,
  products,
  selectedIds,
  onToggle,
  highlightQuery = "",
}: ProductShelfGridProps) {
  const visual = getProductVisual(shelfZone, null);

  return (
    <section id={`shelf-${encodeURIComponent(shelfZone)}`} className="home-shelf scroll-mt-24">
      <div className="home-shelf-header">
        <span className="home-shelf-icon" aria-hidden>
          {visual.emoji}
        </span>
        <div>
          <h2 className="home-shelf-title">{shelfZone}</h2>
          <p className="home-shelf-count">{products.length} 件在售</p>
        </div>
      </div>
      <div className="home-product-grid">
        {products.map((product) => (
          <div key={product.product_id} id={`product-${product.product_id}`}>
            <ProductGridCard
              product={product}
              selected={selectedIds.has(product.product_id)}
              onToggle={onToggle}
              highlightQuery={highlightQuery}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

export function ProductRow({
  product,
  selected,
  onToggle,
  highlightQuery = "",
}: {
  product: Product;
  selected: boolean;
  onToggle: (productId: string) => void;
  highlightQuery?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onToggle(product.product_id)}
      className="mp-cell w-full items-start py-3 text-left"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate mp-cell-label">
            {highlightQuery
              ? highlightMatch(product.product_name, highlightQuery)
              : product.product_name}
          </span>
          {product.is_on_sale === 1 && <SaleBadge />}
        </div>
        <div className="mt-1">
          <ProductPrice product={product} align="left" />
        </div>
      </div>
      <div className="ml-2 flex shrink-0 flex-col items-end gap-2">
        <span
          className={[
            "flex h-7 w-7 items-center justify-center rounded-full text-sm font-medium",
            selected ? "bg-pdd-red text-white" : "bg-[#f0f0f0] text-wx-secondary",
          ].join(" ")}
        >
          {selected ? "✓" : "+"}
        </span>
      </div>
    </button>
  );
}

export function ProductShelf({
  shelfZone,
  products,
  selectedIds,
  onToggle,
  highlightQuery = "",
}: {
  shelfZone: string;
  products: Product[];
  selectedIds: Set<string>;
  onToggle: (productId: string) => void;
  highlightQuery?: string;
}) {
  return (
    <ProductShelfGrid
      shelfZone={shelfZone}
      products={products}
      selectedIds={selectedIds}
      onToggle={onToggle}
      highlightQuery={highlightQuery}
    />
  );
}

export function StickyCartBar({
  count,
  products,
  selectedIds,
}: {
  count: number;
  products: Product[];
  selectedIds: Set<string>;
}) {
  const selectedItems = products.filter((product) => selectedIds.has(product.product_id));
  const total = sumProductPrices(selectedItems);
  const promo = calcSpendPromotion(total);
  const promoHint = formatSpendPromoHint(promo);

  if (count <= 0) {
    return null;
  }

  return (
    <div className="home-cart-stack">
      {promoHint && <p className="home-cart-promo">{promoHint}</p>}
      <Link to="/cart" className="home-cart-bar">
        <div className="home-cart-bar-left">
          <span className="home-cart-badge">{count}</span>
          <div>
            <p className="home-cart-label">购物车</p>
            <p className="home-cart-total">
              {promo.discount > 0 ? (
                <>
                  合计 {formatPriceYuan(total)} · 实付{" "}
                  <strong>{formatPriceYuan(promo.payable)}</strong>
                </>
              ) : (
                <>合计 {formatPriceYuan(total)}</>
              )}
            </p>
          </div>
        </div>
        <span className="home-cart-cta">去结算</span>
      </Link>
    </div>
  );
}

/** 拼多多风底部采购条（含满减进度） */
export function PddStickyCartBar({
  count,
  products,
  selectedIds,
  purchaseCompletedAt = null,
  topPostPurchaseRecipe = null,
}: {
  count: number;
  products: Product[];
  selectedIds: Set<string>;
  purchaseCompletedAt?: string | null;
  topPostPurchaseRecipe?: RecipeSummary | null;
}) {
  const selectedItems = products.filter((product) => selectedIds.has(product.product_id));
  const total = sumProductPrices(selectedItems);
  const promo = calcSpendPromotion(total);
  const promoHint = formatSpendPromoHint(promo);

  if (count <= 0) {
    return null;
  }

  if (purchaseCompletedAt) {
    return (
      <div className="home-cart-stack">
        <Link to="/recommendations" className="pdd-cart-bar">
          <div className="home-cart-bar-left">
            <span className="pdd-cart-badge">✓</span>
            <div>
              <p className="home-cart-label">已采购 {count} 件</p>
              <p className="home-cart-total">
                {formatHomePostPurchaseSubtitle(topPostPurchaseRecipe)}
              </p>
            </div>
          </div>
          <span className="pdd-cart-cta">看拿手菜</span>
        </Link>
      </div>
    );
  }

  const progressPct = promo.nextTier
    ? Math.min(100, (promo.subtotal / promo.nextTier.threshold) * 100)
    : promo.activeTier
      ? 100
      : 0;

  return (
    <div className="home-cart-stack">
      {promoHint && (
        <div className="pdd-cart-promo-bar">
          <div
            className="pdd-cart-promo-fill"
            style={{ width: `${progressPct}%` }}
            aria-hidden
          />
          <p className="pdd-cart-promo-text">{promoHint}</p>
        </div>
      )}
      <Link to="/cart" className="pdd-cart-bar">
        <div className="home-cart-bar-left">
          <span className="pdd-cart-badge">{count}</span>
          <div>
            <p className="home-cart-label">清单 · {count} 件</p>
            <p className="home-cart-total">
              {promo.discount > 0 ? (
                <>
                  {formatPriceYuan(total)} · 实付{" "}
                  <strong>{formatPriceYuan(promo.payable)}</strong>
                </>
              ) : (
                <>合计 {formatPriceYuan(total)}</>
              )}
            </p>
          </div>
        </div>
        <span className="pdd-cart-cta">去结算</span>
      </Link>
    </div>
  );
}

export function CartFab(props: {
  count: number;
  products: Product[];
  selectedIds: Set<string>;
}) {
  return <StickyCartBar {...props} />;
}
