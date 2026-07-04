import { Link } from "react-router-dom";

interface CareJarRedeemCelebrationProps {
  visible: boolean;
  beneficiaryLabel: string;
  productName?: string;
  onClose: () => void;
}

export default function CareJarRedeemCelebration({
  visible,
  beneficiaryLabel,
  productName,
  onClose,
}: CareJarRedeemCelebrationProps) {
  if (!visible) {
    return null;
  }

  const plazaCaption = encodeURIComponent(
    `给${beneficiaryLabel}的礼物已送达，厚宁帮我把心意带回家了 🎁`
  );

  return (
    <div
      className="care-redeem-celebration-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="care-redeem-title"
      onClick={onClose}
    >
      <div
        className="care-redeem-celebration-card"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="care-redeem-celebration-icon" aria-hidden>
          🎁
        </div>
        <p id="care-redeem-title" className="care-redeem-celebration-title">
          给{beneficiaryLabel}的礼物已就绪
        </p>
        <p className="care-redeem-celebration-desc">
          {productName
            ? `${productName} 已加入到店清单，结账时可使用专属券。厚宁等您来取。`
            : "已加入到店清单，到店/线上下单即可使用。厚宁记住了这份心意。"}
        </p>
        <div className="care-redeem-celebration-actions">
          <Link to="/store-plan" className="care-redeem-celebration-primary" onClick={onClose}>
            去到店清单
          </Link>
          <Link
            to={`/plaza/publish?caption=${plazaCaption}`}
            className="care-redeem-celebration-secondary"
            onClick={onClose}
          >
            晒礼物到广场
          </Link>
          <button type="button" className="care-redeem-celebration-dismiss" onClick={onClose}>
            稍后再说
          </button>
        </div>
      </div>
    </div>
  );
}
