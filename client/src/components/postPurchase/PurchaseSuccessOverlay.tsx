interface PurchaseSuccessOverlayProps {
  visible: boolean;
  productCount: number;
  recipeCount: number;
}

export default function PurchaseSuccessOverlay({
  visible,
  productCount,
  recipeCount,
}: PurchaseSuccessOverlayProps) {
  if (!visible) {
    return null;
  }

  return (
    <div className="purchase-success-overlay" role="status" aria-live="polite">
      <div className="purchase-success-card">
        <div className="purchase-success-check" aria-hidden>
          ✓
        </div>
        <p className="purchase-success-title">采购完成</p>
        <p className="purchase-success-desc">
          已选 {productCount} 样商品
          {recipeCount > 0 ? ` · 匹配 ${recipeCount} 道拿手菜` : " · 正在匹配拿手菜"}
        </p>
        <p className="purchase-success-next">下一步：查看拿手菜推荐</p>
      </div>
    </div>
  );
}
