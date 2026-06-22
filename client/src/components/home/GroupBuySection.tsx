import HorizontalScrollRail from "../HorizontalScrollRail";
import { Link } from "react-router-dom";
import type { Product } from "../../types/api";
import ProductImage from "../ProductImage";
import { formatProductUnitPrice } from "../../utils/price";
import { formatSoldLabel } from "../../utils/productSocial";

interface GroupBuySectionProps {
  products: Product[];
}

export default function GroupBuySection({ products }: GroupBuySectionProps) {
  const groupProducts = products.filter(
    (product) => product.group_price != null && product.group_buy_target != null
  );

  if (groupProducts.length === 0) {
    return null;
  }

  return (
    <section className="group-buy-section mx-3 mt-3">
      <div className="group-buy-section-head">
        <div>
          <h2 className="group-buy-section-title">拼着买 · 更便宜</h2>
          <p className="group-buy-section-sub">邀请好友凑人数，限时享拼单价</p>
        </div>
      </div>

      <HorizontalScrollRail trackClassName="group-buy-scroll" ariaLabel="拼单商品">
        {groupProducts.map((product) => {
          const sold = product.group_buy_sold_count ?? 0;
          const soldLabel = sold > 0 ? formatSoldLabel(sold * product.group_buy_target!) : "热拼中";
          return (
            <Link
              key={product.product_id}
              to={`/group-buy/new?product_id=${encodeURIComponent(product.product_id)}`}
              className="group-buy-card"
              data-scroll-card
            >
              <div className="group-buy-card-thumb">
                <ProductImage product={product} />
                <span className="group-buy-card-badge">{product.group_buy_target}人团</span>
              </div>
              <p className="group-buy-card-name">{product.product_name}</p>
              <div className="group-buy-card-prices">
                <span className="group-buy-card-price">
                  ¥{product.group_price!.toFixed(2)}
                </span>
                <span className="group-buy-card-solo">
                  单买 {formatProductUnitPrice(product.price, product.unit)}
                </span>
              </div>
              <p className="group-buy-card-social">{soldLabel}</p>
            </Link>
          );
        })}
      </HorizontalScrollRail>
    </section>
  );
}
