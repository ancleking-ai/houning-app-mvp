import { useEffect, useState } from "react";
import type { Product } from "../types/api";
import { getProductVisual } from "../utils/productVisual";

const LOCAL_EXTENSIONS = [".jpg", ".jpeg", ".webp", ".png"];

interface ProductImageProps {
  product: Pick<Product, "product_id" | "product_name" | "image_url" | "shelf_zone" | "category">;
  className?: string;
}

function buildLocalCandidates(
  productId: string,
  imageUrl: string | null | undefined
): string[] {
  const candidates: string[] = [
    `/products/${productId}.svg`,
    "/products/default.svg",
  ];
  for (const ext of LOCAL_EXTENSIONS) {
    candidates.push(`/products/${productId}${ext}`);
  }
  if (imageUrl && imageUrl.length > 0 && !/^https?:\/\//i.test(imageUrl)) {
    if (!candidates.includes(imageUrl)) {
      candidates.unshift(imageUrl);
    }
  }
  return [...new Set(candidates)];
}

export default function ProductImage({ product, className = "" }: ProductImageProps) {
  const visual = getProductVisual(product.shelf_zone, product.category);
  const candidates = buildLocalCandidates(product.product_id, product.image_url);
  const [srcIndex, setSrcIndex] = useState(0);

  useEffect(() => {
    setSrcIndex(0);
  }, [product.product_id, product.image_url]);

  if (srcIndex >= candidates.length) {
    return (
      <div
        className={["flex h-full w-full items-center justify-center", className].join(" ")}
        style={{ background: `linear-gradient(145deg, ${visual.from}, ${visual.to})` }}
      >
        <span className="text-4xl drop-shadow-sm" aria-hidden>
          {visual.emoji}
        </span>
      </div>
    );
  }

  return (
    <img
      src={candidates[srcIndex]}
      alt={product.product_name}
      className={["h-full w-full object-cover", className].join(" ")}
      loading="lazy"
      onError={() => setSrcIndex((current) => current + 1)}
    />
  );
}
