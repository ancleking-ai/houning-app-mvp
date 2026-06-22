import { useEffect, useState } from "react";

import type { Product } from "../../types/api";

import HorizontalScrollRail from "../HorizontalScrollRail";
import ProductImage from "../ProductImage";

import { discountPercent, formatProductUnitPrice, showListPrice } from "../../utils/price";

import { formatFeedSocialLabel } from "../../utils/productSocial";



interface FlashDealsSectionProps {

  products: Product[];

  syncedAt?: string;

  saleUpdatedAtLabel?: string;

}



function getCountdownTarget(syncedAt?: string): Date {

  const base = syncedAt ? new Date(syncedAt) : new Date();

  if (Number.isNaN(base.getTime())) {

    const fallback = new Date();

    fallback.setHours(fallback.getHours() + 2, 0, 0, 0);

    return fallback;

  }

  const target = new Date(base);

  target.setHours(target.getHours() + 2, 0, 0, 0);

  if (target.getTime() <= Date.now()) {

    target.setDate(target.getDate() + 1);

    target.setHours(22, 0, 0, 0);

  }

  return target;

}



function formatCountdown(ms: number): string {

  const totalSec = Math.max(0, Math.floor(ms / 1000));

  const h = Math.floor(totalSec / 3600);

  const m = Math.floor((totalSec % 3600) / 60);

  const s = totalSec % 60;

  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");

}



export default function FlashDealsSection({
  products,
  syncedAt,
  saleUpdatedAtLabel,
}: FlashDealsSectionProps) {

  const [countdown, setCountdown] = useState("02:00:00");



  useEffect(() => {

    const target = getCountdownTarget(syncedAt);

    const tick = () => {

      setCountdown(formatCountdown(target.getTime() - Date.now()));

    };

    tick();

    const timer = window.setInterval(tick, 1000);

    return () => window.clearInterval(timer);

  }, [syncedAt]);



  if (products.length === 0) {

    return null;

  }



  const displayProducts = products.slice(0, 6);



  return (

    <section id="flash-deals" className="pdd-flash scroll-mt-20">

      <div className="pdd-flash-header">

        <div className="pdd-flash-title">

          <span aria-hidden></span>

          限时特价

          <span className="pdd-flash-timer">{countdown}</span>

        </div>

        {saleUpdatedAtLabel && (
          <span className="text-[10px] font-normal text-wx-secondary">{saleUpdatedAtLabel}</span>
        )}

        <span className="pdd-flash-more">{displayProducts.length} 款 ›</span>

      </div>



      <HorizontalScrollRail trackClassName="home-deals-scroll" ariaLabel="限时特价商品">
        {displayProducts.map((product) => {

          const onSale = showListPrice(product);

          const discount = onSale

            ? discountPercent(product.price, product.list_price)

            : null;

          const socialLabel = formatFeedSocialLabel(product.buying_count ?? 0);



          return (

            <a
              key={product.product_id}
              href={`#product-${product.product_id}`}
              className="home-deal-card"
              data-scroll-card
            >

              <div className="home-deal-thumb">

                <ProductImage product={product} />

                {discount != null && (

                  <span className="home-deal-badge">省{discount}%</span>

                )}

              </div>

              <p className="home-deal-name">{product.product_name}</p>

              <p className="home-deal-price">

                {formatProductUnitPrice(product.price, product.unit)}

              </p>

              {onSale && product.list_price != null && (

                <p className="home-deal-was">

                  {formatProductUnitPrice(product.list_price, product.unit)}

                </p>

              )}

              <p className="mt-0.5 truncate text-[9px] text-wx-secondary">{socialLabel}</p>

            </a>

          );

        })}
      </HorizontalScrollRail>

    </section>

  );

}

