import { Link } from "react-router-dom";
import type { Product } from "../../types/api";
import ProductImage from "../ProductImage";
import { highlightMatch } from "../ProductSearchBar";
import {
  discountPercent,
  formatProductUnitPrice,
  showListPrice,
} from "../../utils/price";
import { formatFeedSocialLabel } from "../../utils/productSocial";

interface PddProductFeedCardProps {
  product: Product;
  selected: boolean;
  onToggle: (productId: string) => void;
  highlightQuery?: string;
}

export default function PddProductFeedCard({
  product,
  selected,
  onToggle,
  highlightQuery = "",
}: PddProductFeedCardProps) {
  const onSale = showListPrice(product);
  const discount = onSale ? discountPercent(product.price, product.list_price) : null;
  const buyingCount = product.buying_count ?? 0;
  const socialLabel = formatFeedSocialLabel(buyingCount);
  const hasGroupBuy = product.group_price != null && product.group_buy_target != null;

  return (
    <article className="pdd-feed-card">
      <button
        type="button"
        id={`product-${product.product_id}`}
        onClick={() => onToggle(product.product_id)}
        className="flex w-full flex-col text-left"
      >
        <div className="pdd-feed-thumb">
          <ProductImage product={product} />
          {onSale && discount != null ? (
            <span className="pdd-feed-discount">-{discount}%</span>
          ) : product.is_on_sale === 1 ? (
            <span className="pdd-feed-member">会员</span>
          ) : null}
        </div>

        <div className="pdd-feed-body">
          <p className="pdd-feed-name">
            {highlightQuery
              ? highlightMatch(product.product_name, highlightQuery)
              : product.product_name}
          </p>
          {hasGroupBuy ? (
            <div className="pdd-feed-group-price">
              <span className="pdd-feed-group-tag">{product.group_buy_target}人团</span>
              <span className="pdd-feed-price pdd-feed-price-group">
                ¥{product.group_price!.toFixed(2)}
              </span>
              <span className="pdd-feed-was inline">
                单买 {formatProductUnitPrice(product.price, product.unit)}
              </span>
            </div>
          ) : (
            <>
              <p className="pdd-feed-price">
                {formatProductUnitPrice(product.price, product.unit)}
              </p>
              {onSale && product.list_price != null && (
                <p className="pdd-feed-was">
                  {formatProductUnitPrice(product.list_price, product.unit)}
                </p>
              )}
            </>
          )}
          <p className="pdd-feed-social">{socialLabel}</p>
          {hasGroupBuy ? (
            <span
              className={[
                "pdd-feed-add",
                selected ? "pdd-feed-add-selected" : "",
              ].join(" ")}
            >
              {selected ? "已加入清单" : "+ 单独买"}
            </span>
          ) : (
            <span
              className={[
                "pdd-feed-add",
                selected ? "pdd-feed-add-selected" : "",
              ].join(" ")}
            >
              {selected ? "已加入清单" : "+ 选购"}
            </span>
          )}
        </div>
      </button>
      {hasGroupBuy && (
        <Link
          to={`/group-buy/new?product_id=${encodeURIComponent(product.product_id)}`}
          className="pdd-feed-group-btn"
          onClick={(event) => event.stopPropagation()}
        >
          发起拼单
        </Link>
      )}
    </article>
  );
}
