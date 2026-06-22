interface PostPurchaseSuccessBannerProps {
  productCount: number;
  recipeCount: number;
  productNames?: string[];
}

export default function PostPurchaseSuccessBanner({
  productCount,
  recipeCount,
  productNames = [],
}: PostPurchaseSuccessBannerProps) {
  const preview = productNames.slice(0, 4);
  const rest = productNames.length - preview.length;

  return (
    <section className="pdd-post-success mx-3 mt-2">
      <p className="text-base font-semibold text-wx-text">采购完成，今晚吃什么？</p>
      <p className="mt-1 text-wx-sm text-wx-secondary">
        根据您刚买的 {productCount} 样商品，为您匹配了 {recipeCount} 道拿手菜
      </p>
      <p className="mt-2 text-wx-xs text-pdd-red">下一步：点一道菜看做法 → 加入今晚菜单 → 生成清单</p>
      {preview.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {preview.map((name) => (
            <span key={name} className="pdd-post-chip">
              {name}
            </span>
          ))}
          {rest > 0 && <span className="pdd-post-chip pdd-post-chip-muted">+{rest}</span>}
        </div>
      )}
    </section>
  );
}
